'use client';
import { useEffect, useState } from 'react';
import { api, fecha, postJson } from '../lib';
import { Aviso, Barra, Icono } from '../ui';

type Prueba = {
  id: number; participante: string; dispositivo: string; creado_en: string; segundos: number | null; fin_ms: number | null;
  errores_duplicado: number; errores_peso: number; errores_formato: number; archivos_quitados: number; completada: number; observaciones: string;
};

const minutos = (s: number | null) => (s == null ? '—' : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`);

export default function PruebasPage() {
  const [filas, setFilas] = useState<Prueba[]>([]);
  const [dispositivo, setDispositivo] = useState('Computadora');
  const [aviso, setAviso] = useState('');

  const cargar = () => api<Prueba[]>('/pruebas').then(setFilas);
  useEffect(() => {
    cargar();
    const t = setInterval(cargar, 4000); // se actualiza mientras el participante trabaja en otro dispositivo
    return () => clearInterval(t);
  }, []);

  async function nueva() {
    const r = await postJson<{ participante: string; dispositivo: string }>('/pruebas', { dispositivo });
    setAviso(`Caso reiniciado. ${r.participante} (${r.dispositivo}) puede empezar: abrir la vista estudiante en su dispositivo.`);
    cargar();
  }

  async function editar(id: number, cambios: Partial<{ observaciones: string; completada: boolean; participante: string }>) {
    await postJson(`/pruebas/${id}`, cambios, 'PATCH');
    cargar();
  }

  async function borrar(p: Prueba) {
    if (!confirm(`¿Eliminar el registro de ${p.participante}?`)) return;
    await api(`/pruebas/${p.id}`, { method: 'DELETE' });
    cargar();
  }

  const cerradas = filas.filter((f) => f.fin_ms);
  const exitos = cerradas.filter((f) => f.completada);
  const tiempos = exitos.map((f) => f.segundos ?? 0);
  const prom = tiempos.length ? Math.round(tiempos.reduce((a, b) => a + b, 0) / tiempos.length) : null;
  const avisos = filas.reduce((a, f) => a + f.errores_duplicado + f.errores_peso + f.errores_formato, 0);

  return (
    <>
      <Barra titulo="Pruebas de usuario" derecha={<nav className="barra-nav"><a href="/validador">Validador</a><a href="/">Vista estudiante</a></nav>} />
      <main className="pagina pagina-ancha">
        <div className="encabezado">
          <p className="ruta">Hoja 4_Pruebas_Usuarios_4 · registro anónimo</p>
          <h1>Pruebas con participantes</h1>
        </div>

        <section className="bloque">
          <h2 className="bloque-tit">Siguiente participante</h2>
          <p className="suave">Reinicia el caso SOL-2026-0412 y abre un registro nuevo. El tiempo empieza cuando el participante abre la vista estudiante y termina al reenviar.</p>
          <div className="fila-form">
            <label>Dispositivo
              <select className="campo" value={dispositivo} onChange={(e) => setDispositivo(e.target.value)}>
                <option>Computadora</option><option>Celular</option>
              </select>
            </label>
            <button className="btn btn-primario" onClick={nueva}>Reiniciar caso e iniciar prueba</button>
            <a className="btn btn-secundario" href="/api/pruebas/csv"><Icono n="bajar" /> Descargar CSV</a>
          </div>
          {aviso && <Aviso tipo="ok">{aviso}</Aviso>}
        </section>

        <section className="resumen">
          <div><span className="cifra">{filas.length}</span><span>participantes</span></div>
          <div><span className="cifra">{cerradas.length ? Math.round((exitos.length / cerradas.length) * 100) + '%' : '—'}</span><span>completaron la tarea</span></div>
          <div><span className="cifra">{minutos(prom)}</span><span>tiempo promedio</span></div>
          <div><span className="cifra">{avisos}</span><span>avisos de validación</span></div>
        </section>

        <section className="bloque tabla-cont">
          <table className="tabla">
            <thead>
              <tr>
                <th>Participante</th><th>Dispositivo</th><th>Estado</th><th>Tiempo</th>
                <th title="Avisos de archivo duplicado">Dup.</th><th title="Avisos de peso">Peso</th><th title="Avisos de formato">Form.</th><th title="Veces que tocó la X">X</th>
                <th>Observaciones</th><th></th>
              </tr>
            </thead>
            <tbody>
              {filas.length === 0 && <tr><td colSpan={10} className="vacio">Aún no hay pruebas. Usa “Reiniciar caso e iniciar prueba”.</td></tr>}
              {filas.map((p) => (
                <tr key={p.id}>
                  <td><input className="campo campo-corto" defaultValue={p.participante} onBlur={(e) => e.target.value !== p.participante && editar(p.id, { participante: e.target.value })} aria-label="Código del participante" /></td>
                  <td>{p.dispositivo}<br /><small className="suave">{fecha(p.creado_en)}</small></td>
                  <td>{!p.fin_ms ? <span className="etq etq-curso">En curso</span> : p.completada ? <span className="etq etq-ok">Completó</span> : <span className="etq etq-no">No completó</span>}</td>
                  <td>{minutos(p.segundos)}</td>
                  <td>{p.errores_duplicado}</td><td>{p.errores_peso}</td><td>{p.errores_formato}</td><td>{p.archivos_quitados}</td>
                  <td><textarea className="campo" rows={2} defaultValue={p.observaciones} onBlur={(e) => e.target.value !== p.observaciones && editar(p.id, { observaciones: e.target.value })} placeholder="Notas del observador" /></td>
                  <td className="acciones-fila">
                    {!p.fin_ms && <button className="enlace" onClick={() => editar(p.id, { completada: false })}>Marcar no completó</button>}
                    <button className="enlace enlace-peligro" onClick={() => borrar(p)}>Eliminar</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      </main>
    </>
  );
}
