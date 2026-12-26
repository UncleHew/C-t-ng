import { memo, useEffect, useMemo, useRef, useState } from 'react';
import {
  BOARD_COLS,
  BOARD_ROWS,
  type ActiveAnimation,
  type BannerAlert,
  type Board as BoardType,
  type ImpactEffect,
  type Move,
  type Position,
  type Side,
} from '../game/types';
import { ChessPiece } from './ChessPiece';

// Internal logical board geometry (exact 9x10 Xiangqi proportions)
const PAD_X = 48;
const PAD_Y = 48;
const CELL = 68;
const SVG_W = PAD_X * 2 + (BOARD_COLS - 1) * CELL; // 640
const SVG_H = PAD_Y * 2 + (BOARD_ROWS - 1) * CELL; // 708

const WOOD_BOARD_SRC = '/src/assets/images/xiangqi_board_wood_1798298893914.jpg';

const CANNON_MARKERS: [number, number][] = [
  [2, 1],
  [2, 7],
  [7, 1],
  [7, 7],
];

const PAWN_MARKERS: [number, number][] = [
  [3, 0],
  [3, 2],
  [3, 4],
  [3, 6],
  [3, 8],
  [6, 0],
  [6, 2],
  [6, 4],
  [6, 6],
  [6, 8],
];

function getCrossX(col: number): number {
  return PAD_X + col * CELL;
}

function getCrossY(row: number): number {
  return PAD_Y + row * CELL;
}

function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - t, 3);
}

/** Smooth landing settle bounce: 1.1 -> 0.96 -> 1.0 */
function landingBounceScale(t: number): number {
  if (t < 0.45) return 1.1 - (t / 0.45) * 0.14;
  return 0.96 + ((t - 0.45) / 0.55) * 0.04;
}

function renderCornerMarker(row: number, col: number, key: string) {
  const cx = getCrossX(col);
  const cy = getCrossY(row);
  const gap = 5.5;
  const len = 13;
  const paths: string[] = [];

  if (col > 0) {
    paths.push(`M ${cx - gap - len} ${cy - gap} H ${cx - gap} V ${cy - gap - len}`);
    paths.push(`M ${cx - gap - len} ${cy + gap} H ${cx - gap} V ${cy + gap + len}`);
  }
  if (col < BOARD_COLS - 1) {
    paths.push(`M ${cx + gap} ${cy - gap - len} V ${cy - gap} H ${cx + gap + len}`);
    paths.push(`M ${cx + gap} ${cy + gap + len} V ${cy + gap} H ${cx + gap + len}`);
  }

  return (
    <path
      key={key}
      d={paths.join(' ')}
      fill="none"
      stroke="#362212"
      strokeWidth="1.65"
      strokeLinecap="square"
    />
  );
}

interface DustParticle {
  angle: number;
  dist: number;
  size: number;
  color: string;
}

const DUST_PARTICLES: DustParticle[] = Array.from({ length: 12 }, (_, i) => {
  const angle = (i / 12) * Math.PI * 2 + (i % 2 === 0 ? 0.12 : -0.09);
  const dist = 34 + (i % 3) * 14;
  const size = i % 3 === 0 ? 6 : 4;
  const color = i % 2 === 0 ? '#f6cf78' : '#d2a15f';
  return { angle, dist, size, color };
});

interface BoardProps {
  board: BoardType;
  flipped: boolean;
  selectedPos: Position | null;
  legalMoves: Move[];
  lastMove: Move | null;
  hintMove: Move | null;
  checkedSide: Side | null;
  activeAnimation: ActiveAnimation | null;
  impactEffects: ImpactEffect[];
  bannerAlert: BannerAlert | null;
  shaking: boolean;
  disabled: boolean;
  onSquareClick: (row: number, col: number) => void;
}

interface AnimFrameState {
  displayRow: number;
  displayCol: number;
  arcLiftPx: number;
  scale: number;
  shadowDepth: number;
}

