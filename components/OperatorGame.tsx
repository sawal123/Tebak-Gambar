'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ChevronLeft,
  ChevronRight,
  Eye,
  Hand,
  ImageOff,
  Loader2,
  Maximize2,
  Minimize2,
  RefreshCw,
  RotateCcw,
  Settings,
  Sparkles,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  getSupabaseClient,
  isSupabaseConfigured,
  normalizeTileCount,
  TILE_GRID_MAP,
  VALID_TILE_COUNTS,
  type Question,
  type TileCount,
} from '@/lib/supabase';
import { playRevealSound, playTileOpenSound } from '@/lib/sound';
import SupabaseConfigAlert from '@/components/SupabaseConfigAlert';
import TileGrid from '@/components/TileGrid';

const MAX_CLUES = 3;

/**
 * Memilih 1 blok acak di area tengah (non-tepi) sebagai pembuka awal soal.
 */
function pickInitialCenterTile(tileCount: TileCount): number {
  const { cols, rows } = TILE_GRID_MAP[tileCount];
  const centerCandidates: number[] = [];

  for (let r = 1; r <= rows; r += 1) {
    for (let c = 1; c <= cols; c += 1) {
      const isInnerRow = r > 1 && r < rows;
      const isInnerCol = c > 1 && c < cols;
      if (isInnerRow && isInnerCol) {
        centerCandidates.push((r - 1) * cols + c);
      }
    }
  }

  if (centerCandidates.length === 0) {
    return Math.ceil(tileCount / 2);
  }

  const randomIndex = Math.floor(Math.random() * centerCandidates.length);
  return centerCandidates[randomIndex];
}

