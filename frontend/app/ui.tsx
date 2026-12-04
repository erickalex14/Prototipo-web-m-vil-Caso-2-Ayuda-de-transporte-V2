import type { ReactNode } from 'react';

const PATHS: Record<string, ReactNode> = {
  alerta: <><path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" /><path d="M12 9v4M12 17h.01" /></>,
  error: <><circle cx="12" cy="12" r="10" /><path d="M12 8v4M12 16h.01" /></>,
  info: <><circle cx="12" cy="12" r="10" /><path d="M12 16v-4M12 8h.01" /></>,
  ok: <><circle cx="12" cy="12" r="10" /><path d="m8 12 3 3 5-6" /></>,
  check: <path d="M20 6 9 17l-5-5" />,
  subir: <><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /><path d="m17 8-5-5-5 5M12 3v12" /></>,
  bajar: <><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /><path d="m7 10 5 5 5-5M12 15V3" /></>,
  camara: <><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" /><circle cx="12" cy="13" r="4" /></>,
  archivo: <><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" /><path d="M14 2v6h6M8 13h8M8 17h5" /></>,
  x: <path d="M18 6 6 18M6 6l12 12" />,
  atras: <path d="M19 12H5M12 19l-7-7 7-7" />,
  izq: <path d="m15 18-6-6 6-6" />,
  der: <path d="m9 18 6-6-6-6" />,
  cambiar: <><path d="M21 2v6h-6M3 22v-6h6" /><path d="M3.5 9a9 9 0 0 1 14.9-3.4L21 8M3 16l2.6 2.4A9 9 0 0 0 20.5 15" /></>,
  abrir: <><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" /><path d="M15 3h6v6M10 14 21 3" /></>,
};

export function Icono({ n, size = 20 }: { n: keyof typeof PATHS; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden className="icono">
      {PATHS[n]}
    </svg>
  );
}

export function Barra({ titulo, derecha }: { titulo: string; derecha?: ReactNode }) {
  return (
    <header className="barra">
      <div className="barra-in">
        <div className="marca">
          <span className="sello" aria-hidden>BE</span>
          <span>
            <span className="marca-org">Bienestar Estudiantil</span>
            <span className="marca-tit">{titulo}</span>
          </span>
        </div>
        {derecha}
      </div>
    </header>
  );
}

export function Estado({ estado, texto }: { estado: string; texto: string }) {
  return <span className={`estado estado-${estado}`}><span className="punto" aria-hidden />{texto}</span>;
}

export function Aviso({ tipo, children }: { tipo: 'error' | 'ok' | 'info'; children: ReactNode }) {
  return (
    <div className={`aviso aviso-${tipo}`} role={tipo === 'error' ? 'alert' : 'status'}>
      <Icono n={tipo} />
      <div>{children}</div>
    </div>
  );
}
