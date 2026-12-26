import { memo } from 'react';
import { PIECE_CHARS, type Piece } from '../game/types';

interface ChessPieceProps {
  piece: Piece;
  size?: 'board' | 'tray' | 'badge';
  isSelected?: boolean;
  isInCheck?: boolean;
  isCaptureTarget?: boolean;
  isLastMoveTo?: boolean;
  isLifted?: boolean;
  shadowDepth?: number; // 0 (resting) to 1 (peak jump)
}

export const ChessPiece = memo(function ChessPiece({
  piece,
  size = 'board',
  isSelected = false,
  isInCheck = false,
  isCaptureTarget = false,
  isLastMoveTo = false,
  isLifted = false,
  shadowDepth = 0,
}: ChessPieceProps) {
  const isRed = piece.side === 'red';
  const char = PIECE_CHARS[piece.side][piece.type];

  const inkColor = isRed ? '#b61d17' : '#1b1613';
  const ringColor = isRed ? 'rgba(182, 29, 23, 0.72)' : 'rgba(34, 28, 24, 0.68)';

  // Compute tactile physical drop shadow based on lift/jump height
  const effectiveLift = isSelected ? 0.55 : isLifted ? Math.max(0.25, shadowDepth) : shadowDepth;
  const shadowOffsetY = size === 'tray' ? 2 : 3 + effectiveLift * 14;
  const shadowBlur = size === 'tray' ? 4 : 5 + effectiveLift * 16;
  const shadowAlpha = size === 'tray' ? 0.38 : Math.max(0.26, 0.48 - effectiveLift * 0.14);

  const fontSizeClass =
    size === 'board'
      ? 'text-[clamp(16px,4.3vw,33px)] sm:text-[clamp(22px,3.1vw,34px)]'
      : size === 'badge'
        ? 'text-lg'
        : 'text-[14px]';

  return (
    <div
      className="relative w-full h-full flex items-center justify-center rounded-full pointer-events-none select-none"
      style={{
        boxShadow: `0 ${shadowOffsetY.toFixed(1)}px ${shadowBlur.toFixed(1)}px rgba(24, 12, 4, ${shadowAlpha.toFixed(2)}), 0 ${(1.5 + effectiveLift * 1.5).toFixed(1)}px 0 rgba(78, 48, 24, 0.92)`,
      }}
    >
      {/* Rotating subtle golden halo when selected */}
      {isSelected && size === 'board' && (
        <svg
          className="absolute -inset-[13%] w-[126%] h-[126%] animate-halo-spin pointer-events-none"
          viewBox="0 0 100 100"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id="haloGrad" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#fde68a" stopOpacity="0.98" />
              <stop offset="50%" stopColor="#d97706" stopOpacity="0.72" />
              <stop offset="100%" stopColor="#fef3c7" stopOpacity="0.95" />
            </linearGradient>
          </defs>
          <circle
            cx="50"
            cy="50"
            r="46"
            fill="none"
            stroke="url(#haloGrad)"
            strokeWidth="2.8"
            strokeDasharray="16 8 6 8"
            strokeLinecap="round"
          />
        </svg>
      )}

      {/* Pulsing crimson threat ring when this piece is capturable */}
      {isCaptureTarget && size === 'board' && (
        <div
          className="absolute -inset-[11%] rounded-full border-[3px] border-red-600/95 animate-pulse-ring pointer-events-none"
          style={{
            boxShadow: '0 0 12px rgba(220, 38, 38, 0.72), inset 0 0 6px rgba(220, 38, 38, 0.35)',
          }}
        />
      )}

      {/* Outer carved wood bevel */}
      <div
        className="relative w-full h-full rounded-full flex items-center justify-center overflow-hidden"
        style={{
          background: isInCheck
            ? 'radial-gradient(circle at 32% 28%, #fff1e4 0%, #f5d8b8 54%, #cb8f59 86%, #8e4c2e 100%)'
            : isRed
              ? 'radial-gradient(circle at 32% 26%, #fdf2dc 0%, #f2dfb7 54%, #c99d62 86%, #8d6134 100%)'
              : 'radial-gradient(circle at 32% 26%, #faf0da 0%, #e9d5ac 54%, #b9915a 86%, #7d5730 100%)',
          border: isSelected
            ? '2px solid #f5c451'
            : isLastMoveTo
              ? '1.5px solid #e0a43b'
              : '1px solid rgba(92, 56, 26, 0.75)',
        }}
      >
        {/* Subtle horizontal wood grain texture hint inside disc */}
        <div
          className="absolute inset-0 rounded-full opacity-[0.14] pointer-events-none"
          style={{
            backgroundImage:
              'repeating-linear-gradient(12deg, rgba(110,64,26,0.45) 0px, rgba(110,64,26,0.45) 1px, transparent 1px, transparent 5px)',
          }}
        />

        {/* Carved recessed inner surface */}
        <div
          className="relative w-[84%] h-[84%] rounded-full flex items-center justify-center"
          style={{
            background:
              'radial-gradient(circle at 38% 34%, #fff8ea 0%, #f3e2bf 68%, #dfc391 100%)',
            boxShadow:
              'inset 0 2px 3px rgba(105, 68, 32, 0.34), inset 0 -1px 2px rgba(255, 252, 240, 0.7)',
          }}
        >
          {/* Traditional carved double inner ring */}
          <div
            className="w-[92%] h-[92%] rounded-full flex items-center justify-center"
            style={{
              border: size === 'tray' ? `1px solid ${ringColor}` : `1.6px solid ${ringColor}`,
              boxShadow:
                size === 'board'
                  ? `0 0 0 1px rgba(255,250,235,0.6), inset 0 0 0 1px rgba(255,250,235,0.45)`
                  : undefined,
            }}
          >
            {/* Traditional Chinese calligraphy character */}
            <span
              className={`${fontSizeClass} font-bold leading-none tracking-tight`}
              style={{
                fontFamily: 'var(--font-hanzi)',
                color: inkColor,
                textShadow: isRed
                  ? '0 1px 0 rgba(255,245,230,0.85), 0 -0.5px 0 rgba(90,10,8,0.35)'
                  : '0 1px 0 rgba(255,248,235,0.72), 0 -0.5px 0 rgba(0,0,0,0.4)',
                transform: 'translateY(-1.5%)',
              }}
            >
              {char}
            </span>
          </div>
        </div>

        {/* Glossy curved top-left specular lacquer highlight */}
        <div
          className="absolute inset-0 rounded-full pointer-events-none"
          style={{
            background:
              'radial-gradient(ellipse 68% 44% at 32% 16%, rgba(255,255,255,0.52) 0%, rgba(255,255,255,0.12) 55%, rgba(255,255,255,0) 78%)',
          }}
        />
      </div>
    </div>
  );
});
