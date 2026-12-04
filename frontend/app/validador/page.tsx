'use client';
import { useEffect, useState } from 'react';
import { Preview } from '../Preview';
import { api, dinero, ETIQUETA, ETIQUETA_VERSION, EstadoSolicitud, fecha, MOTIVO_ILEGIBLE, postJson, Solicitud, tamano } from '../lib';
import { Aviso, Barra, Estado, Icono } from '../ui';

type Fila = { id: string; estudiante_nombre: string; estudiante_id: string; carrera: string; estado: EstadoSolicitud; version: number; actualizado_en: string };
type Filtro = 'todas' | EstadoSolicitud;

const FILTROS: [Filtro, string][] = [['en_revision', 'Por revisar'], ['devuelta', 'Devueltas'], ['aprobada', 'Aprobadas'], ['todas', 'Todas']];
const MOTIVOS = [
  MOTIVO_ILEGIBLE,
  'La constancia no corresponde al periodo 2026-II',
  'La constancia no tiene firma o sello de la institución',
];

export default function ValidadorPage() {
  const [lista, setLista] = useState<Fila[]>([]);
  const [filtro, setFiltro] = useState<Filtro>('en_revision');
  const [sol, setSol] = useState<Solicitud | null>(null);
  const [verId, setVerId] = useState<number | null>(null);
  const [comparar, setComparar] = useState(false);
  const [devolviendo, setDevolviendo] = useState(false);
  const [motivo, setMotivo] = useState(MOTIVOS[0]);
  const [otro, setOtro] = useState('');
  const [aviso, setAviso] = useState<{ tipo: 'ok' | 'error'; msg: string } | null>(null);

  const recargar = () => api<Fila[]>('/solicitudes').then(setLista).catch((e) => setAviso({ tipo: 'error', msg: e.message }));
  useEffect(() => { recargar(); }, []);

  async function abrir(id: string) {
    const s = await api<Solicitud>(`/solicitudes/${id}`);
    setSol(s);
    setVerId(s.constancias[0]?.id ?? null);
    setComparar(false);
    setDevolviendo(false);
    setAviso(null);
  }

  async function accion(tipo: 'aprobar' | 'devolver') {
    if (!sol) return;
    try {
      const m = motivo === 'otro' ? otro.trim() : motivo;
      if (tipo === 'devolver' && !m) return setAviso({ tipo: 'error', msg: 'Escribe el motivo de la devolución.' });
      const s = await postJson<Solicitud>(`/solicitudes/${sol.id}/${tipo}`, { motivo: m });
      setSol(s);
      setVerId(s.constancias[0]?.id ?? null);
      setDevolviendo(false);
      setAviso({ tipo: 'ok', msg: tipo === 'aprobar' ? `${s.id} aprobada.` : `${s.id} devuelta al estudiante.` });
      recargar();
    } catch (e) {
      setAviso({ tipo: 'error', msg: (e as Error).message });
    }
  }

  const visibles = lista.filter((f) => filtro === 'todas' || f.estado === filtro);
  const ver = sol?.constancias.find((c) => c.id === verId);
  const previa = sol && ver ? sol.constancias.find((c) => c.version === ver.version - 1) : undefined;

  return (
    <>
      <Barra titulo="Panel del validador" derecha={<nav className="barra-nav"><a href="/pruebas">Pruebas de usuario</a><a href="/">Vista estudiante</a></nav>} />
      <main className="pagina pagina-ancha validador">
        <aside className="bandeja">
          <h1 className="h-seccion">Solicitudes asignadas</h1>
          <div className="filtros" role="tablist">
            {FILTROS.map(([f, t]) => (
              <button key={f} role="tab" aria-selected={filtro === f} onClick={() => setFiltro(f)}>
                {t} <span className="cuenta">{f === 'todas' ? lista.length : lista.filter((x) => x.estado === f).length}</span>
              </button>
            ))}
          </div>
          <ul className="lista">
            {visibles.length === 0 && <li className="vacio">No hay solicitudes en este filtro.</li>}
            {visibles.map((f) => (
              <li key={f.id}>
                <button className={sol?.id === f.id ? 'activa' : ''} onClick={() => abrir(f.id)}>
                  <span className="lista-l1"><strong>{f.estudiante_nombre}</strong><span className="suave">{fecha(f.actualizado_en).split(',')[0]}</span></span>
                  <span className="lista-l2"><span className="codigo">{f.id}</span> · v{f.version}</span>
                  <Estado estado={f.estado} texto={ETIQUETA[f.estado]} />
                </button>
              </li>
            ))}
          </ul>
        </aside>

        <section className="detalle">
          {!sol ? (
            <div className="vacio-grande">Selecciona una solicitud de la lista para revisarla.</div>
          ) : (
            <>
              <div className="bloque">
                <div className="bloque-cab">
                  <div>
                    <span className="codigo">{sol.id}</span>
                    <h2 className="h-det">{sol.estudiante_nombre}</h2>
                    <p className="suave">{sol.estudiante_id} · {sol.carrera}</p>
                  </div>
                  <Estado estado={sol.estado} texto={ETIQUETA[sol.estado]} />
                </div>
                <dl className="datos datos-3">
                  <div><dt>Beneficio</dt><dd>Ayuda de transporte</dd></div>
                  <div><dt>Periodo</dt><dd>{sol.periodo}</dd></div>
                  <div><dt>Monto mensual</dt><dd>{dinero(sol.monto)}</dd></div>
                </dl>
                {sol.estado === 'devuelta' && sol.motivo && <Aviso tipo="info">Esperando corrección del estudiante. Motivo: {sol.motivo}</Aviso>}
              </div>

              <div className="bloque">
                <div className="bloque-cab">
                  <h3 className="bloque-tit">Constancia</h3>
                  {previa && <label className="check"><input type="checkbox" checked={comparar} onChange={(e) => setComparar(e.target.checked)} /> Comparar con v{previa.version}</label>}
                </div>
                <div className="versiones">
                  {sol.constancias.map((c) => (
                    <button key={c.id} aria-pressed={verId === c.id} onClick={() => setVerId(c.id)}>
                      <span><strong>v{c.version}</strong> · {ETIQUETA_VERSION[c.estado]}</span>
                      <span className="suave">{tamano(c.tamano)} · {fecha(c.creado_en)}</span>
                    </button>
                  ))}
                </div>
                {ver && (
                  <div className={comparar && previa ? 'comparar' : ''}>
                    {comparar && previa && (
                      <figure>
                        <figcaption>v{previa.version} · {previa.nombre}</figcaption>
                        <div className="vista"><Preview key={previa.id} src={`/api/constancias/${previa.id}/archivo`} mime={previa.mime} alto="bajo" /></div>
                      </figure>
                    )}
                    <figure>
                      <figcaption>
                        v{ver.version} · <span className="romper">{ver.nombre}</span>
                        <a href={`/api/constancias/${ver.id}/archivo`} target="_blank" rel="noreferrer" className="enlace-icono"><Icono n="abrir" size={16} /> Abrir</a>
                      </figcaption>
                      <div className="vista"><Preview key={ver.id} src={`/api/constancias/${ver.id}/archivo`} mime={ver.mime} alto={comparar ? 'bajo' : 'normal'} /></div>
                    </figure>
                  </div>
                )}
              </div>

              {aviso && <Aviso tipo={aviso.tipo}>{aviso.msg}</Aviso>}

              {sol.estado === 'en_revision' && (
                <div className="bloque">
                  <h3 className="bloque-tit">Decisión</h3>
                  {!devolviendo ? (
                    <div className="acciones">
                      <button className="btn btn-primario" onClick={() => accion('aprobar')}><Icono n="check" /> Aprobar solicitud</button>
                      <button className="btn btn-peligro-borde" onClick={() => setDevolviendo(true)}>Devolver al estudiante</button>
                    </div>
                  ) : (
                    <div className="form-devolver">
                      <p>El estudiante verá este motivo en la alerta superior de su aplicación.</p>
                      {MOTIVOS.map((m) => (
                        <label key={m} className="radio"><input type="radio" name="motivo" checked={motivo === m} onChange={() => setMotivo(m)} /> {m}</label>
                      ))}
                      <label className="radio"><input type="radio" name="motivo" checked={motivo === 'otro'} onChange={() => setMotivo('otro')} /> Otro motivo</label>
                      {motivo === 'otro' && <textarea className="campo" rows={2} value={otro} onChange={(e) => setOtro(e.target.value)} placeholder="Escribe el motivo en una oración" autoFocus />}
                      <div className="acciones">
                        <button className="btn btn-peligro" onClick={() => accion('devolver')}>Confirmar devolución</button>
                        <button className="btn btn-secundario" onClick={() => setDevolviendo(false)}>Cancelar</button>
                      </div>
                    </div>
                  )}
                </div>
              )}

              <div className="bloque">
                <h3 className="bloque-tit">Historial</h3>
                <ol className="linea-tiempo">
                  {sol.historial.map((h, i) => (
                    <li key={i}><span className="lt-fecha">{fecha(h.fecha)} · {h.actor}</span><span>{h.evento}</span></li>
                  ))}
                </ol>
              </div>
            </>
          )}
        </section>
      </main>
    </>
  );
}
