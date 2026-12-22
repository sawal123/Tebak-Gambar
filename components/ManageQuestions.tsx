'use client';

import { useCallback, useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import Link from 'next/link';
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Check,
  ImagePlus,
  Loader2,
  Pencil,
  PlusCircle,
  Trash2,
  X,
} from 'lucide-react';
import {
  extractStoragePathFromPublicUrl,
  getSupabaseClient,
  isSupabaseConfigured,
  normalizeTileCount,
  QUIZ_IMAGES_BUCKET,
  TILE_GRID_MAP,
  VALID_TILE_COUNTS,
  type Question,
  type TileCount,
} from '@/lib/supabase';
import {
  compressImageToWebp,
  formatFileSize,
  type CompressedImageResult,
} from '@/lib/imageCompress';
import SupabaseConfigAlert from '@/components/SupabaseConfigAlert';

export default function ManageQuestions() {
  const configured = isSupabaseConfigured();

  const [questions, setQuestions] = useState<Question[]>([]);
  const [loading, setLoading] = useState<boolean>(configured);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  // State form upload baru
  const [compressedResult, setCompressedResult] =
    useState<CompressedImageResult | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [isCompressing, setIsCompressing] = useState<boolean>(false);
  const [answer, setAnswer] = useState<string>('');
  const [tileCount, setTileCount] = useState<TileCount>(12);
  const [orderIndex, setOrderIndex] = useState<number>(1);
  const [submitting, setSubmitting] = useState<boolean>(false);

  // State edit inline
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editAnswer, setEditAnswer] = useState<string>('');
  const [editTileCount, setEditTileCount] = useState<TileCount>(12);
  const [editOrderIndex, setEditOrderIndex] = useState<number>(0);
  const [savingEdit, setSavingEdit] = useState<boolean>(false);

  // State aksi baris (reordering / deleting)
  const [busyRowId, setBusyRowId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const fetchQuestions = useCallback(async () => {
    if (!configured) {
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const supabase = getSupabaseClient();
      const { data, error: fetchError } = await supabase
        .from('questions')
        .select('*')
        .order('order_index', { ascending: true })
        .order('created_at', { ascending: true });

      if (fetchError) throw fetchError;

      const list: Question[] = (data ?? []).map((item) => ({
        ...item,
        tile_count: normalizeTileCount(item.tile_count),
      }));

      setQuestions(list);
      const maxOrder = list.reduce(
        (max, item) => Math.max(max, item.order_index),
        0
      );
      setOrderIndex(maxOrder + 1);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Gagal mengambil daftar soal dari Supabase.'
      );
    } finally {
      setLoading(false);
    }
  }, [configured]);

  useEffect(() => {
    void fetchQuestions();
  }, [fetchQuestions]);

  // Bersihkan object URL preview saat berubah/unmount
  useEffect(() => {
    return () => {
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl);
      }
    };
  }, [previewUrl]);

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setFeedback(null);
    setIsCompressing(true);

    try {
      const result = await compressImageToWebp(file);
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl);
      }
      const nextPreview = URL.createObjectURL(result.blob);
      setCompressedResult(result);
      setPreviewUrl(nextPreview);
    } catch (err) {
      setCompressedResult(null);
      setPreviewUrl(null);
      setFeedback({
        type: 'error',
        message:
          err instanceof Error
            ? err.message
            : 'Gagal memproses gambar yang dipilih.',
      });
    } finally {
      setIsCompressing(false);
    }
  };

  const handleUploadSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!compressedResult) {
      setFeedback({
        type: 'error',
        message: 'Pilih file gambar terlebih dahulu.',
      });
      return;
    }

    const trimmedAnswer = answer.trim();
    if (!trimmedAnswer) {
      setFeedback({
        type: 'error',
        message: 'Teks jawaban tidak boleh kosong.',
      });
      return;
    }

    setSubmitting(true);
    setFeedback(null);

    const supabase = getSupabaseClient();
    const randomSuffix =
      typeof crypto !== 'undefined' && crypto.randomUUID
        ? crypto.randomUUID().slice(0, 8)
        : Math.random().toString(36).slice(2, 10);
    const storagePath = `soal-${Date.now()}-${randomSuffix}.webp`;

    try {
      const { error: uploadError } = await supabase.storage
        .from(QUIZ_IMAGES_BUCKET)
        .upload(storagePath, compressedResult.file, {
          contentType: 'image/webp',
          cacheControl: '3600',
          upsert: false,
        });

      if (uploadError) throw uploadError;

      const {
        data: { publicUrl },
      } = supabase.storage.from(QUIZ_IMAGES_BUCKET).getPublicUrl(storagePath);

      const { error: insertError } = await supabase.from('questions').insert({
        image_url: publicUrl,
        answer: trimmedAnswer,
        tile_count: tileCount,
        order_index: Number.isFinite(orderIndex) ? orderIndex : 0,
      });

      if (insertError) {
        // Bersihkan file storage jika insert tabel gagal
        await supabase.storage.from(QUIZ_IMAGES_BUCKET).remove([storagePath]);
        throw insertError;
      }

      if (previewUrl) {
        URL.revokeObjectURL(previewUrl);
      }
      setCompressedResult(null);
      setPreviewUrl(null);
      setAnswer('');
      setFeedback({
        type: 'success',
        message: 'Soal baru berhasil dikompresi, diunggah, dan disimpan.',
      });
      await fetchQuestions();
    } catch (err) {
      setFeedback({
        type: 'error',
        message:
          err instanceof Error
            ? err.message
            : 'Terjadi kesalahan saat menyimpan soal.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const startEdit = (q: Question) => {
    setEditingId(q.id);
    setEditAnswer(q.answer);
    setEditTileCount(normalizeTileCount(q.tile_count));
    setEditOrderIndex(q.order_index);
    setConfirmDeleteId(null);
  };

  const cancelEdit = () => {
    setEditingId(null);
  };

  const handleSaveEdit = async (id: string) => {
    const trimmed = editAnswer.trim();
    if (!trimmed) {
      setFeedback({
        type: 'error',
        message: 'Jawaban tidak boleh kosong.',
      });
      return;
    }

    setSavingEdit(true);
    setFeedback(null);
    try {
      const supabase = getSupabaseClient();
      const { error: updateError } = await supabase
        .from('questions')
        .update({
          answer: trimmed,
          tile_count: editTileCount,
          order_index: Number.isFinite(editOrderIndex) ? editOrderIndex : 0,
        })
        .eq('id', id);

      if (updateError) throw updateError;

      setEditingId(null);
      setFeedback({
        type: 'success',
        message: 'Perubahan soal berhasil disimpan.',
      });
      await fetchQuestions();
    } catch (err) {
      setFeedback({
        type: 'error',
        message:
          err instanceof Error ? err.message : 'Gagal memperbarui soal.',
      });
    } finally {
      setSavingEdit(false);
    }
  };

  const handleMoveOrder = async (index: number, direction: 'up' | 'down') => {
    const targetIndex = direction === 'up' ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= questions.length) return;

    const currentItem = questions[index];
    setBusyRowId(currentItem.id);
    setFeedback(null);

    try {
      const reordered = [...questions];
      [reordered[index], reordered[targetIndex]] = [
        reordered[targetIndex],
        reordered[index],
      ];

      // Normalisasi order_index (1..N) untuk item yang berubah agar urutan selalu konsisten
      const updates = reordered
        .map((item, idx) => ({ item, newOrder: idx + 1 }))
        .filter(({ item, newOrder }) => item.order_index !== newOrder);

      const supabase = getSupabaseClient();
      await Promise.all(
        updates.map(async ({ item, newOrder }) => {
          const { error: updateErr } = await supabase
            .from('questions')
            .update({ order_index: newOrder })
            .eq('id', item.id);
          if (updateErr) throw updateErr;
        })
      );

      setQuestions(
        reordered.map((item, idx) => ({ ...item, order_index: idx + 1 }))
      );
    } catch (err) {
      setFeedback({
        type: 'error',
        message:
          err instanceof Error ? err.message : 'Gagal mengubah urutan soal.',
      });
    } finally {
      setBusyRowId(null);
    }
  };

  const handleDelete = async (q: Question) => {
    setBusyRowId(q.id);
    setFeedback(null);

    try {
      const supabase = getSupabaseClient();
      const { error: deleteRowError } = await supabase
        .from('questions')
        .delete()
        .eq('id', q.id);

      if (deleteRowError) throw deleteRowError;

      const storagePath = extractStoragePathFromPublicUrl(q.image_url);
      if (storagePath) {
        const { error: storageError } = await supabase.storage
          .from(QUIZ_IMAGES_BUCKET)
          .remove([storagePath]);

        if (storageError) {
          console.warn('Peringatan hapus file storage:', storageError.message);
        }
      }

      setConfirmDeleteId(null);
      setFeedback({
        type: 'success',
        message: `Soal "${q.answer}" dan gambarnya berhasil dihapus.`,
      });
      await fetchQuestions();
    } catch (err) {
      setFeedback({
        type: 'error',
        message:
          err instanceof Error ? err.message : 'Gagal menghapus soal.',
      });
    } finally {
      setBusyRowId(null);
    }
  };

  if (!configured) {
    return <SupabaseConfigAlert />;
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      {/* Header */}
      <header className="border-b border-slate-800 bg-slate-900/80 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-4 md:px-6">
          <div>
            <h1 className="text-xl font-extrabold tracking-tight text-white md:text-2xl">
              Kelola Soal Tebak Gambar
            </h1>
            <p className="text-xs text-slate-400 md:text-sm">
              Unggah gambar soal (otomatis dikompresi ke WebP maks. 1200px), atur
              jumlah serpihan, dan kelola urutan permainan.
            </p>
          </div>

          <Link
            href="/"
            className="inline-flex shrink-0 items-center gap-2 rounded-xl bg-amber-400 px-4 py-2.5 text-sm font-extrabold text-slate-950 shadow transition hover:bg-amber-300"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Layar Game</span>
          </Link>
        </div>
      </header>

      <main className="mx-auto grid max-w-6xl gap-6 px-4 py-6 md:px-6 lg:grid-cols-12">
        {/* Form Tambah Soal */}
        <section className="lg:col-span-5">
          <div className="sticky top-6 rounded-2xl border border-slate-800 bg-slate-900/80 p-5 shadow-xl">
            <h2 className="mb-4 flex items-center gap-2 text-lg font-bold text-white">
              <PlusCircle className="h-5 w-5 text-amber-400" />
              <span>Tambah Soal Baru</span>
            </h2>

            {feedback && (
              <div
                className={[
                  'mb-4 rounded-xl border px-3.5 py-2.5 text-sm font-medium',
                  feedback.type === 'success'
                    ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-200'
                    : 'border-rose-500/40 bg-rose-500/15 text-rose-200',
                ].join(' ')}
              >
                {feedback.message}
              </div>
            )}

            <form onSubmit={handleUploadSubmit} className="space-y-4">
              {/* Upload Gambar */}
              <div>
                <label className="mb-1.5 block text-sm font-semibold text-slate-200">
                  Gambar Soal
                </label>
                <label className="flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-700 bg-slate-950/70 p-4 text-center transition hover:border-amber-400/70 hover:bg-slate-900">
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleFileChange}
                    className="sr-only"
                  />

                  {isCompressing ? (
                    <div className="flex flex-col items-center gap-2 py-6 text-slate-300">
                      <Loader2 className="h-7 w-7 animate-spin text-amber-400" />
                      <span className="text-xs font-medium">
                        Mengompresi gambar ke WebP...
                      </span>
                    </div>
                  ) : previewUrl && compressedResult ? (
                    <div className="w-full space-y-2.5">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={previewUrl}
                        alt="Preview soal terkompresi"
                        className="mx-auto max-h-48 rounded-lg border border-slate-800 object-contain"
                      />
                      <div className="flex flex-wrap items-center justify-center gap-2 text-xs text-slate-300">
                        <span className="rounded bg-slate-800 px-2 py-0.5 font-medium text-emerald-300">
                          WebP {compressedResult.width}×{compressedResult.height}
                        </span>
                        <span className="rounded bg-slate-800 px-2 py-0.5">
                          {formatFileSize(compressedResult.originalSize)} →{' '}
                          <strong className="text-amber-300">
                            {formatFileSize(compressedResult.compressedSize)}
                          </strong>
                        </span>
                      </div>
                      <p className="text-xs text-slate-400">
                        Klik area ini untuk mengganti gambar
                      </p>
                    </div>
                  ) : (
                    <div className="flex flex-col items-center gap-2 py-5 text-slate-400">
                      <ImagePlus className="h-9 w-9 text-slate-500" />
                      <span className="text-sm font-medium text-slate-200">
                        Pilih atau drop file gambar
                      </span>
                      <span className="text-xs text-slate-500">
                        Otomatis di-resize maks. 1200px &amp; WebP (0.85)
                      </span>
                    </div>
                  )}
                </label>
              </div>

              {/* Input Jawaban */}
              <div>
                <label
                  htmlFor="answer-input"
                  className="mb-1.5 block text-sm font-semibold text-slate-200"
                >
                  Jawaban
                </label>
                <input
                  id="answer-input"
                  type="text"
                  required
                  value={answer}
                  onChange={(e) => setAnswer(e.target.value)}
                  placeholder="Contoh: Kuda Lumping"
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-amber-400 focus:outline-none"
                />
              </div>

              {/* Jumlah Serpihan & Urutan */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="tile-count-select"
                    className="mb-1.5 block text-sm font-semibold text-slate-200"
                  >
                    Jumlah Serpihan
                  </label>
                  <select
                    id="tile-count-select"
                    value={tileCount}
                    onChange={(e) =>
                      setTileCount(normalizeTileCount(Number(e.target.value)))
                    }
                    className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-white focus:border-amber-400 focus:outline-none"
                  >
                    {VALID_TILE_COUNTS.map((count) => {
                      const layout = TILE_GRID_MAP[count];
                      return (
                        <option key={count} value={count}>
                          {count} kotak ({layout.cols}×{layout.rows})
                        </option>
                      );
                    })}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="order-index-input"
                    className="mb-1.5 block text-sm font-semibold text-slate-200"
                  >
                    Urutan Soal
                  </label>
                  <input
                    id="order-index-input"
                    type="number"
                    value={orderIndex}
                    onChange={(e) => setOrderIndex(Number(e.target.value))}
                    className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-white focus:border-amber-400 focus:outline-none"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting || isCompressing || !compressedResult}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-3 text-sm font-bold text-white shadow-lg transition hover:bg-indigo-500 disabled:cursor-not-allowed disabled:bg-slate-800 disabled:text-slate-500"
              >
                {submitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Mengunggah &amp; Menyimpan...</span>
                  </>
                ) : (
                  <>
                    <PlusCircle className="h-4 w-4" />
                    <span>Simpan Soal</span>
                  </>
                )}
              </button>
            </form>
          </div>
        </section>

        {/* Daftar Soal */}
        <section className="lg:col-span-7">
          <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-5 shadow-xl">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-bold text-white">
                Daftar Soal ({questions.length})
              </h2>
            </div>

            {loading ? (
              <div className="flex flex-col items-center gap-2 py-12 text-slate-400">
                <Loader2 className="h-8 w-8 animate-spin text-amber-400" />
                <span className="text-sm">Memuat daftar soal...</span>
              </div>
            ) : error ? (
              <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-4 text-sm text-rose-200">
                {error}
              </div>
            ) : questions.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-800 bg-slate-950/50 py-12 text-center text-sm text-slate-400">
                Belum ada soal tersimpan. Tambahkan soal pertama di panel kiri.
              </div>
            ) : (
              <div className="space-y-3">
                {questions.map((q, index) => {
                  const isEditing = editingId === q.id;
                  const isBusy = busyRowId === q.id;
                  const isConfirmDelete = confirmDeleteId === q.id;
                  const layout = TILE_GRID_MAP[normalizeTileCount(q.tile_count)];

                  return (
                    <div
                      key={q.id}
                      className="flex flex-col gap-3 rounded-xl border border-slate-800 bg-slate-950/70 p-3.5 sm:flex-row sm:items-center"
                    >
                      {/* Thumbnail */}
                      <div className="h-24 w-full shrink-0 overflow-hidden rounded-lg border border-slate-800 bg-slate-900 sm:w-36">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={q.image_url}
                          alt={q.answer}
                          className="h-full w-full object-cover"
                        />
                      </div>

                      {/* Info atau Form Edit */}
                      <div className="min-w-0 flex-1">
                        {isEditing ? (
                          <div className="space-y-2.5">
                            <input
                              type="text"
                              value={editAnswer}
                              onChange={(e) => setEditAnswer(e.target.value)}
                              aria-label="Edit jawaban"
                              className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-sm text-white focus:border-amber-400 focus:outline-none"
                            />
                            <div className="flex flex-wrap items-center gap-2">
                              <select
                                value={editTileCount}
                                onChange={(e) =>
                                  setEditTileCount(
                                    normalizeTileCount(Number(e.target.value))
                                  )
                                }
                                aria-label="Edit jumlah serpihan"
                                className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-white focus:border-amber-400 focus:outline-none"
                              >
                                {VALID_TILE_COUNTS.map((c) => (
                                  <option key={c} value={c}>
                                    {c} serpihan
                                  </option>
                                ))}
                              </select>
                              <input
                                type="number"
                                value={editOrderIndex}
                                onChange={(e) =>
                                  setEditOrderIndex(Number(e.target.value))
                                }
                                aria-label="Edit urutan soal"
                                className="w-20 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-white focus:border-amber-400 focus:outline-none"
                              />
                            </div>
                          </div>
                        ) : (
                          <div>
                            <div className="mb-1.5 flex flex-wrap items-center gap-2">
                              <span className="rounded-md bg-slate-800 px-2 py-0.5 text-xs font-bold tabular-nums text-slate-300">
                                #{index + 1} (Urutan {q.order_index})
                              </span>
                              <span className="rounded-md border border-amber-400/30 bg-amber-400/10 px-2 py-0.5 text-xs font-bold text-amber-300">
                                {q.tile_count} Serpihan ({layout.cols}×{layout.rows})
                              </span>
                            </div>
                            <p className="truncate text-base font-bold text-white">
                              {q.answer}
                            </p>
                          </div>
                        )}
                      </div>

                      {/* Tombol Aksi */}
                      <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                        {isEditing ? (
                          <>
                            <button
                              type="button"
                              disabled={savingEdit}
                              onClick={() => void handleSaveEdit(q.id)}
                              className="inline-flex items-center gap-1 rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-bold text-slate-950 transition hover:bg-emerald-400 disabled:opacity-50"
                            >
                              {savingEdit ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <Check className="h-3.5 w-3.5" />
                              )}
                              <span>Simpan</span>
                            </button>
                            <button
                              type="button"
                              disabled={savingEdit}
                              onClick={cancelEdit}
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-200 transition hover:bg-slate-700"
                            >
                              <X className="h-3.5 w-3.5" />
                              <span>Batal</span>
                            </button>
                          </>
                        ) : isConfirmDelete ? (
                          <>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleDelete(q)}
                              className="inline-flex items-center gap-1 rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-bold text-white transition hover:bg-rose-500 disabled:opacity-50"
                            >
                              {isBusy ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <Trash2 className="h-3.5 w-3.5" />
                              )}
                              <span>Ya, Hapus</span>
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => setConfirmDeleteId(null)}
                              className="rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1.5 text-xs font-semibold text-slate-200 transition hover:bg-slate-700"
                            >
                              Batal
                            </button>
                          </>
                        ) : (
                          <>
                            <button
                              type="button"
                              disabled={index === 0 || isBusy}
                              onClick={() => void handleMoveOrder(index, 'up')}
                              title="Naikkan urutan"
                              className="rounded-lg border border-slate-800 bg-slate-900 p-2 text-slate-300 transition hover:bg-slate-800 hover:text-white disabled:cursor-not-allowed disabled:opacity-35"
                            >
                              <ArrowUp className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              disabled={
                                index === questions.length - 1 || isBusy
                              }
                              onClick={() => void handleMoveOrder(index, 'down')}
                              title="Turunkan urutan"
                              className="rounded-lg border border-slate-800 bg-slate-900 p-2 text-slate-300 transition hover:bg-slate-800 hover:text-white disabled:cursor-not-allowed disabled:opacity-35"
                            >
                              <ArrowDown className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => startEdit(q)}
                              title="Edit jawaban & jumlah serpihan"
                              className="rounded-lg border border-slate-800 bg-slate-900 p-2 text-sky-400 transition hover:bg-slate-800 hover:text-sky-300"
                            >
                              <Pencil className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => setConfirmDeleteId(q.id)}
                              title="Hapus soal dan gambar"
                              className="rounded-lg border border-slate-800 bg-slate-900 p-2 text-rose-400 transition hover:bg-slate-800 hover:text-rose-300"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </section>
      </main>
    </div>
  );
}
