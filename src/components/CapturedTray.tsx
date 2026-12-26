import { memo, useMemo } from 'react';
import { PIECE_DISPLAY_VALUE, type Piece, type Side } from '../game/types';
import { ChessPiece } from './ChessPiece';

interface CapturedTrayProps {
  capturedPieces: Piece[]; // Pieces captured BY this side
  label: string;
  advantage: number; // Positive if this side leads in material
  side: Side;
  compact?: boolean;
}

const ORDER: Record<Piece['type'], number> = {
  R: 1,
  C: 2,
  H: 3,
  E: 4,
  A: 5,
  P: 6,
  K: 7,
};

export const CapturedTray = memo(function CapturedTray({
  capturedPieces,
  label,
  advantage,
  side,
  compact = false,
}: CapturedTrayProps) {
  const sorted = useMemo(
    () =>
      [...capturedPieces].sort((a, b) => {
        if (ORDER[a.type] !== ORDER[b.type]) return ORDER[a.type] - ORDER[b.type];
        return a.id.localeCompare(b.id);
      }),
    [capturedPieces],
  );

  const totalCapturedVal = useMemo(
    () => capturedPieces.reduce((sum, p) => sum + PIECE_DISPLAY_VALUE[p.type], 0),
    [capturedPieces],
  );

  return (
    <div
      className={`rounded-lg ${compact ? 'px-2.5 py-1.5' : 'px-3 py-2.5'}`}
      style={{
        background: 'rgba(24, 13, 7, 0.56)',
        border: '1px solid rgba(196, 152, 88, 0.22)',
        boxShadow: 'inset 0 2px 6px rgba(0,0,0,0.45)',
      }}
    >
      <div className="flex items-center justify-between gap-2 mb-1.5">
        <span className="text-[11px] font-medium text-[#d9c19c]/85 whitespace-nowrap">
          {label}
        </span>
        <span className="text-[11px] tabular-nums text-[#e8c682] whitespace-nowrap">
          {advantage > 0 ? `+${advantage}` : totalCapturedVal > 0 ? `${capturedPieces.length} quân` : '0 quân'}
        </span>
      </div>

      <div
        className={`flex flex-wrap items-center gap-1 ${compact ? 'min-h-[26px]' : 'min-h-[30px]'}`}
        aria-label={`${label}: ${sorted.length} quân`}
      >
        {sorted.length === 0 ? (
          <span className="text-[11px] text-[#b4956d]/55 italic">
            {side === 'red' ? 'Chưa ăn quân Đen' : 'Chưa ăn quân Đỏ'}
          </span>
        ) : (
          sorted.map((p) => (
            <div key={p.id} className={compact ? 'w-6 h-6 shrink-0' : 'w-[27px] h-[27px] shrink-0'}>
              <ChessPiece piece={p} size="tray" />
            </div>
          ))
        )}
      </div>
    </div>
  );
});
