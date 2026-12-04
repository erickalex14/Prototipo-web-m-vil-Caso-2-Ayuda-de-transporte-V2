import { DatabaseSync } from 'node:sqlite';
import { createHash } from 'node:crypto';
import { copyFileSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';

export const ROOT = join(__dirname, '..');
export const UPLOADS = join(ROOT, 'uploads');
const PRUEBAS = join(ROOT, '..', 'archivos-prueba');
const SEED_FILES = join(ROOT, 'seed-files');

export const MOTIVO_ILEGIBLE = 'Se ha devuelto el envío del documento debido a que algunos caracteres son ilegibles';
export const ID_CASO = 'SOL-2026-0412';

const SCHEMA_VERSION = 2;
export const db = new DatabaseSync(join(ROOT, 'data.sqlite'));

// Prototipo: si cambia el esquema se recrea la base (los datos son ficticios).
if ((db.prepare('PRAGMA user_version').get() as { user_version: number }).user_version !== SCHEMA_VERSION) {
  db.exec('DROP TABLE IF EXISTS historial; DROP TABLE IF EXISTS constancias; DROP TABLE IF EXISTS solicitudes; DROP TABLE IF EXISTS pruebas;');
  db.exec(`PRAGMA user_version = ${SCHEMA_VERSION}`);
}

db.exec(`
CREATE TABLE IF NOT EXISTS solicitudes (
  id TEXT PRIMARY KEY,
  beneficio TEXT NOT NULL,
  periodo TEXT NOT NULL,
  monto REAL NOT NULL,
  estudiante_id TEXT NOT NULL,
  estudiante_nombre TEXT NOT NULL,
  carrera TEXT NOT NULL,
  estado TEXT NOT NULL CHECK (estado IN ('devuelta','en_revision','aprobada')),
  motivo TEXT,
  actualizado_en TEXT NOT NULL DEFAULT (datetime('now','localtime'))
);
CREATE TABLE IF NOT EXISTS constancias (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  solicitud_id TEXT NOT NULL REFERENCES solicitudes(id),
  version INTEGER NOT NULL,
  nombre TEXT NOT NULL,
  mime TEXT NOT NULL,
  tamano INTEGER NOT NULL,
  sha256 TEXT NOT NULL,
  ruta TEXT NOT NULL,
  estado TEXT NOT NULL CHECK (estado IN ('cargada','vigente','devuelta','aprobada')),
  creado_en TEXT NOT NULL DEFAULT (datetime('now','localtime'))
);
CREATE TABLE IF NOT EXISTS historial (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  solicitud_id TEXT NOT NULL,
  actor TEXT NOT NULL,
  evento TEXT NOT NULL,
  fecha TEXT NOT NULL DEFAULT (datetime('now','localtime'))
);
CREATE TABLE IF NOT EXISTS pruebas (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  participante TEXT NOT NULL,
  dispositivo TEXT NOT NULL,
  creado_en TEXT NOT NULL DEFAULT (datetime('now','localtime')),
  inicio_ms INTEGER,
  fin_ms INTEGER,
  errores_duplicado INTEGER NOT NULL DEFAULT 0,
  errores_peso INTEGER NOT NULL DEFAULT 0,
  errores_formato INTEGER NOT NULL DEFAULT 0,
  archivos_quitados INTEGER NOT NULL DEFAULT 0,
  completada INTEGER NOT NULL DEFAULT 0,
  observaciones TEXT NOT NULL DEFAULT ''
);
`);

export const sha256 = (buf: Buffer) => createHash('sha256').update(buf).digest('hex');

export const log = (id: string, actor: 'Estudiante' | 'Validador' | 'Sistema', evento: string, fecha?: string) =>
  fecha
    ? db.prepare('INSERT INTO historial (solicitud_id, actor, evento, fecha) VALUES (?,?,?,?)').run(id, actor, evento, fecha)
    : db.prepare('INSERT INTO historial (solicitud_id, actor, evento) VALUES (?,?,?)').run(id, actor, evento);

function agregarConstancia(solicitud: string, version: number, origen: string, nombre: string, estado: string, fecha: string) {
  const buf = readFileSync(origen);
  const ruta = `${solicitud}_v${version}_${nombre}`;
  copyFileSync(origen, join(UPLOADS, ruta));
  db.prepare('INSERT INTO constancias (solicitud_id,version,nombre,mime,tamano,sha256,ruta,estado,creado_en) VALUES (?,?,?,?,?,?,?,?,?)')
    .run(solicitud, version, nombre, 'application/pdf', buf.length, sha256(buf), ruta, estado, fecha);
}

const insSolicitud = (id: string, est: [string, string, string], estado: string, monto: number, motivo: string | null, fecha: string) =>
  db.prepare('INSERT INTO solicitudes (id,beneficio,periodo,monto,estudiante_id,estudiante_nombre,carrera,estado,motivo,actualizado_en) VALUES (?,?,?,?,?,?,?,?,?,?)')
    .run(id, 'Beneficio de Ayuda de Transporte Estudiantil', '2026-II', monto, ...est, estado, motivo, fecha);

/** Deja todas las solicitudes en su estado inicial. SOL-2026-0412: devuelta por constancia ilegible. */
export function seed() {
  db.exec('DELETE FROM historial; DELETE FROM constancias; DELETE FROM solicitudes;');
  rmSync(UPLOADS, { recursive: true, force: true });
  mkdirSync(UPLOADS, { recursive: true });

  // Caso principal
  insSolicitud(ID_CASO, ['EST-2026-089', 'Valeria Mendoza', 'Ingeniería en Ciencias de la Computación'], 'devuelta', 22, MOTIVO_ILEGIBLE, '2026-11-28 09:40:00');
  agregarConstancia(ID_CASO, 1, join(PRUEBAS, 'constancia_transporte_borrosa.pdf'), 'constancia_transporte_borrosa.pdf', 'devuelta', '2026-11-25 18:12:00');
  log(ID_CASO, 'Estudiante', 'Envió la solicitud con la constancia v1', '2026-11-25 18:12:00');
  log(ID_CASO, 'Validador', `Devolvió la solicitud: ${MOTIVO_ILEGIBLE}`, '2026-11-28 09:40:00');

  // Otras solicitudes asignadas al validador
  const otras: [string, [string, string, string], string, number, string][] = [
    ['SOL-2026-0398', ['EST-2026-041', 'Diego Paredes', 'Ingeniería Civil'], 'en_revision', 18, '2026-11-30 11:05:00'],
    ['SOL-2026-0417', ['EST-2026-102', 'Andrés Villacís', 'Administración de Empresas'], 'en_revision', 22.8, '2026-12-01 16:22:00'],
    ['SOL-2026-0405', ['EST-2026-067', 'Camila Rojas', 'Medicina'], 'aprobada', 16.8, '2026-11-27 10:15:00'],
  ];
  for (const [id, est, estado, monto, fecha] of otras) {
    insSolicitud(id, est, estado, monto, null, fecha);
    agregarConstancia(id, 1, join(SEED_FILES, `constancia_${id}.pdf`), `constancia_${id}.pdf`, estado === 'aprobada' ? 'aprobada' : 'vigente', fecha);
    log(id, 'Estudiante', 'Envió la solicitud con la constancia v1', fecha);
    if (estado === 'aprobada') log(id, 'Validador', 'Aprobó la solicitud', fecha);
  }
}

if (!db.prepare('SELECT 1 FROM solicitudes').get()) seed();
