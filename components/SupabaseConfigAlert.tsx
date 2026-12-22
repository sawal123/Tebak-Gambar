'use client';

import { AlertTriangle, Database, FileCode2 } from 'lucide-react';

export default function SupabaseConfigAlert() {
  return (
    <div className="mx-auto flex min-h-[70vh] max-w-2xl items-center justify-center p-6">
      <div className="w-full rounded-2xl border border-amber-500/40 bg-slate-900/90 p-6 shadow-2xl md:p-8">
        <div className="mb-4 flex items-center gap-3 text-amber-400">
          <AlertTriangle className="h-7 w-7 shrink-0" />
          <h1 className="text-xl font-bold text-slate-100 md:text-2xl">
            Konfigurasi Supabase Diperlukan
          </h1>
        </div>

        <p className="mb-5 text-sm leading-relaxed text-slate-300 md:text-base">
          Variabel lingkungan Supabase belum terdeteksi. Lengkapi langkah berikut sebelum
          menjalankan permainan atau mengelola soal:
        </p>

        <ol className="space-y-3 text-sm text-slate-200 md:text-base">
          <li className="flex items-start gap-3 rounded-xl border border-slate-800 bg-slate-950/70 p-3.5">
            <Database className="mt-0.5 h-5 w-5 shrink-0 text-sky-400" />
            <div>
              <span className="font-semibold text-white">1. Jalankan Skema SQL:</span> Buka{' '}
              <span className="font-medium text-sky-300">Supabase SQL Editor</span> dan jalankan isi
              file <code className="rounded bg-slate-800 px-1.5 py-0.5 text-amber-300">supabase/schema.sql</code>.
            </div>
          </li>
          <li className="flex items-start gap-3 rounded-xl border border-slate-800 bg-slate-950/70 p-3.5">
            <FileCode2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-400" />
            <div>
              <span className="font-semibold text-white">2. Atur Environment Variable:</span> Salin{' '}
              <code className="rounded bg-slate-800 px-1.5 py-0.5 text-amber-300">.env.local.example</code>{' '}
              menjadi{' '}
              <code className="rounded bg-slate-800 px-1.5 py-0.5 text-amber-300">.env.local</code>, lalu
              isi <code className="rounded bg-slate-800 px-1.5 py-0.5 text-emerald-300">NEXT_PUBLIC_SUPABASE_URL</code> dan{' '}
              <code className="rounded bg-slate-800 px-1.5 py-0.5 text-emerald-300">NEXT_PUBLIC_SUPABASE_ANON_KEY</code>.
            </div>
          </li>
        </ol>
      </div>
    </div>
  );
}