export const Board = memo(function Board({
  board,
  flipped,
  selectedPos,
  legalMoves,
  lastMove,
  hintMove,
  checkedSide,
  activeAnimation,
  impactEffects,
  bannerAlert,
  shaking,
  disabled,
  onSquareClick,
}: BoardProps) {
  const [boardImgFailed, setBoardImgFailed] = useState(false);
  const [animFrame, setAnimFrame] = useState<AnimFrameState | null>(null);
  const rafRef = useRef<number | null>(null);

  const toDisplay = (row: number, col: number): Position =>
    flipped ? { row: 9 - row, col: 8 - col } : { row, col };

  const toLogical = (dRow: number, dCol: number): Position =>
    flipped ? { row: 9 - dRow, col: 8 - dCol } : { row: dRow, col: dCol };

  // Build quick lookup maps for legal targets
  const legalMoveMap = useMemo(() => {
    const map = new Map<string, Move>();
    for (const m of legalMoves) {
      map.set(`${m.to.row}-${m.to.col}`, m);
    }
    return map;
  }, [legalMoves]);

  // Smooth 60fps requestAnimationFrame driver for sliding & parabolic arcing moves
  useEffect(() => {
    if (!activeAnimation) {
      setAnimFrame(null);
      return;
    }

    const { move, startTime, duration, hitstop } = activeAnimation;
    const fromD = flipped
      ? { row: 9 - move.from.row, col: 8 - move.from.col }
      : move.from;
    const toD = flipped
      ? { row: 9 - move.to.row, col: 8 - move.to.col }
      : move.to;

    const isJump = Boolean(move.isJump);
    const bounceMs = 70;
    const totalMs = duration + hitstop + bounceMs;

    const step = (now: number) => {
      const elapsed = now - startTime;

      if (elapsed < duration) {
        const rawT = Math.max(0, Math.min(1, elapsed / duration));
        const eased = easeOutCubic(rawT);
        const displayRow = fromD.row + (toD.row - fromD.row) * eased;
        const displayCol = fromD.col + (toD.col - fromD.col) * eased;

        if (isJump) {
          // Parabolic jump arc (peaks mid-flight)
          const arc = 4 * rawT * (1 - rawT);
          setAnimFrame({
            displayRow,
            displayCol,
            arcLiftPx: arc * 26,
            scale: 1 + arc * 0.24,
            shadowDepth: 0.2 + arc * 0.8,
          });
        } else {
          const lift = Math.sin(rawT * Math.PI);
          setAnimFrame({
            displayRow,
            displayCol,
            arcLiftPx: lift * 5,
            scale: 1 + lift * 0.08,
            shadowDepth: lift * 0.35,
          });
        }
        rafRef.current = requestAnimationFrame(step);
      } else if (elapsed < duration + hitstop) {
        // Brief tactile hitstop freeze right on capture impact
        setAnimFrame({
          displayRow: toD.row,
          displayCol: toD.col,
          arcLiftPx: 0,
          scale: 1.11,
          shadowDepth: 0.14,
        });
        rafRef.current = requestAnimationFrame(step);
      } else if (elapsed < totalMs) {
        const bt = (elapsed - duration - hitstop) / bounceMs;
        setAnimFrame({
          displayRow: toD.row,
          displayCol: toD.col,
          arcLiftPx: 0,
          scale: landingBounceScale(bt),
          shadowDepth: 0.08 * (1 - bt),
        });
        rafRef.current = requestAnimationFrame(step);
      } else {
        setAnimFrame({
          displayRow: toD.row,
          displayCol: toD.col,
          arcLiftPx: 0,
          scale: 1,
          shadowDepth: 0,
        });
      }
    };

    rafRef.current = requestAnimationFrame(step);
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, [activeAnimation, flipped]);

  // Compute hint arrow geometry in SVG coordinates
  const hintCoords = useMemo(() => {
    if (!hintMove) return null;
    const f = flipped
      ? { row: 9 - hintMove.from.row, col: 8 - hintMove.from.col }
      : hintMove.from;
    const t = flipped
      ? { row: 9 - hintMove.to.row, col: 8 - hintMove.to.col }
      : hintMove.to;
    const x1 = getCrossX(f.col);
    const y1 = getCrossY(f.row);
    const x2 = getCrossX(t.col);
    const y2 = getCrossY(t.row);
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len = Math.hypot(dx, dy) || 1;
    // Slight arc curve perpendicular to direction
    const mx = (x1 + x2) / 2 - (dy / len) * 14;
    const my = (y1 + y2) / 2 + (dx / len) * 14;
    // Shorten tip slightly so arrowhead sits cleanly at ring edge
    const tipX = x2 - (dx / len) * 12;
    const tipY = y2 - (dy / len) * 12;
    return { x1, y1, x2, y2, mx, my, tipX, tipY };
  }, [hintMove, flipped]);

  // Traditional file numbers along margins (symmetric under 180° board flip)
  const topFiles = [1, 2, 3, 4, 5, 6, 7, 8, 9];
  const bottomFiles = [9, 8, 7, 6, 5, 4, 3, 2, 1];

  const piecePctW = ((CELL * 0.91) / SVG_W) * 100;
  const piecePctH = ((CELL * 0.91) / SVG_H) * 100;

  return (
    <div
      className={`relative w-full max-w-[610px] mx-auto select-none ${shaking ? 'animate-board-shake' : ''}`}
      style={{
        aspectRatio: `${SVG_W} / ${SVG_H}`,
      }}
    >
      {/* Heavy carved rosewood outer board frame */}
      <div
        className="relative w-full h-full rounded-[14px] p-[9px] sm:p-[12px]"
        style={{
          background:
            'linear-gradient(145deg, #6e3d21 0%, #4b2613 42%, #31170a 100%)',
          boxShadow:
            '0 22px 46px rgba(0, 0, 0, 0.62), 0 8px 18px rgba(0, 0, 0, 0.42), inset 0 2px 2px rgba(235, 190, 130, 0.25), inset 0 -2px 4px rgba(15, 6, 2, 0.72)',
        }}
      >
        {/* Subtle brass inlay border line */}
        <div
          className="relative w-full h-full rounded-[8px] overflow-hidden"
          style={{
            background:
              'linear-gradient(160deg, #ecd19b 0%, #dfbe82 52%, #cfa768 100%)',
            boxShadow:
              '0 0 0 1.5px rgba(212, 168, 88, 0.5), inset 0 2px 8px rgba(40, 20, 6, 0.25)',
          }}
        >
          {/* High-resolution honey beech wood grain board texture */}
          {!boardImgFailed && (
            <img
              src={WOOD_BOARD_SRC}
              alt="Mặt bàn cờ gỗ tự nhiên"
              referrerPolicy="no-referrer"
              onError={() => setBoardImgFailed(true)}
              className="absolute inset-0 w-full h-full object-cover opacity-90 pointer-events-none"
            />
          )}

          {/* Warm protective satin lacquer overlay for crisp ink contrast */}
          <div
            className="absolute inset-0 pointer-events-none"
            style={{
              background:
                'radial-gradient(circle at 38% 30%, rgba(255, 244, 214, 0.28) 0%, rgba(188, 134, 64, 0.08) 60%, rgba(92, 52, 18, 0.22) 100%)',
            }}
          />

          {/* Vector SVG grid, river, palaces, markers, last-move highlights, and hint arrow */}
          <svg
            viewBox={`0 0 ${SVG_W} ${SVG_H}`}
            className="absolute inset-0 w-full h-full pointer-events-none"
            aria-hidden="true"
          >
            <defs>
              <marker
                id="xiangqi-hint-arrow"
                markerWidth="8"
                markerHeight="8"
                refX="4"
                refY="4"
                orient="auto"
              >
                <path d="M 1 1 L 7 4 L 1 7 L 2.5 4 Z" fill="#0f766e" />
              </marker>
              <filter id="engraved-text" x="-10%" y="-10%" width="120%" height="120%">
                <feDropShadow dx="0" dy="1" stdDeviation="0.4" floodColor="#fff3d2" floodOpacity="0.65" />
              </filter>
            </defs>

            {/* Traditional double outer frame line */}
            <rect
              x={PAD_X - 7}
              y={PAD_Y - 7}
              width={(BOARD_COLS - 1) * CELL + 14}
              height={(BOARD_ROWS - 1) * CELL + 14}
              fill="none"
              stroke="#331f0f"
              strokeWidth="3.6"
            />
            <rect
              x={PAD_X}
              y={PAD_Y}
              width={(BOARD_COLS - 1) * CELL}
              height={(BOARD_ROWS - 1) * CELL}
              fill="none"
              stroke="#362212"
              strokeWidth="1.9"
            />

            {/* Subtle shaded river channel */}
            <rect
              x={PAD_X + 1}
              y={getCrossY(4) + 1}
              width={(BOARD_COLS - 1) * CELL - 2}
              height={CELL - 2}
              fill="rgba(128, 78, 32, 0.065)"
            />

            {/* Horizontal grid lines */}
            {Array.from({ length: BOARD_ROWS - 2 }, (_, idx) => {
              const row = idx + 1;
              const y = getCrossY(row);
              return (
                <line
                  key={`h-${row}`}
                  x1={PAD_X}
                  y1={y}
                  x2={SVG_W - PAD_X}
                  y2={y}
                  stroke="#362212"
                  strokeWidth="1.55"
                />
              );
            })}

            {/* Vertical grid lines (inner columns split cleanly across the river) */}
            {Array.from({ length: BOARD_COLS - 2 }, (_, idx) => {
              const col = idx + 1;
              const x = getCrossX(col);
              return (
                <g key={`v-${col}`}>
                  <line
                    x1={x}
                    y1={PAD_Y}
                    x2={x}
                    y2={getCrossY(4)}
                    stroke="#362212"
                    strokeWidth="1.55"
                  />
                  <line
                    x1={x}
                    y1={getCrossY(5)}
                    x2={x}
                    y2={SVG_H - PAD_Y}
                    stroke="#362212"
                    strokeWidth="1.55"
                  />
                </g>
              );
            })}

            {/* Palace diagonal crosses (top & bottom) */}
            <line
              x1={getCrossX(3)}
              y1={getCrossY(0)}
              x2={getCrossX(5)}
              y2={getCrossY(2)}
              stroke="#362212"
              strokeWidth="1.55"
            />
            <line
              x1={getCrossX(5)}
              y1={getCrossY(0)}
              x2={getCrossX(3)}
              y2={getCrossY(2)}
              stroke="#362212"
              strokeWidth="1.55"
            />
            <line
              x1={getCrossX(3)}
              y1={getCrossY(7)}
              x2={getCrossX(5)}
              y2={getCrossY(9)}
              stroke="#362212"
              strokeWidth="1.55"
            />
            <line
              x1={getCrossX(5)}
              y1={getCrossY(7)}
              x2={getCrossX(3)}
              y2={getCrossY(9)}
              stroke="#362212"
              strokeWidth="1.55"
            />

            {/* Traditional cross-hair starting markers */}
            {CANNON_MARKERS.map(([r, c]) => renderCornerMarker(r, c, `c-${r}-${c}`))}
            {PAWN_MARKERS.map(([r, c]) => renderCornerMarker(r, c, `p-${r}-${c}`))}

            {/* Subtle engraved river calligraphy: Sở Hà — Hán Giới */}
            <g filter="url(#engraved-text)" opacity="0.78">
              <text
                x={getCrossX(1.75)}
                y={(getCrossY(4) + getCrossY(5)) / 2 + 1}
                textAnchor="middle"
                dominantBaseline="central"
                fill="#3c2411"
                fontSize="26"
                fontWeight="700"
                letterSpacing="5"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                Sở Hà
              </text>
              <line
                x1={getCrossX(3.8)}
                y1={(getCrossY(4) + getCrossY(5)) / 2}
                x2={getCrossX(4.2)}
                y2={(getCrossY(4) + getCrossY(5)) / 2}
                stroke="#5e3a1c"
                strokeWidth="1.2"
                strokeLinecap="round"
                opacity="0.55"
              />
              <text
                x={getCrossX(6.25)}
                y={(getCrossY(4) + getCrossY(5)) / 2 + 1}
                textAnchor="middle"
                dominantBaseline="central"
                fill="#3c2411"
                fontSize="26"
                fontWeight="700"
                letterSpacing="5"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                Hán Giới
              </text>
            </g>

            {/* Traditional file numerals along top & bottom margins */}
            <g opacity="0.62" fill="#462b14" fontSize="13" fontWeight="600">
              {topFiles.map((num, idx) => (
                <text
                  key={`tf-${idx}`}
                  x={getCrossX(idx)}
                  y={22}
                  textAnchor="middle"
                  dominantBaseline="central"
                  style={{ fontVariantNumeric: 'tabular-nums' }}
                >
                  {num}
                </text>
              ))}
              {bottomFiles.map((num, idx) => (
                <text
                  key={`bf-${idx}`}
                  x={getCrossX(idx)}
                  y={SVG_H - 22}
                  textAnchor="middle"
                  dominantBaseline="central"
                  style={{ fontVariantNumeric: 'tabular-nums' }}
                >
                  {num}
                </text>
              ))}
            </g>

            {/* Last move indicator (from / to golden corner markers) */}
            {lastMove && (() => {
              const f = toDisplay(lastMove.from.row, lastMove.from.col);
              const t = toDisplay(lastMove.to.row, lastMove.to.col);
              const fx = getCrossX(f.col);
              const fy = getCrossY(f.row);
              const tx = getCrossX(t.col);
              const ty = getCrossY(t.row);
              const s = CELL * 0.42;
              const k = 10;

              const bracketPath = (cx: number, cy: number) =>
                `M ${cx - s} ${cy - s + k} V ${cy - s} H ${cx - s + k} ` +
                `M ${cx + s - k} ${cy - s} H ${cx + s} V ${cy - s + k} ` +
                `M ${cx + s} ${cy + s - k} V ${cy + s} H ${cx + s - k} ` +
                `M ${cx - s + k} ${cy + s} H ${cx - s} V ${cy + s - k}`;

              return (
                <g>
                  <circle cx={fx} cy={fy} r={8.5} fill="rgba(217, 119, 6, 0.3)" stroke="#b45309" strokeWidth="1.8" />
                  <path
                    d={bracketPath(tx, ty)}
                    fill="none"
                    stroke="#b45309"
                    strokeWidth="2.8"
                    strokeLinecap="round"
                  />
                </g>
              );
            })()}

            {/* Optional Hint Arrow */}
            {hintCoords && (
              <g opacity="0.92">
                <circle
                  cx={hintCoords.x1}
                  cy={hintCoords.y1}
                  r={CELL * 0.47}
                  fill="rgba(15, 118, 110, 0.14)"
                  stroke="#0f766e"
                  strokeWidth="3"
                  strokeDasharray="6 4"
                />
                <path
                  d={`M ${hintCoords.x1} ${hintCoords.y1} Q ${hintCoords.mx} ${hintCoords.my} ${hintCoords.tipX} ${hintCoords.tipY}`}
                  fill="none"
                  stroke="#0f766e"
                  strokeWidth="5"
                  strokeLinecap="round"
                  markerEnd="url(#xiangqi-hint-arrow)"
                  opacity="0.88"
                />
                <circle
                  cx={hintCoords.x2}
                  cy={hintCoords.y2}
                  r={10}
                  fill="rgba(15, 118, 110, 0.38)"
                  stroke="#0f766e"
                  strokeWidth="2.5"
                />
              </g>
            )}
          </svg>

          {/* Interactive intersection hit grid & valid move dots */}
          <div className="absolute inset-0">
            {Array.from({ length: BOARD_ROWS }, (_, dRow) =>
              Array.from({ length: BOARD_COLS }, (_, dCol) => {
                const { row, col } = toLogical(dRow, dCol);
                const xPct = (getCrossX(dCol) / SVG_W) * 100;
                const yPct = (getCrossY(dRow) / SVG_H) * 100;
                const cellWPct = (CELL / SVG_W) * 100;
                const cellHPct = (CELL / SVG_H) * 100;

                const piece = board[row][col];
                const moveHere = legalMoveMap.get(`${row}-${col}`);
                const isQuietTarget = Boolean(moveHere && !piece);

                return (
                  <button
                    key={`cell-${dRow}-${dCol}`}
                    type="button"
                    disabled={disabled}
                    onClick={() => onSquareClick(row, col)}
                    aria-label={
                      piece
                        ? `Ô hàng ${row + 1} cột ${col + 1}`
                        : `Nước đi hàng ${row + 1} cột ${col + 1}`
                    }
                    className="absolute -translate-x-1/2 -translate-y-1/2 rounded-full flex items-center justify-center focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-500/80 disabled:cursor-default cursor-pointer z-20"
                    style={{
                      left: `${xPct}%`,
                      top: `${yPct}%`,
                      width: `${cellWPct}%`,
                      height: `${cellHPct}%`,
                    }}
                  >
                    {isQuietTarget && (
                      <span
                        className="block rounded-full transition-transform duration-150 hover:scale-125 pointer-events-none"
                        style={{
                          width: '30%',
                          height: '30%',
                          background:
                            'radial-gradient(circle, #15803d 0%, #166534 72%, rgba(20, 83, 45, 0.85) 100%)',
                          border: '2px solid #fef3c7',
                          boxShadow: '0 2px 6px rgba(10, 40, 18, 0.55)',
                        }}
                      />
                    )}
                  </button>
                );
              }),
            )}
          </div>

          {/* Pulsing crimson threat aura beneath a checked General */}
          {checkedSide &&
            (() => {
              let genPos: Position | null = null;
              for (let r = 0; r < BOARD_ROWS; r++) {
                for (let c = 0; c < BOARD_COLS; c++) {
                  const p = board[r][c];
                  if (p && p.side === checkedSide && p.type === 'K') {
                    genPos = { row: r, col: c };
                    break;
                  }
                }
                if (genPos) break;
              }
              if (!genPos) return null;
              const d = toDisplay(genPos.row, genPos.col);
              return (
                <div
                  className="absolute -translate-x-1/2 -translate-y-1/2 rounded-full pointer-events-none animate-check-pulse z-[5]"
                  style={{
                    left: `${(getCrossX(d.col) / SVG_W) * 100}%`,
                    top: `${(getCrossY(d.row) / SVG_H) * 100}%`,
                    width: `${piecePctW * 1.48}%`,
                    height: `${piecePctH * 1.48}%`,
                    background:
                      'radial-gradient(circle, rgba(220, 38, 38, 0.72) 0%, rgba(185, 28, 28, 0.34) 55%, rgba(185, 28, 28, 0) 76%)',
                  }}
                />
              );
            })()}

          {/* Impact ripples, wooden dust sparks, and flying captured pieces */}
          {impactEffects.map((fx) => {
            const d = toDisplay(fx.row, fx.col);
            const leftPct = (getCrossX(d.col) / SVG_W) * 100;
            const topPct = (getCrossY(d.row) / SVG_H) * 100;
            const flyToY = fx.capturedPiece?.side === 'red' ? (flipped ? -160 : 160) : flipped ? 160 : -160;
            const flyToX = fx.col < 4 ? -90 : 90;

            return (
              <div key={fx.id} className="absolute inset-0 pointer-events-none z-15">
                {fx.isCapture && (
                  <>
                    {/* Outer golden shockwave ripple */}
                    <div
                      className="absolute rounded-full animate-ripple"
                      style={{
                        left: `${leftPct}%`,
                        top: `${topPct}%`,
                        width: `${piecePctW}%`,
                        height: `${piecePctH}%`,
                        border: '3px solid rgba(245, 196, 81, 0.92)',
                        boxShadow: '0 0 10px rgba(245, 158, 11, 0.65)',
                      }}
                    />
                    {/* Secondary ink shockwave ripple */}
                    <div
                      className="absolute rounded-full animate-ripple-secondary"
                      style={{
                        left: `${leftPct}%`,
                        top: `${topPct}%`,
                        width: `${piecePctW}%`,
                        height: `${piecePctH}%`,
                        border: '2px solid rgba(58, 34, 14, 0.65)',
                      }}
                    />
                    {/* Small wooden dust / spark particles */}
                    {DUST_PARTICLES.map((pt, idx) => (
                      <span
                        key={idx}
                        className="absolute rounded-full animate-dust"
                        style={
                          {
                            left: `${leftPct}%`,
                            top: `${topPct}%`,
                            width: `${pt.size}px`,
                            height: `${pt.size}px`,
                            backgroundColor: pt.color,
                            boxShadow: '0 0 4px rgba(255, 224, 140, 0.85)',
                            '--dx': `${Math.cos(pt.angle) * pt.dist}px`,
                            '--dy': `${Math.sin(pt.angle) * pt.dist}px`,
                          } as React.CSSProperties
                        }
                      />
                    ))}
                    {/* Captured piece shrinking & flying toward tray */}
                    {fx.capturedPiece && (
                      <div
                        className="absolute animate-captured-fly"
                        style={
                          {
                            left: `${leftPct}%`,
                            top: `${topPct}%`,
                            width: `${piecePctW}%`,
                            height: `${piecePctH}%`,
                            '--fly-x': `${flyToX}px`,
                            '--fly-y': `${flyToY}px`,
                          } as React.CSSProperties
                        }
                      >
                        <ChessPiece piece={fx.capturedPiece} size="board" />
                      </div>
                    )}
                  </>
                )}
              </div>
            );
          })}

          {/* Static pieces on the board (hide the currently moving piece at its destination until animation finishes) */}
          <div className="absolute inset-0 pointer-events-none z-10">
            {Array.from({ length: BOARD_ROWS }, (_, row) =>
              Array.from({ length: BOARD_COLS }, (_, col) => {
                const piece = board[row][col];
                if (!piece) return null;

                // While activeAnimation runs, render the moving piece via the animation layer
                if (activeAnimation && activeAnimation.move.piece.id === piece.id) {
                  return null;
                }

                const d = toDisplay(row, col);
                const leftPct = (getCrossX(d.col) / SVG_W) * 100;
                const topPct = (getCrossY(d.row) / SVG_H) * 100;

                const isSelected = Boolean(
                  selectedPos && selectedPos.row === row && selectedPos.col === col,
                );
                const isCaptureTarget = Boolean(
                  selectedPos && legalMoveMap.has(`${row}-${col}`),
                );
                const isLastMoveTo = Boolean(
                  lastMove && lastMove.to.row === row && lastMove.to.col === col,
                );
                const isGenInCheck = Boolean(
                  checkedSide && piece.type === 'K' && piece.side === checkedSide,
                );

                return (
                  <div
                    key={piece.id}
                    className="absolute transition-transform duration-150 ease-out"
                    style={{
                      left: `${leftPct}%`,
                      top: `${topPct}%`,
                      width: `${piecePctW}%`,
                      height: `${piecePctH}%`,
                      transform: `translate(-50%, -50%) scale(${isSelected ? 1.12 : 1})`,
                      zIndex: isSelected ? 30 : isCaptureTarget ? 22 : 10,
                    }}
                  >
                    <ChessPiece
                      piece={piece}
                      size="board"
                      isSelected={isSelected}
                      isInCheck={isGenInCheck}
                      isCaptureTarget={isCaptureTarget}
                      isLastMoveTo={isLastMoveTo}
                    />
                  </div>
                );
              }),
            )}
          </div>

          {/* 60fps Animated Moving Piece Layer (Sliding / Parabolic Jump Arc / Landing Bounce) */}
          {activeAnimation && animFrame && (
            <div
              className="absolute pointer-events-none z-40"
              style={{
                left: `${(getCrossX(animFrame.displayCol) / SVG_W) * 100}%`,
                top: `${(getCrossY(animFrame.displayRow) / SVG_H) * 100}%`,
                width: `${piecePctW}%`,
                height: `${piecePctH}%`,
                transform: `translate(-50%, calc(-50% - ${animFrame.arcLiftPx.toFixed(1)}px)) scale(${animFrame.scale.toFixed(3)})`,
                willChange: 'transform',
              }}
            >
              <ChessPiece
                piece={activeAnimation.move.piece}
                size="board"
                isLifted={true}
                shadowDepth={animFrame.shadowDepth}
              />
            </div>
          )}

          {/* Dramatic Ink-Brush Slash Banner for CHIẾU TƯỚNG! / CHIẾU BÍ! */}
          {bannerAlert && (
            <div
              key={bannerAlert.id}
              className="absolute inset-x-0 top-1/2 pointer-events-none z-50 flex items-center justify-center animate-slash-banner"
            >
              {/* Ink brush horizontal sweep */}
              <div
                className="relative w-[108%] -mx-[4%] py-3.5 sm:py-4 flex flex-col items-center justify-center animate-slash-stroke"
                style={{
                  background:
                    bannerAlert.kind === 'checkmate'
                      ? 'linear-gradient(90deg, transparent 0%, rgba(120, 12, 10, 0.92) 18%, rgba(153, 27, 27, 0.96) 50%, rgba(120, 12, 10, 0.92) 82%, transparent 100%)'
                      : bannerAlert.kind === 'stalemate'
                        ? 'linear-gradient(90deg, transparent 0%, rgba(30, 22, 18, 0.92) 18%, rgba(62, 42, 24, 0.96) 50%, rgba(30, 22, 18, 0.92) 82%, transparent 100%)'
                        : 'linear-gradient(90deg, transparent 0%, rgba(138, 18, 14, 0.88) 18%, rgba(180, 28, 22, 0.94) 50%, rgba(138, 18, 14, 0.88) 82%, transparent 100%)',
                  boxShadow:
                    bannerAlert.kind === 'checkmate'
                      ? '0 0 36px rgba(185, 28, 28, 0.72), inset 0 1px 0 rgba(254, 215, 170, 0.5), inset 0 -1px 0 rgba(254, 215, 170, 0.5)'
                      : '0 0 24px rgba(180, 28, 22, 0.55), inset 0 1px 0 rgba(254, 240, 138, 0.45), inset 0 -1px 0 rgba(254, 240, 138, 0.45)',
                }}
              >
                <span
                  className="text-2xl sm:text-4xl font-bold tracking-[0.14em] text-[#fff6dc] whitespace-nowrap"
                  style={{
                    fontFamily: 'var(--font-display)',
                    textShadow: '0 2px 10px rgba(0,0,0,0.65), 0 0 16px rgba(251,191,36,0.55)',
                  }}
                >
                  {bannerAlert.text}
                </span>
                {bannerAlert.subtext && (
                  <span className="mt-0.5 text-xs sm:text-sm font-medium text-[#fde68a] tracking-wide">
                    {bannerAlert.subtext}
                  </span>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
});
