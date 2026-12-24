import type { Metadata, Viewport } from 'next';
import Marco from '@/components/Marco';
import './globals.css';

export const metadata: Metadata = {
  title: { default: 'AndesClip ERP', template: '%s · AndesClip ERP' },
  description: 'Administración de arriendos para corredores: contratos, cobros, pagos y liquidaciones.',
  robots: { index: false, follow: false },
};
export const viewport: Viewport = { themeColor: '#0F2B4C', width: 'device-width', initialScale: 1, viewportFit: 'cover' };

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es-CL">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Figtree:wght@400;600;800&display=swap" />
      </head>
      <body><Marco>{children}</Marco></body>
    </html>
  );
}
