import type { Metadata, Viewport } from 'next';
import './globals.css';

export const metadata: Metadata = { title: 'Bienestar Estudiantil · Ayuda de transporte' };
export const viewport: Viewport = { width: 'device-width', initialScale: 1, themeColor: '#124a3a' };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es">
      <body>{children}</body>
    </html>
  );
}
