import type { Metadata, Viewport } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'استوديو المنتجات الإعلاني الذكي | Pocket AI Product Studio',
  description:
    'حوّل صور المنتجات العادية الملتقطة بكاميرا الهاتف إلى صور إعلانية بمستوى استوديو تصوير احترافي خلال ثوانٍ بتكلفة صفرية.',
  manifest: '/manifest.json',
  icons: {
    icon: '/icon.png',
    shortcut: '/icon.png',
    apple: '/icon.png',
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    title: 'Pocket Studio',
  },
};

export const viewport: Viewport = {
  themeColor: '#0D0D10',
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ar" dir="rtl" className="dark">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link
          rel="preconnect"
          href="https://fonts.gstatic.com"
          crossOrigin="anonymous"
        />
        <link
          href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+Arabic:wght@400;500;600;700&family=Playfair+Display:ital,wght@0,600;0,700;1,600&family=Plus+Jakarta+Sans:wght@400;500;600;700&family=Readex+Pro:wght@500;600;700&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="studio-grain bg-obsidian-950 text-ivory-100 antialiased selection:bg-champagne-500/30 selection:text-ivory-100">
        {children}
      </body>
    </html>
  );
}
