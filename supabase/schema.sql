-- =============================================================================
-- Kuis Tebak Gambar (Mode Operator) - Supabase Schema & RLS Policies
-- Jalankan seluruh script ini di Supabase Dashboard -> SQL Editor.
-- =============================================================================

-- 1. Tabel questions
CREATE TABLE IF NOT EXISTS public.questions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  image_url text NOT NULL,
  answer text NOT NULL,
  tile_count int2 NOT NULL DEFAULT 12 CHECK (tile_count IN (9, 12, 16, 20, 25)),
  order_index int4 NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Index untuk pengurutan soal yang cepat
CREATE INDEX IF NOT EXISTS idx_questions_order_created
  ON public.questions (order_index ASC, created_at ASC);

-- Aktifkan Row Level Security (RLS) pada tabel questions
ALTER TABLE public.questions ENABLE ROW LEVEL SECURITY;

-- Hapus policy lama jika ada agar script aman dijalankan ulang
DROP POLICY IF EXISTS "Allow anon SELECT on questions" ON public.questions;
DROP POLICY IF EXISTS "Allow anon INSERT on questions" ON public.questions;
DROP POLICY IF EXISTS "Allow anon UPDATE on questions" ON public.questions;
DROP POLICY IF EXISTS "Allow anon DELETE on questions" ON public.questions;

-- Policy RLS untuk role anon (aplikasi internal tanpa login)
CREATE POLICY "Allow anon SELECT on questions"
  ON public.questions
  FOR SELECT
  TO anon
  USING (true);

CREATE POLICY "Allow anon INSERT on questions"
  ON public.questions
  FOR INSERT
  TO anon
  WITH CHECK (true);

CREATE POLICY "Allow anon UPDATE on questions"
  ON public.questions
  FOR UPDATE
  TO anon
  USING (true)
  WITH CHECK (true);

CREATE POLICY "Allow anon DELETE on questions"
  ON public.questions
  FOR DELETE
  TO anon
  USING (true);

-- =============================================================================
-- 2. Public Storage Bucket: quiz-images
-- =============================================================================

INSERT INTO storage.buckets (id, name, public)
VALUES ('quiz-images', 'quiz-images', true)
ON CONFLICT (id) DO UPDATE SET public = true;

-- Policy RLS untuk storage.objects pada bucket quiz-images (role anon)
DROP POLICY IF EXISTS "Allow anon SELECT on quiz-images" ON storage.objects;
DROP POLICY IF EXISTS "Allow anon INSERT on quiz-images" ON storage.objects;
DROP POLICY IF EXISTS "Allow anon UPDATE on quiz-images" ON storage.objects;
DROP POLICY IF EXISTS "Allow anon DELETE on quiz-images" ON storage.objects;

CREATE POLICY "Allow anon SELECT on quiz-images"
  ON storage.objects
  FOR SELECT
  TO anon
  USING (bucket_id = 'quiz-images');

CREATE POLICY "Allow anon INSERT on quiz-images"
  ON storage.objects
  FOR INSERT
  TO anon
  WITH CHECK (bucket_id = 'quiz-images');

CREATE POLICY "Allow anon UPDATE on quiz-images"
  ON storage.objects
  FOR UPDATE
  TO anon
  USING (bucket_id = 'quiz-images')
  WITH CHECK (bucket_id = 'quiz-images');

CREATE POLICY "Allow anon DELETE on quiz-images"
  ON storage.objects
  FOR DELETE
  TO anon
  USING (bucket_id = 'quiz-images');
