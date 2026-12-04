import {
  BadRequestException, Body, Controller, Delete, Get, Header, NotFoundException, Param, Patch, Post, Res,
  UploadedFile, UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Response } from 'express';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { db, log, MOTIVO_ILEGIBLE, seed, sha256, UPLOADS } from './db';

export const MAX_BYTES = 5 * 1024 * 1024;
export const MSG_DUPLICADO = 'No hay modificaciones en el archivo adjunto; sigue siendo la misma versión anterior';
export const MSG_PESO = 'El archivo supera el tamaño máximo permitido (5 MB). Adjunta un archivo comprimido o escaneado de 5 MB o menos.';
export const MSG_FORMATO = 'Formato no admitido. Sube la constancia en PDF, JPG o PNG.';
export const MSG_OK = 'Nuevo documento cargado correctamente';

type Constancia = { id: number; version: number; nombre: string; mime: string; tamano: number; sha256: string; ruta: string; estado: string; creado_en: string };
type Solicitud = { id: string; estado: string; motivo: string | null };

/** Tipo real por los primeros bytes, no por la extensión. */
function tipoReal(buf: Buffer): string | null {
  if (buf.subarray(0, 4).toString('latin1') === '%PDF') return 'application/pdf';
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg';
  if (buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png';
  return null;
}

function getSolicitud(id: string) {
  const s = db.prepare('SELECT * FROM solicitudes WHERE id = ?').get(id) as Solicitud | undefined;
  if (!s) throw new NotFoundException('Solicitud no encontrada');
  return s;
}

/** Archivo contra el que se compara: la última versión que no es un borrador cargado. */
const anterior = (id: string) =>
  db.prepare("SELECT * FROM constancias WHERE solicitud_id = ? AND estado != 'cargada' ORDER BY version DESC LIMIT 1").get(id) as Constancia;

const tocar = (id: string) => db.prepare("UPDATE solicitudes SET actualizado_en = datetime('now','localtime') WHERE id = ?").run(id);

@Controller('api')
export class AppController {
  @Get('solicitudes')
  listar() {
    return db.prepare(`SELECT s.id, s.estudiante_nombre, s.estudiante_id, s.carrera, s.estado, s.actualizado_en,
      (SELECT MAX(version) FROM constancias c WHERE c.solicitud_id = s.id AND c.estado != 'cargada') AS version
      FROM solicitudes s ORDER BY CASE s.estado WHEN 'en_revision' THEN 0 WHEN 'devuelta' THEN 1 ELSE 2 END, s.actualizado_en DESC`).all();
  }

  @Get('solicitudes/:id')
  detalle(@Param('id') id: string) {
    const s = getSolicitud(id);
    const a = anterior(id);
    return {
      ...s,
      anterior: { id: a.id, nombre: a.nombre, mime: a.mime, tamano: a.tamano, sha256: a.sha256, version: a.version },
      constancias: db.prepare("SELECT id, version, nombre, mime, tamano, estado, creado_en FROM constancias WHERE solicitud_id = ? AND estado != 'cargada' ORDER BY version DESC").all(id),
      historial: db.prepare('SELECT actor, evento, fecha FROM historial WHERE solicitud_id = ? ORDER BY fecha DESC, id DESC').all(id),
    };
  }

  @Get('constancias/:cid/archivo')
  archivo(@Param('cid') cid: string, @Res() res: Response) {
    const c = db.prepare('SELECT * FROM constancias WHERE id = ?').get(Number(cid)) as Constancia | undefined;
    if (!c) throw new NotFoundException();
    res.type(c.mime).setHeader('Content-Disposition', `inline; filename="${encodeURIComponent(c.nombre)}"`);
    res.sendFile(join(UPLOADS, c.ruta));
  }

  /** Indicador 2B (servidor): repite formato, peso y bytes/SHA-256 aunque el navegador ya validó. */
  @Post('solicitudes/:id/constancia')
  @UseInterceptors(FileInterceptor('archivo', { limits: { fileSize: 20 * 1024 * 1024 } }))
  cargar(@Param('id') id: string, @UploadedFile() file?: Express.Multer.File) {
    const s = getSolicitud(id);
    if (s.estado !== 'devuelta') throw new BadRequestException('Esta solicitud no está pendiente de corrección.');
    if (!file) throw new BadRequestException('Selecciona un archivo.');
    if (file.size > MAX_BYTES) throw new BadRequestException(MSG_PESO);
    const mime = tipoReal(file.buffer);
    if (!mime) throw new BadRequestException(MSG_FORMATO);

    const a = anterior(id);
    const hash = sha256(file.buffer);
    if (file.size === a.tamano && hash === a.sha256) throw new BadRequestException(MSG_DUPLICADO);

    db.prepare("DELETE FROM constancias WHERE solicitud_id = ? AND estado = 'cargada'").run(id);
    const version = a.version + 1;
    const nombre = Buffer.from(file.originalname, 'latin1').toString('utf8'); // multer entrega latin1
    const ruta = `${id}_v${version}_${Date.now()}_${nombre.replace(/[^\w.-]/g, '_')}`;
    writeFileSync(join(UPLOADS, ruta), file.buffer);
    const r = db.prepare('INSERT INTO constancias (solicitud_id,version,nombre,mime,tamano,sha256,ruta,estado) VALUES (?,?,?,?,?,?,?,?)')
      .run(id, version, nombre, mime, file.size, hash, ruta, 'cargada');

    // Datos que recibe el Indicador 3 (Compañero #4)
    return { mensaje: MSG_OK, solicitudId: id, estadoSolicitud: s.estado, archivo: { constanciaId: Number(r.lastInsertRowid), version, nombre, tamano: file.size, sha256: hash } };
  }

  /** Indicador 3: confirmación final del reenvío. */
  @Post('solicitudes/:id/reenviar')
  reenviar(@Param('id') id: string, @Body() body: { constanciaId: number }) {
    const s = getSolicitud(id);
    const c = db.prepare("SELECT * FROM constancias WHERE id = ? AND solicitud_id = ? AND estado = 'cargada'").get(body?.constanciaId, id) as Constancia | undefined;
    if (s.estado !== 'devuelta' || !c) throw new BadRequestException('No hay un documento nuevo validado para reenviar.');
    db.prepare("UPDATE constancias SET estado = 'vigente', creado_en = datetime('now','localtime') WHERE id = ?").run(c.id);
    db.prepare("UPDATE solicitudes SET estado = 'en_revision', motivo = NULL WHERE id = ?").run(id);
    tocar(id);
    log(id, 'Estudiante', `Reenvió la solicitud con la constancia v${c.version} (${c.nombre})`);
    const fecha = (db.prepare("SELECT datetime('now','localtime') AS f").get() as { f: string }).f;
    return { ...this.detalle(id), comprobante: { codigo: `${id}-V${c.version}`, fecha, archivo: c.nombre } };
  }

  @Post('solicitudes/:id/aprobar')
  aprobar(@Param('id') id: string) {
    if (getSolicitud(id).estado !== 'en_revision') throw new BadRequestException('La solicitud no está en revisión.');
    db.prepare("UPDATE constancias SET estado = 'aprobada' WHERE solicitud_id = ? AND estado = 'vigente'").run(id);
    db.prepare("UPDATE solicitudes SET estado = 'aprobada' WHERE id = ?").run(id);
    tocar(id);
    log(id, 'Validador', 'Aprobó la solicitud');
    return this.detalle(id);
  }

  @Post('solicitudes/:id/devolver')
  devolver(@Param('id') id: string, @Body() body: { motivo?: string }) {
    if (getSolicitud(id).estado !== 'en_revision') throw new BadRequestException('La solicitud no está en revisión.');
    const motivo = body?.motivo?.trim() || MOTIVO_ILEGIBLE;
    db.prepare("UPDATE constancias SET estado = 'devuelta' WHERE solicitud_id = ? AND estado = 'vigente'").run(id);
    db.prepare("UPDATE solicitudes SET estado = 'devuelta', motivo = ? WHERE id = ?").run(motivo, id);
    tocar(id);
    log(id, 'Validador', `Devolvió la solicitud: ${motivo}`);
    return this.detalle(id);
  }

  @Post('reset')
  reset() {
    seed();
    return { ok: true };
  }
}

/* ---------- Registro de pruebas de usabilidad (hoja 4_Pruebas_Usuarios_4) ---------- */

type Prueba = { id: number; participante: string; dispositivo: string; creado_en: string; inicio_ms: number | null; fin_ms: number | null;
  errores_duplicado: number; errores_peso: number; errores_formato: number; archivos_quitados: number; completada: number; observaciones: string };

const COLUMNA_EVENTO: Record<string, string> = { duplicado: 'errores_duplicado', peso: 'errores_peso', formato: 'errores_formato', quitar: 'archivos_quitados' };

const conDuracion = (p: Prueba) => ({ ...p, segundos: p.inicio_ms && p.fin_ms ? Math.round((p.fin_ms - p.inicio_ms) / 1000) : null });

@Controller('api/pruebas')
export class PruebasController {
  @Get()
  listar() {
    return (db.prepare('SELECT * FROM pruebas ORDER BY id').all() as Prueba[]).map(conDuracion);
  }

  /** "Reiniciar caso de prueba": deja SOL-2026-0412 devuelta y abre el registro del siguiente participante. */
  @Post()
  nueva(@Body() body: { dispositivo?: string }) {
    seed();
    const n = (db.prepare('SELECT COUNT(*) AS n FROM pruebas').get() as { n: number }).n + 1;
    const dispositivo = body?.dispositivo === 'Celular' ? 'Celular' : 'Computadora';
    db.prepare('INSERT INTO pruebas (participante, dispositivo) VALUES (?,?)').run(`P${n}`, dispositivo);
    return { participante: `P${n}`, dispositivo };
  }

  /** Eventos que manda la vista del estudiante. Solo cuentan para la prueba abierta. */
  @Post('evento')
  evento(@Body() body: { tipo: string }) {
    const p = db.prepare('SELECT * FROM pruebas WHERE fin_ms IS NULL ORDER BY id DESC LIMIT 1').get() as Prueba | undefined;
    if (!p) return { registrado: false };
    const ahora = Date.now();
    if (body?.tipo === 'inicio') db.prepare('UPDATE pruebas SET inicio_ms = COALESCE(inicio_ms, ?) WHERE id = ?').run(ahora, p.id);
    else if (body?.tipo === 'reenvio') db.prepare('UPDATE pruebas SET fin_ms = ?, completada = 1, inicio_ms = COALESCE(inicio_ms, ?) WHERE id = ?').run(ahora, ahora, p.id);
    else if (COLUMNA_EVENTO[body?.tipo]) db.prepare(`UPDATE pruebas SET ${COLUMNA_EVENTO[body.tipo]} = ${COLUMNA_EVENTO[body.tipo]} + 1 WHERE id = ?`).run(p.id);
    else throw new BadRequestException('Evento desconocido');
    return { registrado: true };
  }

  @Patch(':id')
  editar(@Param('id') id: string, @Body() body: { observaciones?: string; completada?: boolean; participante?: string }) {
    const p = db.prepare('SELECT * FROM pruebas WHERE id = ?').get(Number(id)) as Prueba | undefined;
    if (!p) throw new NotFoundException();
    db.prepare('UPDATE pruebas SET observaciones = ?, completada = ?, participante = ?, fin_ms = COALESCE(fin_ms, ?) WHERE id = ?').run(
      body.observaciones ?? p.observaciones,
      body.completada === undefined ? p.completada : body.completada ? 1 : 0,
      body.participante?.trim() || p.participante,
      body.completada === false ? Date.now() : null, // "no completó": se cierra el intento
      p.id,
    );
    return conDuracion(db.prepare('SELECT * FROM pruebas WHERE id = ?').get(p.id) as Prueba);
  }

  @Delete(':id')
  borrar(@Param('id') id: string) {
    db.prepare('DELETE FROM pruebas WHERE id = ?').run(Number(id));
    return { ok: true };
  }

  @Get('csv')
  @Header('Content-Type', 'text/csv; charset=utf-8')
  @Header('Content-Disposition', 'attachment; filename="4_Pruebas_Usuarios_4.csv"')
  csv() {
    const filas = this.listar().map((p) => [
      p.participante, p.dispositivo, p.creado_en, p.completada ? 'Sí' : 'No', p.segundos ?? '',
      p.errores_duplicado, p.errores_peso, p.errores_formato, p.archivos_quitados, p.observaciones,
    ]);
    const cab = ['Participante', 'Dispositivo', 'Fecha', 'Completó la tarea', 'Tiempo (s)', 'Avisos duplicado', 'Avisos peso', 'Avisos formato', 'Veces que quitó archivo', 'Observaciones'];
    const celda = (v: unknown) => `"${String(v).replace(/"/g, '""')}"`;
    return '﻿' + [cab, ...filas].map((f) => f.map(celda).join(';')).join('\r\n'); // ; y BOM para Excel en español
  }
}
