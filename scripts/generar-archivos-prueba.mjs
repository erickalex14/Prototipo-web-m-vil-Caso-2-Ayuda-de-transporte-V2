// Genera los archivos de prueba del caso (PDFs a mano, JPG con ffmpeg)
// y las constancias de las otras solicitudes ficticias que ve el validador.
import { writeFileSync, copyFileSync, existsSync, statSync, mkdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';

const dir = join(import.meta.dirname, '..', 'archivos-prueba');
const seedDir = join(import.meta.dirname, '..', 'backend', 'seed-files');
mkdirSync(dir, { recursive: true });
mkdirSync(seedDir, { recursive: true });

const lineasPara = (e) => [
  'UNIVERSIDAD - OFICINA DE BIENESTAR ESTUDIANTIL',
  'CONSTANCIA DE GASTOS DE TRANSPORTE 2026',
  '',
  `Solicitud: ${e.sol}`,
  'Beneficio: Ayuda de Transporte Estudiantil',
  `Estudiante: ${e.nombre}   ID: ${e.id}`,
  `Carrera: ${e.carrera}`,
  '',
  `Ruta diaria: ${e.ruta}`,
  `Costo por viaje: ${e.costo.toFixed(2)}     Viajes al mes: ${e.viajes}`,
  `Total mensual certificado: ${(e.costo * e.viajes).toFixed(2)}`,
  '',
  'Se certifica que la informacion es veraz.',
  'Firma y sello: ______________________',
];

const esc = (s) => s.replace(/[\\()]/g, (c) => '\\' + c);

// PDF minimo valido; offsets del xref calculados en bytes.
function pdf(contenido, imagen) {
  const objs = [];
  objs.push('<< /Type /Catalog /Pages 2 0 R >>');
  objs.push('<< /Type /Pages /Kids [3 0 R] /Count 1 >>');
  const xobj = imagen ? '/XObject << /Im1 6 0 R >>' : '';
  objs.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 5 0 R /F2 7 0 R >> ${xobj} >> /Contents 4 0 R >>`);
  objs.push(Buffer.concat([Buffer.from(`<< /Length ${Buffer.byteLength(contenido)} >>\nstream\n`), Buffer.from(contenido), Buffer.from('\nendstream')]));
  objs.push('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>');
  objs.push(imagen
    ? Buffer.concat([Buffer.from(`<< /Type /XObject /Subtype /Image /Width ${imagen.w} /Height ${imagen.h} /ColorSpace /DeviceGray /BitsPerComponent 8 /Length ${imagen.data.length} >>\nstream\n`), imagen.data, Buffer.from('\nendstream')])
    : '<< >>');
  objs.push('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>');

  const partes = [Buffer.from('%PDF-1.4\n')];
  const offsets = [];
  let pos = partes[0].length;
  objs.forEach((o, i) => {
    const b = Buffer.concat([Buffer.from(`${i + 1} 0 obj\n`), Buffer.isBuffer(o) ? o : Buffer.from(o), Buffer.from('\nendobj\n')]);
    offsets.push(pos);
    pos += b.length;
    partes.push(b);
  });
  const xref = `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n` + offsets.map((o) => String(o).padStart(10, '0') + ' 00000 n \n').join('') +
    `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${pos}\n%%EOF\n`;
  partes.push(Buffer.from(xref));
  return Buffer.concat(partes);
}

function texto(lineas, { gris, desplazamientos, ruido }) {
  let s = '';
  for (const [dx, dy, g] of desplazamientos) {
    s += `BT ${g ?? gris} g\n`;
    lineas.forEach((l, i) => {
      const t = ruido ? l.replace(/[aeiosnrt0-9]/g, (c, k) => ((k * 7 + i) % 3 === 0 ? '#' : c)) : l;
      const fuente = i < 2 ? '/F2 14' : '/F1 13';
      s += `${fuente} Tf 1 0 0 1 ${60 + dx} ${760 - i * 26 + dy} Tm (${esc(t)}) Tj\n`;
    });
    s += 'ET\n';
  }
  if (!ruido) s += '0.2 g 60 700 m 535 700 l S\n';
  return s;
}

const valeria = { sol: 'SOL-2026-0412', nombre: 'Valeria Mendoza', id: 'EST-2026-089', carrera: 'Ingenieria en Ciencias de la Computacion', ruta: 'Barrio Centro - Campus Principal', costo: 0.5, viajes: 44 };

// 1) Borrosa: fondo de ruido gris + texto "fantasma" desplazado (~1.8 MB)
let seed = 12345;
const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
const w = 1200, h = 1500;
const ruido = Buffer.alloc(w * h);
for (let i = 0; i < ruido.length; i++) ruido[i] = 150 + Math.floor(rnd() * 105);
const borrosa = pdf(
  'q 595 0 0 842 0 0 cm /Im1 Do Q\n' +
    texto(lineasPara(valeria), { gris: 0.55, ruido: true, desplazamientos: [[-1.5, 1, 0.7], [1.5, -1, 0.65], [0.6, 0.8, 0.5], [0, 0, 0.45]] }),
  { w, h, data: ruido },
);
writeFileSync(join(dir, 'constancia_transporte_borrosa.pdf'), borrosa);
copyFileSync(join(dir, 'constancia_transporte_borrosa.pdf'), join(dir, 'constancia_transporte_borrosa_copia.pdf'));

// 2) Legible: texto negro nitido
const legible = (e) => pdf(texto(lineasPara(e), { gris: 0, desplazamientos: [[0, 0]] }));
writeFileSync(join(dir, 'constancia_transporte_legible_2026.pdf'), legible(valeria));

// 3) JPG > 5 MB (ruido de alta entropia para que no comprima)
const jpg = join(dir, 'foto_constancia_ultra_hd.jpg');
if (!existsSync(jpg)) {
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'lavfi', '-i', 'color=c=white:s=4000x3000,noise=alls=80:allf=t', '-frames:v', '1', '-q:v', '1', jpg]);
}

// 4) Constancias de otras solicitudes (solo para la bandeja del validador)
const otros = [
  { sol: 'SOL-2026-0398', nombre: 'Diego Paredes', id: 'EST-2026-041', carrera: 'Ingenieria Civil', ruta: 'Conocoto - Campus Principal', costo: 0.45, viajes: 40 },
  { sol: 'SOL-2026-0405', nombre: 'Camila Rojas', id: 'EST-2026-067', carrera: 'Medicina', ruta: 'Carcelen - Campus Salud', costo: 0.35, viajes: 48 },
  { sol: 'SOL-2026-0417', nombre: 'Andres Villacis', id: 'EST-2026-102', carrera: 'Administracion de Empresas', ruta: 'Cumbaya - Campus Principal', costo: 0.6, viajes: 38 },
];
for (const e of otros) writeFileSync(join(seedDir, `constancia_${e.sol}.pdf`), legible(e));

for (const f of ['constancia_transporte_borrosa.pdf', 'constancia_transporte_borrosa_copia.pdf', 'constancia_transporte_legible_2026.pdf', 'foto_constancia_ultra_hd.jpg'])
  console.log(f.padEnd(42), (statSync(join(dir, f)).size / 1024 / 1024).toFixed(2), 'MB');
