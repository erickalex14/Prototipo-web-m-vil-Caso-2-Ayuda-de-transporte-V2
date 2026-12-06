'use client';
import { useEffect, useRef, useState } from 'react';
import { Indicador3 } from './Indicador3';
import { Preview } from './Preview';
import {
  api, ArchivoValidado, dinero, ETIQUETA, fecha, MSG_OK, postJson, registrar, Solicitud, SOLICITUD_ID, subirArchivo, tamano, validarArchivo,
} from './lib';
import { Aviso, Barra, Estado, Icono } from './ui';

type Vista = 'inicio' | 'reemplazar' | 'comprobante';
type Seleccion = { file: File; url: string };
type Carga = { tipo: 'revisando' } | { tipo: 'subiendo'; pct: number } | { tipo: 'error'; msg: string } | { tipo: 'ok'; datos: ArchivoValidado };

export default function EstudiantePage() {
  const [sol, setSol] = useState<Solicitud | null>(null);
  const [errorRed, setErrorRed] = useState('');
  const [vista, setVista] = useState<Vista>('inicio');
  const [sel, setSel] = useState<Seleccion | null>(null);
  const [carga, setCarga] = useState<Carga | null>(null);
  const [comparar, setComparar] = useState<'nuevo' | 'devuelto'>('nuevo');
  const [arrastrando, setArrastrando] = useState(false);
  const [toast, setToast] = useState('');
  const inputArchivo = useRef<HTMLInputElement>(null);
  const inputCamara = useRef<HTMLInputElement>(null);

  async function cargar() {
    try {
      const s = await api<Solicitud>(`/solicitudes/${SOLICITUD_ID}`);
      setSol(s);
      setErrorRed('');
      if (s.estado === 'devuelta') registrar('inicio');
    } catch (e) {
      setErrorRed((e as Error).message);
    }
  }
  useEffect(() => { cargar(); }, []);
  useEffect(() => { window.scrollTo(0, 0); }, [vista]);

  function limpiar() {
    if (sel) URL.revokeObjectURL(sel.url);
    setSel(null);
    setCarga(null);
    setComparar('nuevo');
  }

  function quitar() {
    registrar('quitar');
    limpiar();
  }

  async function procesar(file: File | undefined) {
    if (!file || !sol) return;
    limpiar();
    setCarga({ tipo: 'revisando' });

    // Indicador 2B: validación silenciosa en el navegador (formato, peso, bytes y SHA-256)
    const error = await validarArchivo(file, sol.anterior);
    if (error) registrar(error.tipo);
    // Caso de error intencional: más de 5 MB o formato no válido no se sube ni se previsualiza, solo se avisa
    if (error && error.tipo !== 'duplicado') return setCarga({ tipo: 'error', msg: error.msg });
    setSel({ file, url: URL.createObjectURL(file) });
    if (error) return setCarga({ tipo: 'error', msg: error.msg });
    // El servidor repite la validación antes de guardar
    try {
      const datos = await subirArchivo<ArchivoValidado>(`/solicitudes/${sol.id}/constancia`, file, (pct) => setCarga({ tipo: 'subiendo', pct }));
      setCarga({ tipo: 'ok', datos });
      window.dispatchEvent(new CustomEvent('indicador3:listo', { detail: datos })); // gancho Indicador 3
    } catch (e) {
      setCarga({ tipo: 'error', msg: (e as Error).message });
    }
  }

  function elegir(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    e.target.value = ''; // permite volver a elegir el mismo archivo
    procesar(f);
  }

  async function reiniciar() {
    if (!confirm('¿Reiniciar el caso de prueba para el siguiente participante?')) return;
    const movil = matchMedia('(pointer: coarse)').matches;
    const r = await postJson<{ participante: string; dispositivo: string }>('/pruebas', { dispositivo: movil ? 'Celular' : 'Computadora' });
    limpiar();
    setVista('inicio');
    await cargar();
    setToast(`Caso reiniciado. Registro abierto para ${r.participante} (${r.dispositivo}).`);
    setTimeout(() => setToast(''), 4000);
  }

  if (errorRed && !sol)
    return (
      <main className="pagina">
        <Aviso tipo="error">No se pudo conectar con el servidor. Verifica que la API esté encendida. <button className="enlace" onClick={cargar}>Reintentar</button></Aviso>
      </main>
    );
  if (!sol) return <main className="pagina"><p className="suave">Cargando…</p></main>;

  const iniciales = sol.estudiante_nombre.split(' ').map((p) => p[0]).join('').slice(0, 2);
  const devuelta = sol.estado === 'devuelta';
  const vigente = sol.constancias[0];

  return (
    <>
      <Barra titulo="Mis trámites" derecha={<span className="usuario"><span className="avatar">{iniciales}</span><span className="solo-escritorio">{sol.estudiante_nombre}</span></span>} />

      {/* Indicador 1: alerta superior */}
      {devuelta && vista === 'inicio' && (
        <div className="banner" role="alert">
          <div className="banner-in">
            <Icono n="alerta" size={22} />
            <p>{sol.motivo}</p>
            <button className="btn btn-oscuro" onClick={() => setVista('reemplazar')}>Reemplazar archivo</button>
          </div>
        </div>
      )}

      <main className="pagina">
        {vista === 'inicio' && (
          <>
            <div className="encabezado">
              <p className="ruta">{sol.estudiante_id} · {sol.carrera}</p>
              <h1>{sol.beneficio}</h1>
            </div>

            <section className="bloque">
              <div className="bloque-cab">
                <span className="codigo">{sol.id}</span>
                <Estado estado={sol.estado} texto={ETIQUETA[sol.estado]} />
              </div>
              <dl className="datos">
                <div><dt>Periodo</dt><dd>{sol.periodo}</dd></div>
                <div><dt>Monto mensual</dt><dd>{dinero(sol.monto)}</dd></div>
                <div><dt>Constancia</dt><dd className="romper">{vigente.nombre} <span className="suave">(v{vigente.version})</span></dd></div>
                <div><dt>Última actualización</dt><dd>{fecha(sol.actualizado_en)}</dd></div>
              </dl>
              {sol.estado === 'en_revision' && <Aviso tipo="info">Tu solicitud está en revisión. Te avisaremos aquí cuando el validador responda.</Aviso>}
              {sol.estado === 'aprobada' && <Aviso tipo="ok">Tu solicitud fue aprobada. El beneficio se acreditará en el próximo pago.</Aviso>}
            </section>

            <section className="bloque">
              <h2 className="bloque-tit">Historial</h2>
              <ol className="linea-tiempo">
                {sol.historial.map((h, i) => (
                  <li key={i}>
                    <span className="lt-fecha">{fecha(h.fecha)} · {h.actor}</span>
                    <span>{h.evento}</span>
                  </li>
                ))}
              </ol>
            </section>
          </>
        )}

        {vista === 'reemplazar' && (
          <>
            <button className="volver" onClick={() => { limpiar(); setVista('inicio'); }}><Icono n="atras" size={18} /> Mis trámites</button>
            <div className="encabezado">
              <p className="ruta">{sol.id}</p>
              <h1>Reemplazar constancia</h1>
            </div>

            <ol className="pasos" aria-label="Pasos">
              <li className={!sel ? 'actual' : 'hecho'}>Elegir archivo</li>
              <li className={sel && carga?.tipo !== 'ok' ? 'actual' : carga?.tipo === 'ok' ? 'hecho' : ''}>Revisar</li>
              <li className={carga?.tipo === 'ok' ? 'actual' : ''}>Reenviar</li>
            </ol>

            <section className="bloque">
              {!sel && <p className="motivo"><strong>Motivo de la devolución:</strong> {sol.motivo}</p>}

              <input ref={inputArchivo} type="file" accept="application/pdf,image/jpeg,image/png" hidden onChange={elegir} />
              <input ref={inputCamara} type="file" accept="image/*" capture="environment" hidden onChange={elegir} />

              {!sel && carga?.tipo === 'revisando' && <p className="suave">Revisando el archivo…</p>}
              {!sel && carga?.tipo === 'error' && <Aviso tipo="error">{carga.msg}</Aviso>}
              {!sel ? (
                <div
                  className={`zona ${arrastrando ? 'zona-activa' : ''}`}
                  onDragOver={(e) => { e.preventDefault(); setArrastrando(true); }}
                  onDragLeave={() => setArrastrando(false)}
                  onDrop={(e) => { e.preventDefault(); setArrastrando(false); procesar(e.dataTransfer.files[0]); }}
                >
                  <Icono n="subir" size={28} />
                  <p className="solo-escritorio">Arrastra aquí tu constancia o</p>
                  <div className="zona-botones">
                    <button className="btn btn-primario" onClick={() => inputArchivo.current?.click()}><Icono n="archivo" /> Elegir archivo</button>
                    <button className="btn btn-secundario solo-movil" onClick={() => inputCamara.current?.click()}><Icono n="camara" /> Tomar foto</button>
                  </div>
                  <p className="pie-zona">PDF, JPG o PNG · máximo 5 MB</p>
                </div>
              ) : (
                <>
                  {/* Indicador 2B: mensaje de estado arriba de la vista previa para que se vea sin desplazarse */}
                  {carga?.tipo === 'revisando' && <p className="suave">Revisando el archivo…</p>}
                  {carga?.tipo === 'subiendo' && (
                    <div className="progreso" role="progressbar" aria-valuenow={carga.pct} aria-valuemin={0} aria-valuemax={100}>
                      <div style={{ width: `${carga.pct}%` }} /><span>Subiendo {carga.pct}%</span>
                    </div>
                  )}
                  {carga?.tipo === 'error' && <Aviso tipo="error">{carga.msg}</Aviso>}
                  {carga?.tipo === 'ok' && (
                    <Aviso tipo="ok">
                      {MSG_OK}
                      <button className="enlace enlace-bloque" onClick={() => document.getElementById('i3')?.scrollIntoView({ behavior: 'smooth', block: 'center' })}>
                        Continuar al reenvío
                      </button>
                    </Aviso>
                  )}

                  {/* Indicador 2A: vista previa + X + cambiar */}
                  <div className="pestanas" role="tablist">
                    <button role="tab" aria-selected={comparar === 'nuevo'} onClick={() => setComparar('nuevo')}>Nuevo documento</button>
                    <button role="tab" aria-selected={comparar === 'devuelto'} onClick={() => setComparar('devuelto')}>Documento devuelto</button>
                  </div>
                  <div className="vista">
                    {comparar === 'nuevo' ? (
                      <>
                        <button className="btn-x" onClick={quitar} aria-label="Quitar archivo" title="Quitar archivo"><Icono n="x" size={22} /></button>
                        <Preview src={sel.url} mime={sel.file.type} />
                      </>
                    ) : (
                      <Preview src={`/api/constancias/${sol.anterior.id}/archivo`} mime={sol.anterior.mime} />
                    )}
                  </div>
                  <div className="archivo-fila">
                    <Icono n="archivo" />
                    <span className="romper">{comparar === 'nuevo' ? sel.file.name : sol.anterior.nombre}</span>
                    <span className="suave">{tamano(comparar === 'nuevo' ? sel.file.size : sol.anterior.tamano)}</span>
                  </div>

                  <button className="btn btn-secundario btn-ancho" onClick={() => inputArchivo.current?.click()}><Icono n="cambiar" /> Cambiar archivo</button>
                </>
              )}
            </section>

            {carga?.tipo === 'ok' && (
              <Indicador3 datos={carga.datos} onReenviado={(s) => { setSol(s); limpiar(); setVista('comprobante'); }} />
            )}
          </>
        )}

        {vista === 'comprobante' && (
          <section className="bloque comprobante">
            <span className="comprobante-icono"><Icono n="check" size={30} /></span>
            <h1>Solicitud reenviada</h1>
            <p className="suave">El validador revisará tu nueva constancia. Puedes seguir el estado en Mis trámites.</p>
            {sol.comprobante && (
              <dl className="datos">
                <div><dt>Comprobante</dt><dd>{sol.comprobante.codigo}</dd></div>
                <div><dt>Fecha</dt><dd>{fecha(sol.comprobante.fecha)}</dd></div>
                <div><dt>Documento</dt><dd className="romper">{sol.comprobante.archivo}</dd></div>
                <div><dt>Estado</dt><dd><Estado estado={sol.estado} texto={ETIQUETA[sol.estado]} /></dd></div>
              </dl>
            )}
            <button className="btn btn-primario btn-ancho" onClick={() => setVista('inicio')}>Volver a Mis trámites</button>
          </section>
        )}

        <footer className="pie">
          <a href="/validador">Acceso validador</a>
          <button onClick={reiniciar}>Reiniciar caso de prueba</button>
        </footer>
      </main>

      {toast && <div className="toast" role="status">{toast}</div>}
    </>
  );
}
