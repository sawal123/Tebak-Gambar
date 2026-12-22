# Kuis Tebak Gambar — Mode Operator

Aplikasi web kuis tebak gambar internal berbasis **Next.js (App Router + TypeScript)**, **Tailwind CSS**, dan **Supabase** (Database + Storage), siap di-deploy ke **Vercel** untuk tampilan proyektor/TV/share screen (rasio 16:9).

## Fitur Utama

- **Tanpa Login / Autentikasi:** Dirancang khusus untuk penggunaan internal oleh operator acara.
- **Layar Game Operator (`/`):**
  - Grid serpihan bernomor dinamis (`9`, `12`, `16`, `20`, `25`) dengan rasio proporsional (`3×3`, `4×3`, `4×4`, `5×4`, `5×5`) dan pemilih cepat di toolbar.
  - Mekanisme **3 Clue** (`0/3`–`3/3`): tombol **Clue Acak** (buka otomatis sesuai ukuran grid atau jumlah pilihan operator) dan **Klik Manual Kotak** (plus toggle opsional **Buka Bebas**).
  - **Reveal Jawaban** besar & kontras tinggi di bagian bawah layar, serta tombol **Reset Soal** dan navigasi antar soal.
  - Shortcut keyboard operator:
    - `Space`: Pakai 1 Clue (buka serpihan acak)
    - `Enter`: Reveal seluruh gambar & tampilkan jawaban
    - `ArrowRight` / `ArrowLeft`: Soal berikutnya / sebelumnya
    - `R`: Reset soal saat ini
    - `F`: Toggle mode Fullscreen (menyembunyikan toolbar non-esensial)
  - Efek suara ringan berbasis Web Audio API (tanpa file audio eksternal) dengan tombol Mute/Unmute.
- **Halaman Kelola Soal (`/manage`):**
  - Upload gambar dengan kompresi otomatis di sisi klien via `<canvas>` (lebar maksimal `1200px`, format `image/webp`, kualitas `0.85`).
  - Atur teks jawaban, jumlah serpihan default, urutan naik/turun, edit data, dan hapus soal sekaligus menghapus file gambar di Supabase Storage.

---

## 1. Setup Supabase

1. Buat proyek baru di [Supabase](https://supabase.com/).
2. Buka **SQL Editor** di dashboard Supabase, lalu salin dan jalankan seluruh isi file [`supabase/schema.sql`](./supabase/schema.sql).
   - Script ini otomatis membuat tabel `public.questions`, public bucket `quiz-images`, serta policy RLS `SELECT`, `INSERT`, `UPDATE`, `DELETE` untuk role `anon`.
3. Buka **Project Settings → API** dan catat:
   - `Project URL` (`NEXT_PUBLIC_SUPABASE_URL`)
   - `anon public` key (`NEXT_PUBLIC_SUPABASE_ANON_KEY`)

---

## 2. Setup Environment Variable Lokal

Salin `.env.local.example` menjadi `.env.local`:

```bash
cp .env.local.example .env.local
```

Isi kedua variabel di `.env.local`:

```env
NEXT_PUBLIC_SUPABASE_URL=https://your-project-id.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-supabase-anon-key
```

Jalankan server pengembangan lokal:

```bash
npm install
npm run dev
```

Buka `http://localhost:3000` untuk layar game dan `http://localhost:3000/manage` untuk mengelola soal.

---

## 3. Deploy ke Vercel

1. Push repositori ini ke GitHub/GitLab/Bitbucket.
2. Buka [Vercel](https://vercel.com/) → **Add New Project** → pilih repositori.
3. Pada bagian **Environment Variables**, tambahkan:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
4. Klik **Deploy**. Vercel akan menjalankan `npm run build` secara otomatis.
