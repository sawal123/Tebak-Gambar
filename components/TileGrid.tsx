'use client';

import { TILE_GRID_MAP, type TileCount } from '@/lib/supabase';

interface TileGridProps {
  tileCount: TileCount;
  openedTiles: number[];
  isRevealed: boolean;
  canManualClick: boolean;
  onTileClick: (tileNumber: number) => void;
}

export default function TileGrid({
  tileCount,
  openedTiles,
  isRevealed,
  canManualClick,
  onTileClick,
}: TileGridProps) {
  const { cols, rows } = TILE_GRID_MAP[tileCount];
  const openedSet = new Set(openedTiles);
  const tiles = Array.from({ length: tileCount }, (_, idx) => idx + 1);

  return (
    <div
      className="absolute inset-0 z-10 overflow-hidden rounded-xl"
      style={{
        display: 'grid',
        gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`,
        gridTemplateRows: `repeat(${rows}, minmax(0, 1fr))`,
      }}
    >
      {tiles.map((tileNumber) => {
        const isOpened = isRevealed || openedSet.has(tileNumber);

        return (
          <button
            key={tileNumber}
            type="button"
            disabled={isOpened}
            onClick={() => onTileClick(tileNumber)}
            aria-label={`Kotak serpihan ${tileNumber}`}
            title={
              isOpened
                ? 'Kotak sudah terbuka'
                : canManualClick
                  ? 'Klik untuk membuka kotak'
                  : 'Jatah 3 Clue habis (aktifkan Buka Bebas untuk buka manual)'
            }
            className={[
              'relative border border-slate-700/90 transition-all duration-300 ease-out select-none focus:outline-none',
              isOpened
                ? 'pointer-events-none scale-75 opacity-0'
                : 'scale-100 bg-slate-900 opacity-100',
              !isOpened && canManualClick
                ? 'cursor-pointer hover:z-20 hover:border-amber-400/80 hover:bg-slate-800 active:scale-95'
                : '',
              !isOpened && !canManualClick ? 'cursor-not-allowed' : '',
            ].join(' ')}
          />
        );
      })}
    </div>
  );
}
