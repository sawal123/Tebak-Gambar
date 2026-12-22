import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Kuis Tebak Gambar — Mode Operator',
  description:
    'Aplikasi kuis tebak gambar internal dengan grid serpihan dinamis dan kontrol operator layar proyektor.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id" className="dark">
      <body className="min-h-screen bg-slate-950 font-sans text-slate-100 antialiased selection:bg-amber-400 selection:text-slate-950">
        {children}
      </body>
    </html>
  );
}
