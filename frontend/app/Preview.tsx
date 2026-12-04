'use client';
import { useEffect, useRef, useState } from 'react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { Icono } from './ui';

/** Vista previa visual: imagen tal cual; PDF renderizado con pdf.js (funciona igual en celular y computadora). */
export function Preview({ src, mime, alto = 'normal' }: { src: string; mime: string; alto?: 'normal' | 'bajo' }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [doc, setDoc] = useState<PDFDocumentProxy | null>(null);
  const [pagina, setPagina] = useState(1);
  const [estado, setEstado] = useState<'cargando' | 'listo' | 'error'>('cargando');

  useEffect(() => {
    if (mime !== 'application/pdf') return;
    let cancel = false;
    setEstado('cargando');
    setDoc(null);
    setPagina(1);
    (async () => {
      try {
        const pdfjs = await import('pdfjs-dist');
        pdfjs.GlobalWorkerOptions.workerSrc = '/pdf.worker.min.mjs';
        const d = await pdfjs.getDocument({ url: src }).promise;
        if (!cancel) setDoc(d);
      } catch {
        if (!cancel) setEstado('error');
      }
    })();
    return () => { cancel = true; };
  }, [src, mime]);

  useEffect(() => {
    if (!doc) return;
    let cancel = false;
    let tarea: { cancel: () => void } | null = null;
    (async () => {
      try {
        const page = await doc.getPage(pagina);
        const c = canvas.current;
        if (cancel || !c) return;
        const ancho = c.parentElement!.clientWidth || 600;
        const viewport = page.getViewport({ scale: (ancho * (window.devicePixelRatio || 1)) / page.getViewport({ scale: 1 }).width });
        c.width = viewport.width;
        c.height = viewport.height;
        const t = page.render({ canvas: c, viewport });
        tarea = t;
        await t.promise;
        if (!cancel) setEstado('listo');
      } catch (e) {
        if (!cancel && (e as Error)?.name !== 'RenderingCancelledException') setEstado('error');
      }
    })();
    // Cancela el render anterior: dos renders sobre el mismo canvas mezclan el texto
    return () => { cancel = true; tarea?.cancel(); };
  }, [doc, pagina]);

  const clase = `vista-media ${alto === 'bajo' ? 'vista-baja' : ''}`;

  if (mime.startsWith('image/')) return <img src={src} alt="Vista previa del documento" className={clase} />;
  if (mime !== 'application/pdf') return <p className="vista-nota">Este formato no tiene vista previa.</p>;
  if (estado === 'error') return <p className="vista-nota">No se pudo mostrar la vista previa de este PDF. Puede estar dañado.</p>;

  return (
    <>
      {estado === 'cargando' && <p className="vista-nota">Generando vista previa…</p>}
      <canvas ref={canvas} className={clase} aria-label={`Vista previa del PDF, página ${pagina}`} hidden={estado !== 'listo'} />
      {doc && doc.numPages > 1 && (
        <div className="paginas">
          <button className="btn-icono" onClick={() => setPagina((p) => p - 1)} disabled={pagina === 1} aria-label="Página anterior"><Icono n="izq" /></button>
          <span>Página {pagina} de {doc.numPages}</span>
          <button className="btn-icono" onClick={() => setPagina((p) => p + 1)} disabled={pagina === doc.numPages} aria-label="Página siguiente"><Icono n="der" /></button>
        </div>
      )}
    </>
  );
}
