import { createClient, type SupabaseClient } from '@supabase/supabase-js';

export const QUIZ_IMAGES_BUCKET = 'quiz-images';

export const VALID_TILE_COUNTS = [9, 12, 16, 20, 25] as const;
export type TileCount = (typeof VALID_TILE_COUNTS)[number];

export interface Question {
  id: string;
  image_url: string;
  answer: string;
  tile_count: TileCount;
  order_index: number;
  created_at: string;
}

export interface TileGridLayout {
  cols: number;
  rows: number;
  defaultOpenPerClue: number;
}

export const TILE_GRID_MAP: Record<TileCount, TileGridLayout> = {
  9: { cols: 3, rows: 3, defaultOpenPerClue: 1 },
  12: { cols: 4, rows: 3, defaultOpenPerClue: 2 },
  16: { cols: 4, rows: 4, defaultOpenPerClue: 2 },
  20: { cols: 5, rows: 4, defaultOpenPerClue: 3 },
  25: { cols: 5, rows: 5, defaultOpenPerClue: 3 },
};

export function normalizeTileCount(value: number | null | undefined): TileCount {
  if (value && VALID_TILE_COUNTS.includes(value as TileCount)) {
    return value as TileCount;
  }
  return 12;
}

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() ?? '';
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() ?? '';

export function isSupabaseConfigured(): boolean {
  return Boolean(
    supabaseUrl &&
      supabaseAnonKey &&
      supabaseUrl.startsWith('http') &&
      !supabaseUrl.includes('your-project-id')
  );
}

let cachedClient: SupabaseClient | null = null;

export function getSupabaseClient(): SupabaseClient {
  if (!isSupabaseConfigured()) {
    throw new Error(
      'Konfigurasi Supabase belum lengkap. Pastikan NEXT_PUBLIC_SUPABASE_URL dan NEXT_PUBLIC_SUPABASE_ANON_KEY sudah diisi di .env.local.'
    );
  }

  if (!cachedClient) {
    cachedClient = createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    });
  }

  return cachedClient;
}

/**
 * Mengambil path objek di dalam bucket `quiz-images` dari public URL Supabase.
 */
export function extractStoragePathFromPublicUrl(imageUrl: string): string | null {
  try {
    const parsed = new URL(imageUrl);
    const marker = `/storage/v1/object/public/${QUIZ_IMAGES_BUCKET}/`;
    const markerIndex = parsed.pathname.indexOf(marker);
    if (markerIndex === -1) return null;

    const rawPath = parsed.pathname.slice(markerIndex + marker.length);
    return rawPath ? decodeURIComponent(rawPath) : null;
  } catch {
    return null;
  }
}
