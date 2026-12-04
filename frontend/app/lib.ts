import { sha256 as jsSha256 } from 'js-sha256';

export const SOLICITUD_ID = 'SOL-2026-0412';
export const MAX_BYTES = 5 * 1024 * 1024;
export const TIPOS = ['application/pdf', 'image/jpeg', 'image/png'];
export const MSG_DUPLICADO = 'No hay modificaciones en el archivo adjunto; sigue siendo la misma versión anterior';
export const MSG_PESO = 'El archivo supera el tamaño máximo permitido (5 MB). Adjunta un archivo comprimido o escaneado de 5 MB o menos.';
export const MSG_FORMATO = 'Formato no admitido. Sube la constancia en PDF, JPG o PNG.';
export const MSG_OK = 'Nuevo documento cargado correctamente';
export const MOTIVO_ILEGIBLE = 'Se ha devuelto el envío del documento debido a que algunos caracteres son ilegibles';

export type EstadoSolicitud = 'devuelta' | 'en_revision' | 'aprobada';
export type Constancia = { id: number; version: number; nombre: string; mime: string; tamano: number; estado: string; creado_en: string };
export type Solicitud = {
  id: string; beneficio: string; periodo: string; monto: number; estudiante_id: string; estudiante_nombre: string; carrera: string;
  estado: EstadoSolicitud; motivo: string | null; actualizado_en: string;
  anterior: { id: number; nombre: string; mime: string; tamano: number; sha256: string; version: number };
  constancias: Constancia[];
  historial: { actor: string; evento: string; fecha: string }[];
  comprobante?: { codigo: string; fecha: string; archivo: string };
};

/** Lo que recibe el Indicador 3 al validarse el archivo. */
export type ArchivoValidado = {
  solicitudId: string; estadoSolicitud: string;
  archivo: { constanciaId: number; version: number; nombre: string; tamano: number; sha256: string };
};

function mensajeDe(status: number, texto: string) {
  if (status === 413) return MSG_PESO;
  try {
    const m = JSON.parse(texto).message;
    return Array.isArray(m) ? m[0] : m;
  } catch {
    return 'No se pudo conectar con el servidor. Intenta de nuevo.';
  }
}

export async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const r = await fetch(`/api${path}`, { cache: 'no-store', ...init });
  const texto = await r.text();
  if (!r.ok) throw new Error(mensajeDe(r.status, texto));
  return JSON.parse(texto);
}

export const postJson = <T,>(path: string, body: unknown = {}, method = 'POST') =>
  api<T>(path, { method, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });

/** Subida con barra de progreso (fetch no informa progreso de subida). */
export function subirArchivo<T>(path: string, file: File, onProgreso: (pct: number) => void): Promise<T> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', `/api${path}`);
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgreso(Math.round((e.loaded / e.total) * 100));
    xhr.onload = () => (xhr.status < 300 ? resolve(JSON.parse(xhr.responseText)) : reject(new Error(mensajeDe(xhr.status, xhr.responseText))));
    xhr.onerror = () => reject(new Error('Se perdió la conexión al subir el archivo. Intenta de nuevo.'));
    const fd = new FormData();
    fd.append('archivo', file);
    xhr.send(fd);
  });
}

/** Registro anónimo de la prueba de usabilidad en curso (si no hay prueba abierta, el servidor lo ignora). */
export const registrar = (tipo: 'inicio' | 'duplicado' | 'peso' | 'formato' | 'quitar' | 'reenvio') =>
  postJson('/pruebas/evento', { tipo }).catch(() => {});

/** SHA-256 en el navegador. crypto.subtle solo existe en HTTPS/localhost; en la IP de la red local se usa js-sha256. */
export async function hashArchivo(file: File): Promise<string> {
  const buf = await file.arrayBuffer();
  if (globalThis.crypto?.subtle) {
    const d = await crypto.subtle.digest('SHA-256', buf);
    return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, '0')).join('');
  }
  return jsSha256(buf);
}

export type ErrorValidacion = { tipo: 'formato' | 'peso' | 'duplicado'; msg: string };

/** Indicador 2B: formato, peso y luego bytes + SHA-256 contra el archivo devuelto. */
export async function validarArchivo(file: File, anterior: { tamano: number; sha256: string }): Promise<ErrorValidacion | null> {
  if (!TIPOS.includes(file.type)) return { tipo: 'formato', msg: MSG_FORMATO };
  if (file.size > MAX_BYTES) return { tipo: 'peso', msg: MSG_PESO };
  if (file.size === anterior.tamano && (await hashArchivo(file)) === anterior.sha256) return { tipo: 'duplicado', msg: MSG_DUPLICADO };
  return null;
}

export const ETIQUETA: Record<string, string> = { devuelta: 'Devuelta para corrección', en_revision: 'En revisión', aprobada: 'Aprobada' };
export const ETIQUETA_VERSION: Record<string, string> = { devuelta: 'Devuelta', vigente: 'Vigente', aprobada: 'Aprobada', cargada: 'Sin enviar' };

export function tamano(n: number) {
  return n < 1024 * 1024 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1024 / 1024).toFixed(1).replace('.', ',')} MB`;
}

const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
/** "2026-11-28 09:40:00" -> "28 nov 2026, 09:40" */
export function fecha(s: string) {
  const [d, h] = s.split(' ');
  const [y, m, dia] = d.split('-');
  return `${Number(dia)} ${MESES[Number(m) - 1]} ${y}${h ? ', ' + h.slice(0, 5) : ''}`;
}

export const dinero = (n: number) => `$${n.toFixed(2)}`;