export default function OperatorGame() {
  const configured = isSupabaseConfigured();

  const [questions, setQuestions] = useState<Question[]>([]);
  const [loading, setLoading] = useState<boolean>(configured);
  const [error, setError] = useState<string | null>(null);

  const [currentIndex, setCurrentIndex] = useState<number>(0);
  const [activeTileCount, setActiveTileCount] = useState<TileCount>(12);
  const [openPerClue, setOpenPerClue] = useState<number>(2);
  const [openedTiles, setOpenedTiles] = useState<number[]>([]);
  const [cluesUsed, setCluesUsed] = useState<number>(0);
  const [isRevealed, setIsRevealed] = useState<boolean>(false);

  const [freeManualMode, setFreeManualMode] = useState<boolean>(false);
  const [isMuted, setIsMuted] = useState<boolean>(false);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [loadedImageUrl, setLoadedImageUrl] = useState<string | null>(null);
  const [statusHint, setStatusHint] = useState<string | null>(null);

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
      if (list.length > 0) {
        const firstTileCount = normalizeTileCount(list[0].tile_count);
        setCurrentIndex(0);
        setActiveTileCount(firstTileCount);
        setOpenPerClue(TILE_GRID_MAP[firstTileCount].defaultOpenPerClue);
        setOpenedTiles([pickInitialCenterTile(firstTileCount)]);
        setCluesUsed(0);
        setIsRevealed(false);
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Gagal memuat daftar soal dari Supabase.'
      );
    } finally {
      setLoading(false);
    }
  }, [configured]);

  useEffect(() => {
    void fetchQuestions();
  }, [fetchQuestions]);

  // Sinkronkan state fullscreen jika pengguna menekan Esc pada browser
  useEffect(() => {
    const onFullscreenChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFullscreenChange);
    return () => document.removeEventListener('fullscreenchange', onFullscreenChange);
  }, []);

  // Auto-hilangkan pesan hint setelah beberapa detik
  useEffect(() => {
    if (!statusHint) return;
    const timer = window.setTimeout(() => setStatusHint(null), 3200);
    return () => window.clearTimeout(timer);
  }, [statusHint]);

  const currentQuestion = questions[currentIndex] ?? null;

  const remainingClosedTiles = useMemo(() => {
    const openedSet = new Set(openedTiles);
    const closed: number[] = [];
    for (let i = 1; i <= activeTileCount; i += 1) {
      if (!openedSet.has(i)) closed.push(i);
    }
    return closed;
  }, [activeTileCount, openedTiles]);

  const handleRandomClue = useCallback(() => {
    if (!currentQuestion || isRevealed) return;
    if (cluesUsed >= MAX_CLUES) {
      setStatusHint('Jatah 3 Clue sudah habis. Tekan Enter untuk Reveal atau aktifkan Buka Bebas.');
      return;
    }
    if (remainingClosedTiles.length === 0) return;

    const pool = [...remainingClosedTiles];
    for (let i = pool.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }

    const pickCount = Math.min(openPerClue, pool.length);
    const picked = pool.slice(0, pickCount);

    setOpenedTiles((prev) => [...prev, ...picked]);
    setCluesUsed((prev) => Math.min(MAX_CLUES, prev + 1));
    setStatusHint(null);
    playTileOpenSound(isMuted);
  }, [currentQuestion, isRevealed, cluesUsed, remainingClosedTiles, openPerClue, isMuted]);

  const handleManualTileClick = useCallback(
    (tileNumber: number) => {
      if (!currentQuestion || isRevealed) return;
      if (openedTiles.includes(tileNumber)) return;

      if (!freeManualMode) {
        if (cluesUsed >= MAX_CLUES) {
          setStatusHint(
            'Jatah 3 Clue habis. Aktifkan "Buka Bebas" di toolbar jika ingin membuka kotak manual.'
          );
          return;
        }
        setCluesUsed((prev) => Math.min(MAX_CLUES, prev + 1));
      }

      setOpenedTiles((prev) => [...prev, tileNumber]);
      setStatusHint(null);
      playTileOpenSound(isMuted);
    },
    [currentQuestion, isRevealed, openedTiles, freeManualMode, cluesUsed, isMuted]
  );

  const handleReveal = useCallback(() => {
    if (!currentQuestion || isRevealed) return;
    const allTiles = Array.from({ length: activeTileCount }, (_, idx) => idx + 1);
    setOpenedTiles(allTiles);
    setIsRevealed(true);
    setStatusHint(null);
    playRevealSound(isMuted);
  }, [currentQuestion, isRevealed, activeTileCount, isMuted]);

  const handleReset = useCallback(() => {
    if (!currentQuestion) return;
    setOpenedTiles([pickInitialCenterTile(activeTileCount)]);
    setCluesUsed(0);
    setIsRevealed(false);
    setStatusHint(null);
  }, [currentQuestion, activeTileCount]);

  const goToQuestion = useCallback(
    (targetIndex: number) => {
      if (questions.length === 0) return;
      const clamped = Math.max(0, Math.min(questions.length - 1, targetIndex));
      if (clamped === currentIndex) return;

      const nextQ = questions[clamped];
      const nextTileCount = normalizeTileCount(nextQ.tile_count);

      setCurrentIndex(clamped);
      setActiveTileCount(nextTileCount);
      setOpenPerClue(TILE_GRID_MAP[nextTileCount].defaultOpenPerClue);
      setOpenedTiles([pickInitialCenterTile(nextTileCount)]);
      setCluesUsed(0);
      setIsRevealed(false);
      setStatusHint(null);
    },
    [questions, currentIndex]
  );

  const handleTileCountChange = useCallback((nextCount: TileCount) => {
    setActiveTileCount(nextCount);
    setOpenPerClue(TILE_GRID_MAP[nextCount].defaultOpenPerClue);
    setOpenedTiles([pickInitialCenterTile(nextCount)]);
    setCluesUsed(0);
    setIsRevealed(false);
    setStatusHint(`Grid diubah ke ${nextCount} kotak (${TILE_GRID_MAP[nextCount].cols}×${TILE_GRID_MAP[nextCount].rows}).`);
  }, []);

  const toggleFullscreen = useCallback(() => {
    if (!isFullscreen) {
      setIsFullscreen(true);
      if (
        typeof document !== 'undefined' &&
        !document.fullscreenElement &&
        document.documentElement.requestFullscreen
      ) {
        void document.documentElement.requestFullscreen().catch(() => {
          // Tetap gunakan mode layar bersih meski browser memblokir Fullscreen API
        });
      }
    } else {
      setIsFullscreen(false);
      if (
        typeof document !== 'undefined' &&
        document.fullscreenElement &&
        document.exitFullscreen
      ) {
        void document.exitFullscreen().catch(() => {});
      }
    }
  }, [isFullscreen]);

  // Shortcut keyboard operator
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;

      const target = e.target as HTMLElement | null;
      if (target) {
        const tag = target.tagName;
        if (
          tag === 'INPUT' ||
          tag === 'TEXTAREA' ||
          tag === 'SELECT' ||
          target.isContentEditable
        ) {
          return;
        }
        if (tag === 'A' && e.key === 'Enter') {
          return;
        }
      }

      if (e.code === 'Space') {
        e.preventDefault();
        handleRandomClue();
      } else if (e.key === 'Enter') {
        e.preventDefault();
        handleReveal();
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        goToQuestion(currentIndex + 1);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        goToQuestion(currentIndex - 1);
      } else if (e.key === 'r' || e.key === 'R') {
        e.preventDefault();
        handleReset();
      } else if (e.key === 'f' || e.key === 'F') {
        e.preventDefault();
        toggleFullscreen();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    handleRandomClue,
    handleReveal,
    goToQuestion,
    currentIndex,
    handleReset,
    toggleFullscreen,
  ]);

  if (!configured) {
    return <SupabaseConfigAlert />;
  }

  const isImageReady =
    currentQuestion !== null && loadedImageUrl === currentQuestion.image_url;
  const gridMeta = TILE_GRID_MAP[activeTileCount];
  const canManualClick =
    !isRevealed && (freeManualMode || cluesUsed < MAX_CLUES);

  return (
    <div className="flex min-h-screen flex-col bg-slate-950 text-slate-100 lg:h-screen lg:overflow-hidden">
      {/* Toolbar Operator (disembunyikan saat mode Fullscreen) */}
      {!isFullscreen && (
        <header className="shrink-0 border-b border-slate-800/90 bg-slate-900/80 px-3 py-2.5 backdrop-blur md:px-5">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2.5">
            {/* Kiri: Navigasi Soal */}
            <div className="flex items-center gap-2">
              <div className="flex items-center gap-2 rounded-xl border border-slate-800 bg-slate-950/70 px-3 py-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-amber-400" />
                <span className="text-sm font-bold tracking-wide text-white">
                  Tebak Gambar
                </span>
              </div>

              {questions.length > 0 && (
                <div className="flex items-center gap-1 rounded-xl border border-slate-800 bg-slate-950/70 p-1">
                  <button
                    type="button"
                    onClick={() => goToQuestion(currentIndex - 1)}
                    disabled={currentIndex === 0}
                    title="Soal Sebelumnya (Panah Kiri)"
                    className="rounded-lg p-1.5 text-slate-300 transition hover:bg-slate-800 hover:text-white disabled:cursor-not-allowed disabled:opacity-35"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                  <span className="min-w-[84px] text-center text-sm font-bold tabular-nums text-slate-100">
                    Soal {currentIndex + 1} / {questions.length}
                  </span>
                  <button
                    type="button"
                    onClick={() => goToQuestion(currentIndex + 1)}
                    disabled={currentIndex >= questions.length - 1}
                    title="Soal Berikutnya (Panah Kanan)"
                    className="rounded-lg p-1.5 text-slate-300 transition hover:bg-slate-800 hover:text-white disabled:cursor-not-allowed disabled:opacity-35"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>
              )}
            </div>

            {/* Tengah: Pemilih Serpihan & Pengaturan Clue */}
            <div className="flex flex-wrap items-center gap-2">
              {/* Quick Tile Switcher */}
              <div className="flex items-center gap-1 rounded-xl border border-slate-800 bg-slate-950/70 p-1">
                <span className="px-2 text-xs font-medium text-slate-400">
                  Kotak:
                </span>
                {VALID_TILE_COUNTS.map((count) => {
                  const active = activeTileCount === count;
                  return (
                    <button
                      key={count}
                      type="button"
                      onClick={() => handleTileCountChange(count)}
                      className={[
                        'rounded-lg px-2.5 py-1 text-xs font-bold tabular-nums transition',
                        active
                          ? 'bg-amber-400 text-slate-950 shadow'
                          : 'text-slate-300 hover:bg-slate-800 hover:text-white',
                      ].join(' ')}
                    >
                      {count}
                    </button>
                  );
                })}
              </div>

              {/* Kotak per Clue */}
              <label className="flex items-center gap-1.5 rounded-xl border border-slate-800 bg-slate-950/70 px-2.5 py-1.5 text-xs text-slate-300">
                <span>Buka/Clue:</span>
                <select
                  value={openPerClue}
                  onChange={(e) => setOpenPerClue(Number(e.target.value))}
                  aria-label="Jumlah kotak dibuka per clue"
                  className="rounded bg-slate-800 px-1.5 py-0.5 text-xs font-bold text-amber-300 focus:outline-none"
                >
                  {[1, 2, 3, 4, 5].map((n) => (
                    <option key={n} value={n}>
                      {n}
                    </option>
                  ))}
                </select>
              </label>

              {/* Toggle Buka Manual Bebas */}
              <button
                type="button"
                onClick={() => setFreeManualMode((prev) => !prev)}
                title="Izinkan operator klik kotak manual tanpa batas 3 clue"
                className={[
                  'flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition',
                  freeManualMode
                    ? 'border-emerald-500/60 bg-emerald-500/15 text-emerald-300'
                    : 'border-slate-800 bg-slate-950/70 text-slate-300 hover:bg-slate-800',
                ].join(' ')}
              >
                <Hand className="h-3.5 w-3.5" />
                <span>Buka Bebas: {freeManualMode ? 'ON' : 'OFF'}</span>
              </button>
            </div>

            {/* Kanan: Audio, Fullscreen, Kelola Soal */}
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setIsMuted((prev) => !prev)}
                title={isMuted ? 'Aktifkan Suara' : 'Matikan Suara'}
                className="flex items-center gap-1.5 rounded-xl border border-slate-800 bg-slate-950/70 px-3 py-1.5 text-xs font-semibold text-slate-200 transition hover:bg-slate-800"
              >
                {isMuted ? (
                  <VolumeX className="h-4 w-4 text-rose-400" />
                ) : (
                  <Volume2 className="h-4 w-4 text-emerald-400" />
                )}
                <span className="hidden sm:inline">
                  {isMuted ? 'Mute' : 'Suara'}
                </span>
              </button>

              <button
                type="button"
                onClick={toggleFullscreen}
                title="Mode Proyektor / Fullscreen (F)"
                className="flex items-center gap-1.5 rounded-xl border border-slate-800 bg-slate-950/70 px-3 py-1.5 text-xs font-semibold text-slate-200 transition hover:bg-slate-800"
              >
                <Maximize2 className="h-4 w-4 text-sky-400" />
                <span className="hidden sm:inline">Fullscreen</span>
              </button>

              <Link
                href="/manage"
                className="flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-1.5 text-xs font-bold text-white shadow transition hover:bg-indigo-500"
              >
                <Settings className="h-4 w-4" />
                <span>Kelola Soal</span>
              </Link>
            </div>
          </div>
        </header>
      )}

      {/* HUD Minimal saat Fullscreen */}
      {isFullscreen && questions.length > 0 && (
        <div className="pointer-events-none fixed inset-x-0 top-3 z-40 flex items-center justify-between px-5">
          <div className="pointer-events-auto flex items-center gap-3 rounded-full border border-slate-700/70 bg-slate-900/80 px-4 py-1.5 text-sm font-bold text-slate-100 shadow-lg backdrop-blur">
            <span>
              Soal {currentIndex + 1} / {questions.length}
            </span>
            <span className="text-slate-600">•</span>
            <span className="text-amber-300">
              Clue: {cluesUsed}/{MAX_CLUES}
            </span>
          </div>

          <button
            type="button"
            onClick={toggleFullscreen}
            title="Keluar dari Fullscreen (F)"
            className="pointer-events-auto flex items-center gap-1.5 rounded-full border border-slate-700/70 bg-slate-900/80 px-3.5 py-1.5 text-xs font-semibold text-slate-200 shadow-lg backdrop-blur transition hover:bg-slate-800"
          >
            <Minimize2 className="h-4 w-4 text-sky-400" />
            <span>Keluar Fullscreen (F)</span>
          </button>
        </div>
      )}

      {/* Area Utama: Panggung Gambar + Grid Serpihan */}
      <main className="relative flex min-h-0 flex-1 flex-col items-center justify-center p-3 md:p-5">
        {loading ? (
          <div className="flex flex-col items-center gap-3 text-slate-400">
            <Loader2 className="h-10 w-10 animate-spin text-amber-400" />
            <p className="text-sm font-medium">Memuat soal kuis...</p>
          </div>
        ) : error ? (
          <div className="max-w-lg rounded-2xl border border-rose-500/40 bg-slate-900 p-6 text-center shadow-xl">
            <p className="mb-3 text-base font-semibold text-rose-300">
              Gagal Memuat Soal
            </p>
            <p className="mb-5 text-sm text-slate-300">{error}</p>
            <button
              type="button"
              onClick={() => void fetchQuestions()}
              className="inline-flex items-center gap-2 rounded-xl bg-amber-400 px-4 py-2 text-sm font-bold text-slate-950 transition hover:bg-amber-300"
            >
              <RefreshCw className="h-4 w-4" />
              Coba Lagi
            </button>
          </div>
        ) : !currentQuestion ? (
          <div className="max-w-md rounded-2xl border border-slate-800 bg-slate-900/80 p-8 text-center shadow-2xl">
            <ImageOff className="mx-auto mb-3 h-12 w-12 text-slate-500" />
            <h2 className="mb-2 text-xl font-bold text-white">
              Belum Ada Soal
            </h2>
            <p className="mb-6 text-sm text-slate-400">
              Tambahkan soal gambar dan jawaban terlebih dahulu melalui halaman
              kelola soal.
            </p>
            <Link
              href="/manage"
              className="inline-flex items-center gap-2 rounded-xl bg-amber-400 px-5 py-2.5 text-sm font-bold text-slate-950 transition hover:bg-amber-300"
            >
              <Settings className="h-4 w-4" />
              Buka Kelola Soal
            </Link>
          </div>
        ) : (
          <div className="flex h-full w-full max-w-6xl flex-col items-center justify-center gap-3">
            {/* Wadah Gambar + Grid Serpihan */}
            <div className="relative flex min-h-0 w-full flex-1 items-center justify-center">
              <div className="relative inline-flex max-h-full max-w-full items-center justify-center overflow-hidden rounded-2xl border-2 border-slate-800 bg-slate-900 shadow-[0_20px_60px_rgba(0,0,0,0.7)]">
                {/* Placeholder saat gambar soal baru sedang dimuat agar tidak membocorkan gambar */}
                {!isImageReady && (
                  <div className="flex aspect-video w-[72vw] max-w-[900px] items-center justify-center bg-slate-900">
                    <Loader2 className="h-8 w-8 animate-spin text-slate-600" />
                  </div>
                )}

                {/* Gambar Soal */}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  key={currentQuestion.id}
                  src={currentQuestion.image_url}
                  alt={`Soal nomor ${currentIndex + 1}`}
                  onLoad={() => setLoadedImageUrl(currentQuestion.image_url)}
                  draggable={false}
                  className={[
                    'block w-auto object-contain select-none transition-opacity duration-200',
                    isFullscreen
                      ? isRevealed
                        ? 'max-h-[calc(100vh-10.5rem)]'
                        : 'max-h-[calc(100vh-4.5rem)]'
                      : isRevealed
                        ? 'max-h-[calc(100vh-17rem)]'
                        : 'max-h-[calc(100vh-14.5rem)]',
                    isImageReady ? 'opacity-100' : 'absolute inset-0 h-full w-full opacity-0',
                  ].join(' ')}
                />

                {/* Grid Overlay Serpihan Bernomor */}
                <TileGrid
                  tileCount={activeTileCount}
                  openedTiles={openedTiles}
                  isRevealed={isRevealed}
                  canManualClick={canManualClick}
                  onTileClick={handleManualTileClick}
                />
              </div>
            </div>

            {/* Pesan Hint Singkat */}
            {statusHint && !isRevealed && (
              <div className="shrink-0 rounded-full border border-amber-400/40 bg-amber-500/15 px-4 py-1 text-xs font-medium text-amber-200">
                {statusHint}
              </div>
            )}

            {/* Banner Jawaban Besar Saat Reveal */}
            {isRevealed && (
              <div className="animate-answer-reveal w-full max-w-4xl shrink-0 rounded-2xl border-2 border-emerald-400/60 bg-gradient-to-r from-emerald-950/90 via-slate-900/95 to-emerald-950/90 px-6 py-3.5 text-center shadow-[0_0_40px_rgba(16,185,129,0.25)] md:py-4">
                <p className="mb-0.5 text-xs font-bold tracking-widest text-emerald-400 uppercase">
                  Jawaban
                </p>
                <p className="text-2xl font-black tracking-wide text-white drop-shadow sm:text-3xl md:text-5xl">
                  {currentQuestion.answer}
                </p>
              </div>
            )}
          </div>
        )}
      </main>

      {/* Bar Kontrol Bawah (disembunyikan saat Fullscreen agar tampilan proyektor bersih) */}
      {!isFullscreen && currentQuestion && (
        <footer className="shrink-0 border-t border-slate-800/90 bg-slate-900/85 px-4 py-3 backdrop-blur">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3">
            {/* Indikator Clue */}
            <div className="flex items-center gap-3">
              <div className="flex items-center gap-2 rounded-xl border border-slate-800 bg-slate-950/80 px-3.5 py-2">
                <span className="text-sm font-bold text-slate-200">
                  Clue: {cluesUsed}/{MAX_CLUES}
                </span>
                <div className="flex items-center gap-1.5">
                  {[1, 2, 3].map((step) => {
                    const used = cluesUsed >= step;
                    return (
                      <span
                        key={step}
                        className={[
                          'h-3 w-3 rounded-full transition-colors',
                          used
                            ? 'bg-amber-400 shadow-[0_0_8px_rgba(251,191,36,0.7)]'
                            : 'bg-slate-700',
                        ].join(' ')}
                      />
                    );
                  })}
                </div>
              </div>

              <span className="hidden text-xs text-slate-400 xl:inline">
                Grid {gridMeta.cols}×{gridMeta.rows} • Terbuka:{' '}
                <strong className="text-slate-200">
                  {isRevealed ? activeTileCount : openedTiles.length}
                </strong>
                /{activeTileCount}
              </span>
            </div>

            {/* Tombol Aksi Utama Operator */}
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={handleRandomClue}
                disabled={
                  isRevealed ||
                  cluesUsed >= MAX_CLUES ||
                  remainingClosedTiles.length === 0
                }
                className="inline-flex items-center gap-2 rounded-xl bg-amber-400 px-4 py-2.5 text-sm font-extrabold text-slate-950 shadow-lg transition hover:bg-amber-300 active:scale-95 disabled:cursor-not-allowed disabled:bg-slate-800 disabled:text-slate-500"
              >
                <Sparkles className="h-4 w-4" />
                <span>Clue Acak (+{openPerClue})</span>
                <kbd className="hidden rounded bg-slate-950/20 px-1.5 py-0.5 text-[11px] font-bold sm:inline">
                  Space
                </kbd>
              </button>

              <button
                type="button"
                onClick={handleReveal}
                disabled={isRevealed}
                className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-4 py-2.5 text-sm font-extrabold text-slate-950 shadow-lg transition hover:bg-emerald-400 active:scale-95 disabled:cursor-not-allowed disabled:bg-slate-800 disabled:text-slate-500"
              >
                <Eye className="h-4 w-4" />
                <span>Reveal Jawaban</span>
                <kbd className="hidden rounded bg-slate-950/20 px-1.5 py-0.5 text-[11px] font-bold sm:inline">
                  Enter
                </kbd>
              </button>

              <button
                type="button"
                onClick={handleReset}
                className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-800 px-4 py-2.5 text-sm font-bold text-slate-100 transition hover:bg-slate-700 active:scale-95"
              >
                <RotateCcw className="h-4 w-4" />
                <span>Reset Soal</span>
                <kbd className="hidden rounded bg-slate-950/50 px-1.5 py-0.5 text-[11px] font-bold text-slate-300 sm:inline">
                  R
                </kbd>
              </button>
            </div>

            {/* Panduan Shortcut Ringkas */}
            <div className="hidden items-center gap-2 text-xs text-slate-400 lg:flex">
              <span>
                <kbd className="rounded bg-slate-800 px-1.5 py-0.5 text-slate-200">
                  ←
                </kbd>{' '}
                <kbd className="rounded bg-slate-800 px-1.5 py-0.5 text-slate-200">
                  →
                </kbd>{' '}
                Pindah Soal
              </span>
              <span>•</span>
              <span>
                <kbd className="rounded bg-slate-800 px-1.5 py-0.5 text-slate-200">
                  F
                </kbd>{' '}
                Fullscreen
              </span>
            </div>
          </div>
        </footer>
      )}
    </div>
  );
}
