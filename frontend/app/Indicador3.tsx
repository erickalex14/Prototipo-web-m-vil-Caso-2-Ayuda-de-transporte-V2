'use client';
/**
 * ==== PUNTO DE CONEXIÓN DEL INDICADOR 3 (Compañero #4) ====
 * Se monta SOLO después de que el Indicador 2B validó el archivo y mostró
 * "Nuevo documento cargado correctamente". Además se emite el evento global:
 *   window.addEventListener('indicador3:listo', (e) => e.detail)   // ArchivoValidado
 * Datos disponibles en `datos`: nombre, tamaño, hash, constanciaId/versión y estado de SOL-2026-0412.
 * Implementación base: confirmación final + POST /api/solicitudes/:id/reenviar.
 */
import { useState } from 'react';
import { ArchivoValidado, postJson, registrar, Solicitud, tamano } from './lib';
import { Aviso, Icono } from './ui';

export function Indicador3({ datos, onReenviado }: { datos: ArchivoValidado; onReenviado: (s: Solicitud) => void }) {
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState('');

  async function reenviar() {
    setEnviando(true);
    setError('');
    try {
      const s = await postJson<Solicitud>(`/solicitudes/${datos.solicitudId}/reenviar`, { constanciaId: datos.archivo.constanciaId });
      registrar('reenvio');
      onReenviado(s);
    } catch (e) {
      setError((e as Error).message);
      setEnviando(false);
    }
  }

  return (
    <section className="bloque" aria-labelledby="i3">
      <h2 id="i3" className="bloque-tit">Reenviar solicitud</h2>
      <p className="suave">Revisa que la vista previa se lea bien. Al reenviar, el validador recibirá este documento en lugar del anterior.</p>
      <dl className="datos">
        <div><dt>Solicitud</dt><dd>{datos.solicitudId}</dd></div>
        <div><dt>Nuevo documento</dt><dd className="romper">{datos.archivo.nombre}</dd></div>
        <div><dt>Tamaño</dt><dd>{tamano(datos.archivo.tamano)}</dd></div>
        <div><dt>Versión</dt><dd>{datos.archivo.version}</dd></div>
      </dl>
      {error && <Aviso tipo="error">{error}</Aviso>}
      <button className="btn btn-primario btn-ancho" onClick={reenviar} disabled={enviando}>
        <Icono n="check" /> {enviando ? 'Enviando…' : 'Reenviar solicitud'}
      </button>
    </section>
  );
}
