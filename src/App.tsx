import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Lightbulb,
  RefreshCw,
  RotateCcw,
  ScrollText,
  SlidersHorizontal,
  Undo2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { Board } from './components/Board';
import { CapturedTray } from './components/CapturedTray';
import { ChessPiece } from './components/ChessPiece';
import { PWAInstallButton } from './components/PWAInstallButton';
import { findBestMove } from './game/ai';
import { soundFx } from './game/audio';
import {
  PIECE_DISPLAY_VALUE,
  type ActiveAnimation,
  type BannerAlert,
  type Board as BoardType,
  type Difficulty,
  type GameMode,
  type GameOutcome,
  type HistoryEntry,
  type ImpactEffect,
  type Move,
  type Piece,
  type Position,
  type SavedStats,
  type Side,
} from './game/types';
import {
  applyMoveImmutable,
  cloneBoard,
  createInitialBoard,
  evaluateGameOutcome,
  formatMoveNotation,
  getLegalMovesForPiece,
  getPositionKey,
  isInCheck,
  oppositeSide,
} from './game/xiangqi';

const TABLE_BG_SRC = '/src/assets/images/rosewood_table_bg_1798298895151.jpg';
const STATS_STORAGE_KEY = 'xiangqi_vn_stats_v1';

const DIFFICULTY_LABELS: Record<Difficulty, string> = {
  easy: 'Dễ',
  medium: 'Trung bình',
  hard: 'Khó',
};

function loadStats(): SavedStats {
  try {
    const raw = localStorage.getItem(STATS_STORAGE_KEY);
    if (!raw) return { aiWins: 0, aiLosses: 0, aiDraws: 0 };
    const parsed = JSON.parse(raw) as Partial<SavedStats>;
    return {
      aiWins: typeof parsed.aiWins === 'number' ? parsed.aiWins : 0,
      aiLosses: typeof parsed.aiLosses === 'number' ? parsed.aiLosses : 0,
      aiDraws: typeof parsed.aiDraws === 'number' ? parsed.aiDraws : 0,
    };
  } catch {
    return { aiWins: 0, aiLosses: 0, aiDraws: 0 };
  }
}

function saveStats(stats: SavedStats): void {
  try {
    localStorage.setItem(STATS_STORAGE_KEY, JSON.stringify(stats));
  } catch {
    // ignore storage errors
  }
}

export default function App() {
  const [tableImgFailed, setTableImgFailed] = useState(false);

  // Core game configuration
  const [gameMode, setGameMode] = useState<GameMode>('ai');
  const [difficulty, setDifficulty] = useState<Difficulty>('medium');
  const [playerSide, setPlayerSide] = useState<Side>('red'); // In AI mode, human plays this side; also bottom side
  const [muted, setMuted] = useState<boolean>(() => soundFx.isMuted());
  const [stats, setStats] = useState<SavedStats>(loadStats);

  // Live game state
  const [board, setBoard] = useState<BoardType>(() => createInitialBoard());
  const [turn, setTurn] = useState<Side>('red');
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [selectedPos, setSelectedPos] = useState<Position | null>(null);
  const [hintMove, setHintMove] = useState<Move | null>(null);
  const [outcome, setOutcome] = useState<GameOutcome>({
    status: 'playing',
    winner: null,
    reason: '',
  });
  const [showEndModal, setShowEndModal] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [mobileHistoryOpen, setMobileHistoryOpen] = useState(false);

  // Animation & juice state
  const [activeAnimation, setActiveAnimation] = useState<ActiveAnimation | null>(null);
  const [impactEffects, setImpactEffects] = useState<ImpactEffect[]>([]);
  const [bannerAlert, setBannerAlert] = useState<BannerAlert | null>(null);
  const [shaking, setShaking] = useState(false);
  const [isAiThinking, setIsAiThinking] = useState(false);
  const [isHintLoading, setIsHintLoading] = useState(false);

  const animIdRef = useRef(1);
  const impactIdRef = useRef(1);
  const bannerIdRef = useRef(1);
  const timersRef = useRef<number[]>([]);
  const aiTimerRef = useRef<number | null>(null);
  const hintTimerRef = useRef<number | null>(null);
  const historyScrollRef = useRef<HTMLDivElement | null>(null);
  const gameSessionRef = useRef(1);
  const recordedOutcomeRef = useRef<boolean>(false);

  const scheduleTimer = useCallback((fn: () => void, ms: number) => {
    const id = window.setTimeout(() => {
      timersRef.current = timersRef.current.filter((t) => t !== id);
      fn();
    }, ms);
    timersRef.current.push(id);
    return id;
  }, []);

  const clearAllTimers = useCallback(() => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
    if (aiTimerRef.current !== null) {
      window.clearTimeout(aiTimerRef.current);
      aiTimerRef.current = null;
    }
    if (hintTimerRef.current !== null) {
      window.clearTimeout(hintTimerRef.current);
      hintTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => clearAllTimers();
  }, [clearAllTimers]);

  // Derived states
  const flipped = playerSide === 'black';
  const isAnimating = activeAnimation !== null;
  const isGameOver = outcome.status !== 'playing';
  const isHumanTurn = gameMode === 'pvp' || turn === playerSide;

  const lastMove = useMemo(
    () => (history.length > 0 ? history[history.length - 1].move : null),
    [history],
  );

  const checkedSide: Side | null = useMemo(() => {
    if (isInCheck(board, 'red')) return 'red';
    if (isInCheck(board, 'black')) return 'black';
    return null;
  }, [board]);

  const legalMovesForSelected = useMemo(() => {
    if (!selectedPos || isAnimating || isGameOver) return [];
    const p = board[selectedPos.row][selectedPos.col];
    if (!p || p.side !== turn) return [];
    return getLegalMovesForPiece(board, selectedPos.row, selectedPos.col);
  }, [board, selectedPos, turn, isAnimating, isGameOver]);

  // Position frequency map for 3-fold repetition
  const positionCounts = useMemo(() => {
    const map = new Map<string, number>();
    const initialKey = getPositionKey(createInitialBoard(), 'red');
    map.set(initialKey, 1);
    for (const h of history) {
      map.set(h.positionKey, (map.get(h.positionKey) ?? 0) + 1);
    }
    return map;
  }, [history]);

  // Half-move clock (moves since last capture)
  const halfMoveClock = useMemo(() => {
    let count = 0;
    for (let i = history.length - 1; i >= 0; i--) {
      if (history[i].move.captured) break;
      count++;
    }
    return count;
  }, [history]);

  // Captured pieces taken by each side
  const { capturedByRed, capturedByBlack, redAdvantage } = useMemo(() => {
    const byRed: Piece[] = [];
    const byBlack: Piece[] = [];
    let redScore = 0;
    let blackScore = 0;

    for (const h of history) {
      const cap = h.move.captured;
      if (cap) {
        if (h.move.piece.side === 'red') byRed.push(cap);
        else byBlack.push(cap);
      }
    }

    for (let r = 0; r < 10; r++) {
      for (let c = 0; c < 9; c++) {
        const p = board[r][c];
        if (!p) continue;
        if (p.side === 'red') redScore += PIECE_DISPLAY_VALUE[p.type];
        else blackScore += PIECE_DISPLAY_VALUE[p.type];
      }
    }

    return {
      capturedByRed: byRed,
      capturedByBlack: byBlack,
      redAdvantage: Math.round((redScore - blackScore) * 10) / 10,
    };
  }, [history, board]);

  // Scroll move history to bottom when a new move arrives
  useEffect(() => {
    if (historyScrollRef.current) {
      historyScrollRef.current.scrollTop = historyScrollRef.current.scrollHeight;
    }
  }, [history.length]);

  const triggerBanner = useCallback(
    (text: string, kind: BannerAlert['kind'], subtext?: string) => {
      const id = bannerIdRef.current++;
      setBannerAlert({ id, text, subtext, kind });
      scheduleTimer(() => {
        setBannerAlert((prev) => (prev && prev.id === id ? null : prev));
      }, 1500);
    },
    [scheduleTimer],
  );

  // Execute a legal move with tactile 60fps slide/arc animation, hitstop, ripple, dust, and audio
  const executeMove = useCallback(
    (move: Move) => {
      const sessionAtStart = gameSessionRef.current;
      const boardBefore = cloneBoard(board);
      const notation = formatMoveNotation(boardBefore, move);
      const boardAfter = applyMoveImmutable(boardBefore, move);
      const nextTurn = oppositeSide(move.piece.side);
      const givesCheck = isInCheck(boardAfter, nextTurn);
      const enrichedMove: Move = {
        ...move,
        notation,
        givesCheck,
      };

      const isCapture = Boolean(move.captured);
      const isJump = Boolean(move.isJump);
      const duration = isJump ? 290 : 235;
      const hitstop = isCapture ? 42 : 0;

      // Clear selection & hint immediately
      setSelectedPos(null);
      setHintMove(null);
      setIsAiThinking(false);

      // Start compositor-driven 60fps movement animation
      const animId = animIdRef.current++;
      setActiveAnimation({
        id: animId,
        move: enrichedMove,
        startTime: performance.now(),
        duration,
        hitstop,
        isCapture,
      });

      // Wait for travel + optional 42ms hitstop on capture impact
      scheduleTimer(() => {
        if (gameSessionRef.current !== sessionAtStart) return;

        // Play authentic wooden sound
        if (isCapture) {
          soundFx.playCapture();
        } else {
          soundFx.playMove();
        }

        // Capture impact juice: micro screen shake, shockwave ripple, wooden dust sparks, flying captured piece
        if (isCapture) {
          setShaking(true);
          scheduleTimer(() => setShaking(false), 270);

          const fxId = impactIdRef.current++;
          setImpactEffects((prev) => [
            ...prev,
            {
              id: fxId,
              row: move.to.row,
              col: move.to.col,
              capturedPiece: move.captured,
              isCapture: true,
              isCheck: givesCheck,
              createdAt: Date.now(),
            },
          ]);
          scheduleTimer(() => {
            setImpactEffects((prev) => prev.filter((item) => item.id !== fxId));
          }, 560);
        }

        // Update canonical board & history
        const positionKey = getPositionKey(boardAfter, nextTurn);
        const newEntry: HistoryEntry = {
          move: enrichedMove,
          boardBefore,
          boardAfter,
          turnAfter: nextTurn,
          positionKey,
        };

        const nextHistory = [...history, newEntry];
        const nextCounts = new Map(positionCounts);
        nextCounts.set(positionKey, (nextCounts.get(positionKey) ?? 0) + 1);
        const nextHalfClock = isCapture ? 0 : halfMoveClock + 1;

        setBoard(boardAfter);
        setHistory(nextHistory);
        setTurn(nextTurn);

        // Evaluate game outcome (checkmate, stalemate, draws)
        const nextOutcome = evaluateGameOutcome(boardAfter, nextTurn, nextCounts, nextHalfClock);
        setOutcome(nextOutcome);

        // Clear animation layer cleanly after short landing bounce
        scheduleTimer(() => {
          setActiveAnimation((prev) => (prev && prev.id === animId ? null : prev));
        }, 72);

        // Dramatic check / checkmate / stalemate banners + sound
        if (nextOutcome.status === 'checkmate') {
          soundFx.playCheckmate();
          triggerBanner(
            'CHIẾU BÍ!',
            'checkmate',
            nextOutcome.winner === 'red' ? 'Bên Đỏ thắng' : 'Bên Đen thắng',
          );
          if (gameMode === 'ai' && !recordedOutcomeRef.current) {
            recordedOutcomeRef.current = true;
            setStats((prev) => {
              const updated =
                nextOutcome.winner === playerSide
                  ? { ...prev, aiWins: prev.aiWins + 1 }
                  : { ...prev, aiLosses: prev.aiLosses + 1 };
              saveStats(updated);
              return updated;
            });
          }
          scheduleTimer(() => {
            if (gameSessionRef.current === sessionAtStart) setShowEndModal(true);
          }, 950);
        } else if (nextOutcome.status === 'stalemate') {
          soundFx.playCheckmate();
          triggerBanner(
            'HẾT NƯỚC ĐI!',
            'stalemate',
            nextOutcome.winner === 'red' ? 'Bên Đỏ thắng' : 'Bên Đen thắng',
          );
          if (gameMode === 'ai' && !recordedOutcomeRef.current) {
            recordedOutcomeRef.current = true;
            setStats((prev) => {
              const updated =
                nextOutcome.winner === playerSide
                  ? { ...prev, aiWins: prev.aiWins + 1 }
                  : { ...prev, aiLosses: prev.aiLosses + 1 };
              saveStats(updated);
              return updated;
            });
          }
          scheduleTimer(() => {
            if (gameSessionRef.current === sessionAtStart) setShowEndModal(true);
          }, 950);
        } else if (nextOutcome.status === 'draw_repetition' || nextOutcome.status === 'draw_limit') {
          soundFx.playCheckmate();
          if (gameMode === 'ai' && !recordedOutcomeRef.current) {
            recordedOutcomeRef.current = true;
            setStats((prev) => {
              const updated = { ...prev, aiDraws: prev.aiDraws + 1 };
              saveStats(updated);
              return updated;
            });
          }
          scheduleTimer(() => {
            if (gameSessionRef.current === sessionAtStart) setShowEndModal(true);
          }, 650);
        } else if (givesCheck) {
          soundFx.playCheck();
          triggerBanner(
            'CHIẾU TƯỚNG!',
            'check',
            nextTurn === 'red' ? 'Tướng Đỏ đang bị chiếu' : 'Tướng Đen đang bị chiếu',
          );
        }
      }, duration + hitstop);
    },
    [
      board,
      history,
      positionCounts,
      halfMoveClock,
      gameMode,
      playerSide,
      scheduleTimer,
      triggerBanner,
    ],
  );

  // Automatic AI turn trigger
  useEffect(() => {
    if (gameMode !== 'ai') return;
    if (isGameOver || isAnimating) return;
    if (turn === playerSide) return;

    const sessionAtStart = gameSessionRef.current;
    setIsAiThinking(true);

    // Realistic short pause so player sees their move settle before AI responds
    const delayMs = difficulty === 'easy' ? 420 : difficulty === 'medium' ? 500 : 540;
    aiTimerRef.current = window.setTimeout(() => {
      if (gameSessionRef.current !== sessionAtStart) return;
      const avoid = new Set<string>();
      for (const [k, cnt] of positionCounts.entries()) {
        if (cnt >= 2) avoid.add(k);
      }
      const aiMove = findBestMove(board, turn, difficulty, avoid);
      if (gameSessionRef.current !== sessionAtStart) return;
      if (aiMove) {
        executeMove(aiMove);
      } else {
        setIsAiThinking(false);
      }
    }, delayMs);

    return () => {
      if (aiTimerRef.current !== null) {
        window.clearTimeout(aiTimerRef.current);
        aiTimerRef.current = null;
      }
    };
  }, [gameMode, turn, playerSide, isGameOver, isAnimating, difficulty, board, positionCounts, executeMove]);

  // Handle board square interaction
  const handleSquareClick = useCallback(
    (row: number, col: number) => {
      if (isAnimating || isGameOver || isAiThinking || !isHumanTurn) return;

      const clickedPiece = board[row][col];

      // 1. If a piece is already selected, try executing a legal move to (row, col)
      if (selectedPos) {
        if (selectedPos.row === row && selectedPos.col === col) {
          setSelectedPos(null);
          return;
        }

        const chosenMove = legalMovesForSelected.find(
          (m) => m.to.row === row && m.to.col === col,
        );
        if (chosenMove) {
          executeMove(chosenMove);
          return;
        }
      }

      // 2. Otherwise select own piece
      if (clickedPiece && clickedPiece.side === turn) {
        setSelectedPos({ row, col });
        soundFx.playSelect();
      } else {
        setSelectedPos(null);
      }
    },
    [
      isAnimating,
      isGameOver,
      isAiThinking,
      isHumanTurn,
      board,
      selectedPos,
      legalMovesForSelected,
      turn,
      executeMove,
    ],
  );

  // Start a brand-new game cleanly
  const handleNewGame = useCallback(
    (overrideSide?: Side) => {
      gameSessionRef.current += 1;
      clearAllTimers();
      recordedOutcomeRef.current = false;

      if (overrideSide) setPlayerSide(overrideSide);
      setBoard(createInitialBoard());
      setTurn('red');
      setHistory([]);
      setSelectedPos(null);
      setHintMove(null);
      setOutcome({ status: 'playing', winner: null, reason: '' });
      setShowEndModal(false);
      setActiveAnimation(null);
      setImpactEffects([]);
      setBannerAlert(null);
      setShaking(false);
      setIsAiThinking(false);
      setIsHintLoading(false);
      soundFx.playUndo();
    },
    [clearAllTimers],
  );

  // Undo last move (or player+AI pair in AI mode)
  const handleUndo = useCallback(() => {
    if (history.length === 0 || isAnimating) return;

    gameSessionRef.current += 1;
    clearAllTimers();
    recordedOutcomeRef.current = false;

    let stepsToUndo = 1;
    if (gameMode === 'ai') {
      // Restore player's turn cleanly
      if (turn === playerSide && history.length >= 2) {
        stepsToUndo = 2;
      } else if (turn !== playerSide && history.length >= 1) {
        stepsToUndo = 1;
      }
    }

    const targetIndex = Math.max(0, history.length - stepsToUndo);
    const restoredBoard =
      targetIndex === 0 ? createInitialBoard() : cloneBoard(history[targetIndex - 1].boardAfter);
    const restoredTurn: Side =
      targetIndex === 0 ? 'red' : history[targetIndex - 1].turnAfter;

    setBoard(restoredBoard);
    setTurn(restoredTurn);
    setHistory(history.slice(0, targetIndex));
    setSelectedPos(null);
    setHintMove(null);
    setOutcome({ status: 'playing', winner: null, reason: '' });
    setShowEndModal(false);
    setActiveAnimation(null);
    setImpactEffects([]);
    setBannerAlert(null);
    setShaking(false);
    setIsAiThinking(false);
    setIsHintLoading(false);
    soundFx.playUndo();
  }, [history, isAnimating, gameMode, turn, playerSide, clearAllTimers]);

  // Switch sides (Red / Black) & flip board perspective
  const handleSwitchSide = useCallback(() => {
    if (isAnimating) return;
    clearAllTimers();
    setSelectedPos(null);
    setHintMove(null);
    setIsAiThinking(false);
    setPlayerSide((prev) => oppositeSide(prev));
    soundFx.playSelect();
  }, [isAnimating, clearAllTimers]);

  // Toggle sound mute
  const handleToggleMute = useCallback(() => {
    setMuted((prev) => {
      const next = !prev;
      soundFx.setMuted(next);
      return next;
    });
  }, []);

  // Switch game mode (AI vs 2-Player)
  const handleModeChange = useCallback(
    (mode: GameMode) => {
      if (mode === gameMode) return;
      setGameMode(mode);
      handleNewGame();
    },
    [gameMode, handleNewGame],
  );

  // Switch difficulty
  const handleDifficultyChange = useCallback((diff: Difficulty) => {
    setDifficulty(diff);
    soundFx.playSelect();
  }, []);

  // Calculate helpful tactical hint using Minimax engine
  const handleHint = useCallback(() => {
    if (isAnimating || isGameOver || isAiThinking || !isHumanTurn || isHintLoading) return;
    setIsHintLoading(true);
    const sessionAtStart = gameSessionRef.current;

    hintTimerRef.current = window.setTimeout(() => {
      if (gameSessionRef.current !== sessionAtStart) return;
      const best = findBestMove(board, turn, 'medium');
      if (best) {
        const notation = formatMoveNotation(board, best);
        setHintMove({ ...best, notation });
        setSelectedPos(best.from);
        soundFx.playHint();
      }
      setIsHintLoading(false);
    }, 80);
  }, [isAnimating, isGameOver, isAiThinking, isHumanTurn, isHintLoading, board, turn]);

  // Group move history into pairs (round number: Red move, Black move)
  const movePairs = useMemo(() => {
    const pairs: { round: number; red?: Move; black?: Move }[] = [];
    for (let i = 0; i < history.length; i++) {
      const entry = history[i];
      const round = Math.floor(i / 2) + 1;
      if (entry.move.piece.side === 'red') {
        pairs.push({ round, red: entry.move });
      } else {
        if (pairs.length === 0 || pairs[pairs.length - 1].black) {
          pairs.push({ round, black: entry.move });
        } else {
          pairs[pairs.length - 1].black = entry.move;
        }
      }
    }
    return pairs;
  }, [history]);

  // Display top & bottom players based on board flip
  const topSide: Side = flipped ? 'red' : 'black';
  const bottomSide: Side = flipped ? 'black' : 'red';

  const getPlayerLabel = (side: Side) => {
    if (gameMode === 'ai') {
      return side === playerSide
        ? 'Bạn'
        : `Máy AI (${DIFFICULTY_LABELS[difficulty]})`;
    }
    return side === 'red' ? 'Người chơi Đỏ' : 'Người chơi Đen';
  };

  const getCapturedForSide = (side: Side) =>
    side === 'red' ? capturedByRed : capturedByBlack;

  const getAdvantageForSide = (side: Side) =>
    side === 'red'
      ? redAdvantage > 0
        ? redAdvantage
        : 0
      : redAdvantage < 0
        ? -redAdvantage
        : 0;

  const canUndo = history.length > 0 && !isAnimating;

  const statusText = useMemo(() => {
    if (outcome.status !== 'playing') {
      if (outcome.status === 'checkmate') return 'Chiếu bí';
      if (outcome.status === 'stalemate') return 'Hết nước đi';
      return 'Hòa cờ';
    }
    if (isAiThinking) return 'Máy đang suy nghĩ...';
    if (checkedSide === turn) {
      return turn === 'red' ? 'Đỏ bị chiếu!' : 'Đen bị chiếu!';
    }
    return turn === 'red' ? 'Lượt Bên Đỏ' : 'Lượt Bên Đen';
  }, [outcome.status, isAiThinking, checkedSide, turn]);

  return (
    <div className="relative min-h-screen w-full overflow-x-hidden flex flex-col justify-center">
      {/* Polished Rosewood / Mahogany Table Background */}
      <div className="fixed inset-0 -z-20 overflow-hidden bg-[#24130b]">
        {!tableImgFailed && (
          <img
            src={TABLE_BG_SRC}
            alt="Mặt bàn gỗ hương cổ điển"
            referrerPolicy="no-referrer"
            onError={() => setTableImgFailed(true)}
            className="w-full h-full object-cover scale-[1.24] opacity-90"
          />
        )}
        {/* Rich dark lacquer radial vignette */}
        <div
          className="absolute inset-0"
          style={{
            background:
              'radial-gradient(circle at 50% 48%, rgba(72, 38, 18, 0.22) 0%, rgba(28, 14, 7, 0.68) 65%, rgba(14, 7, 3, 0.9) 100%)',
          }}
        />
      </div>

      {/* Main Content Container */}
      <main className="relative z-10 w-full max-w-[1260px] mx-auto px-3 sm:px-6 py-3 sm:py-5 flex flex-col gap-3 lg:gap-0 lg:grid lg:grid-cols-[260px_minmax(0,1fr)_248px] lg:items-center lg:gap-6 min-h-screen">
        {/* ================= MOBILE COMPACT HEADER ================= */}
        <header className="flex lg:hidden items-center justify-between gap-3 px-1">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 shrink-0">
              <ChessPiece
                piece={{ id: 'logo-m', side: 'red', type: 'K' }}
                size="badge"
              />
            </div>
            <h1
              className="text-xl font-bold tracking-wide text-[#f6e4c3] whitespace-nowrap truncate"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Cờ Tướng
            </h1>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <PWAInstallButton compact />
            <button
              type="button"
              onClick={handleToggleMute}
              aria-label={muted ? 'Bật âm thanh' : 'Tắt âm thanh'}
              className="h-9 w-9 rounded-lg flex items-center justify-center text-[#ebd2a6] bg-[#2a160c]/80 border border-[#c49858]/30 hover:bg-[#3a2012] transition-colors cursor-pointer"
            >
              {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label="Cài đặt chế độ chơi"
              className="h-9 px-3 rounded-lg flex items-center gap-1.5 text-xs font-medium text-[#ebd2a6] bg-[#2a160c]/80 border border-[#c49858]/30 hover:bg-[#3a2012] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>Chế độ</span>
            </button>
          </div>
        </header>

        {/* Mobile expandable settings strip */}
        {mobileMenuOpen && (
          <div
            className="lg:hidden rounded-xl p-3 flex flex-col gap-2.5"
            style={{
              background: 'rgba(36, 20, 11, 0.92)',
              border: '1px solid rgba(196, 152, 88, 0.32)',
              boxShadow: '0 10px 26px rgba(0,0,0,0.45)',
            }}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1 p-1 rounded-lg bg-[#1c0f08] border border-[#c49858]/20 w-full">
                <button
                  type="button"
                  onClick={() => handleModeChange('ai')}
                  className={`flex-1 py-1.5 px-2.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                    gameMode === 'ai'
                      ? 'bg-[#b61d17] text-[#fff6dc] shadow-sm'
                      : 'text-[#d9c19c] hover:text-[#fff2d6]'
                  }`}
                >
                  Đấu với Máy
                </button>
                <button
                  type="button"
                  onClick={() => handleModeChange('pvp')}
                  className={`flex-1 py-1.5 px-2.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                    gameMode === 'pvp'
                      ? 'bg-[#b61d17] text-[#fff6dc] shadow-sm'
                      : 'text-[#d9c19c] hover:text-[#fff2d6]'
                  }`}
                >
                  2 Người
                </button>
              </div>
            </div>

            {gameMode === 'ai' && (
              <div className="flex items-center gap-1 p-1 rounded-lg bg-[#1c0f08] border border-[#c49858]/20">
                {(['easy', 'medium', 'hard'] as Difficulty[]).map((level) => (
                  <button
                    key={level}
                    type="button"
                    onClick={() => handleDifficultyChange(level)}
                    className={`flex-1 py-1.5 px-2 rounded-md text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                      difficulty === level
                        ? 'bg-[#b47b2b] text-[#1c0e06] font-semibold'
                        : 'text-[#d9c19c] hover:text-[#fff2d6]'
                    }`}
                  >
                    {DIFFICULTY_LABELS[level]}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ================= LEFT COLUMN (DESKTOP): BRAND, MODE, PLAYERS & CAPTURED TRAYS ================= */}
        <aside className="hidden lg:flex flex-col gap-5">
          {/* Brand Heading */}
          <div className="flex items-center gap-3 pb-4 border-b border-[#c49858]/25">
            <div className="w-11 h-11 shrink-0">
              <ChessPiece
                piece={{ id: 'brand-k', side: 'red', type: 'K' }}
                size="badge"
              />
            </div>
            <div>
              <h1
                className="text-3xl font-bold tracking-wide text-[#f6e4c3] leading-tight"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                Cờ Tướng
              </h1>
              <p className="text-xs text-[#cfa974]/85 mt-0.5">
                Bàn cờ gỗ cổ điển
              </p>
            </div>
          </div>

          {/* Mode & Difficulty Panel */}
          <div
            className="rounded-xl p-4 flex flex-col gap-3.5"
            style={{
              background: 'rgba(34, 18, 10, 0.78)',
              border: '1px solid rgba(196, 152, 88, 0.28)',
              boxShadow: '0 10px 26px rgba(0, 0, 0, 0.36)',
            }}
          >
            <div>
              <span className="block text-[11px] font-medium text-[#cfa974] mb-1.5">
                Chế độ chơi
              </span>
              <div className="flex items-center gap-1 p-1 rounded-lg bg-[#190d07] border border-[#c49858]/20">
                <button
                  type="button"
                  onClick={() => handleModeChange('ai')}
                  className={`flex-1 py-1.5 px-2.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    gameMode === 'ai'
                      ? 'bg-[#a91c16] text-[#fff6dc] shadow-sm'
                      : 'text-[#d9c19c] hover:text-[#fff2d6]'
                  }`}
                >
                  Đấu với Máy
                </button>
                <button
                  type="button"
                  onClick={() => handleModeChange('pvp')}
                  className={`flex-1 py-1.5 px-2.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    gameMode === 'pvp'
                      ? 'bg-[#a91c16] text-[#fff6dc] shadow-sm'
                      : 'text-[#d9c19c] hover:text-[#fff2d6]'
                  }`}
                >
                  2 Người
                </button>
              </div>
            </div>

            {gameMode === 'ai' && (
              <div>
                <span className="block text-[11px] font-medium text-[#cfa974] mb-1.5">
                  Độ khó máy AI
                </span>
                <div className="flex items-center gap-1 p-1 rounded-lg bg-[#190d07] border border-[#c49858]/20">
                  {(['easy', 'medium', 'hard'] as Difficulty[]).map((level) => (
                    <button
                      key={level}
                      type="button"
                      onClick={() => handleDifficultyChange(level)}
                      className={`flex-1 py-1.5 px-2 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        difficulty === level
                          ? 'bg-[#d09a43] text-[#1c0f06] font-semibold shadow-sm'
                          : 'text-[#d9c19c] hover:text-[#fff2d6]'
                      }`}
                    >
                      {DIFFICULTY_LABELS[level]}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Top Player Card + Captured Tray */}
          <div
            className="rounded-xl p-3.5 flex flex-col gap-2.5 transition-colors duration-200"
            style={{
              background:
                turn === topSide && !isGameOver
                  ? 'rgba(54, 29, 15, 0.88)'
                  : 'rgba(34, 18, 10, 0.74)',
              border:
                checkedSide === topSide
                  ? '1px solid rgba(220, 38, 38, 0.82)'
                  : turn === topSide && !isGameOver
                    ? '1px solid rgba(232, 186, 98, 0.65)'
                    : '1px solid rgba(196, 152, 88, 0.22)',
            }}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 shrink-0">
                  <ChessPiece
                    piece={{ id: `top-av-${topSide}`, side: topSide, type: 'K' }}
                    size="badge"
                  />
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-[#f5e3c2] truncate">
                    {getPlayerLabel(topSide)}
                  </p>
                  <p className="text-[11px] text-[#cfa974]/85">
                    {topSide === 'red' ? 'Quân Đỏ' : 'Quân Đen'}
                    {turn === topSide && !isGameOver
                      ? isAiThinking && gameMode === 'ai'
                        ? ' · Đang tính...'
                        : ' · Đến lượt'
                      : ''}
                  </p>
                </div>
              </div>
            </div>

            <CapturedTray
              capturedPieces={getCapturedForSide(topSide)}
              label="Đã ăn"
              advantage={getAdvantageForSide(topSide)}
              side={topSide}
            />
          </div>

          {/* Bottom Player Card + Captured Tray */}
          <div
            className="rounded-xl p-3.5 flex flex-col gap-2.5 transition-colors duration-200"
            style={{
              background:
                turn === bottomSide && !isGameOver
                  ? 'rgba(54, 29, 15, 0.88)'
                  : 'rgba(34, 18, 10, 0.74)',
              border:
                checkedSide === bottomSide
                  ? '1px solid rgba(220, 38, 38, 0.82)'
                  : turn === bottomSide && !isGameOver
                    ? '1px solid rgba(232, 186, 98, 0.65)'
                    : '1px solid rgba(196, 152, 88, 0.22)',
            }}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 shrink-0">
                  <ChessPiece
                    piece={{ id: `bot-av-${bottomSide}`, side: bottomSide, type: 'K' }}
                    size="badge"
                  />
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-[#f5e3c2] truncate">
                    {getPlayerLabel(bottomSide)}
                  </p>
                  <p className="text-[11px] text-[#cfa974]/85">
                    {bottomSide === 'red' ? 'Quân Đỏ' : 'Quân Đen'}
                    {turn === bottomSide && !isGameOver ? ' · Đến lượt' : ''}
                  </p>
                </div>
              </div>
            </div>

            <CapturedTray
              capturedPieces={getCapturedForSide(bottomSide)}
              label="Đã ăn"
              advantage={getAdvantageForSide(bottomSide)}
              side={bottomSide}
            />
          </div>
        </aside>

        {/* ================= MOBILE TOP PLAYER BAR ================= */}
        <div className="lg:hidden flex items-center justify-between gap-2 px-1">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-7 h-7 shrink-0">
              <ChessPiece
                piece={{ id: `m-top-${topSide}`, side: topSide, type: 'K' }}
                size="badge"
              />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[#f5e3c2] truncate">
                {getPlayerLabel(topSide)}
              </p>
              <p className="text-[11px] text-[#d6b27a]">
                {topSide === 'red' ? 'Đỏ' : 'Đen'}
                {turn === topSide && !isGameOver
                  ? isAiThinking
                    ? ' · Đang suy nghĩ...'
                    : ' · Đến lượt'
                  : ''}
              </p>
            </div>
          </div>

          <div className="text-xs font-medium text-[#f2dba9] whitespace-nowrap">
            {statusText}
          </div>
        </div>

        {/* ================= CENTER HERO: HIGH-DPI WOODEN BOARD ================= */}
        <section className="w-full flex flex-col items-center justify-center py-0.5 lg:py-2">
          <Board
            board={board}
            flipped={flipped}
            selectedPos={selectedPos}
            legalMoves={legalMovesForSelected}
            lastMove={lastMove}
            hintMove={hintMove}
            checkedSide={checkedSide}
            activeAnimation={activeAnimation}
            impactEffects={impactEffects}
            bannerAlert={bannerAlert}
            shaking={shaking}
            disabled={isAnimating || isAiThinking || !isHumanTurn || isGameOver}
            onSquareClick={handleSquareClick}
          />
        </section>

        {/* ================= MOBILE BOTTOM BAR & CONTROLS ================= */}
        <div className="lg:hidden flex flex-col gap-2.5 px-1 pb-3">
          <div className="grid grid-cols-2 gap-2">
            <CapturedTray
              capturedPieces={getCapturedForSide(bottomSide)}
              label={`${bottomSide === 'red' ? 'Đỏ' : 'Đen'} ăn`}
              advantage={getAdvantageForSide(bottomSide)}
              side={bottomSide}
              compact
            />
            <CapturedTray
              capturedPieces={getCapturedForSide(topSide)}
              label={`${topSide === 'red' ? 'Đỏ' : 'Đen'} ăn`}
              advantage={getAdvantageForSide(topSide)}
              side={topSide}
              compact
            />
          </div>

          {hintMove && hintMove.notation && (
            <div className="text-center text-xs text-[#a7f3d0] font-medium">
              Gợi ý: {hintMove.notation}
            </div>
          )}

          <div className="grid grid-cols-4 gap-2">
            <button
              type="button"
              onClick={() => handleNewGame()}
              className="h-11 rounded-lg flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium bg-[#a91c16] text-[#fff6dc] hover:bg-[#c0241d] active:scale-[0.98] transition-all whitespace-nowrap cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" />
              <span>Ván mới</span>
            </button>
            <button
              type="button"
              disabled={!canUndo}
              onClick={handleUndo}
              className="h-11 rounded-lg flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium bg-[#2e1a0f]/90 text-[#f0d8ad] border border-[#c49858]/30 hover:bg-[#3f2416] disabled:opacity-40 disabled:cursor-not-allowed active:scale-[0.98] transition-all whitespace-nowrap cursor-pointer"
            >
              <Undo2 className="w-4 h-4" />
              <span>Đi lại</span>
            </button>
            <button
              type="button"
              disabled={isAnimating}
              onClick={handleSwitchSide}
              className="h-11 rounded-lg flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium bg-[#2e1a0f]/90 text-[#f0d8ad] border border-[#c49858]/30 hover:bg-[#3f2416] disabled:opacity-40 active:scale-[0.98] transition-all whitespace-nowrap cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Đổi bên</span>
            </button>
            <button
              type="button"
              disabled={isAnimating || isAiThinking || !isHumanTurn || isGameOver || isHintLoading}
              onClick={handleHint}
              className="h-11 rounded-lg flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium bg-[#14433e]/90 text-[#d5f5ef] border border-[#2dd4bf]/30 hover:bg-[#19534d] disabled:opacity-40 disabled:cursor-not-allowed active:scale-[0.98] transition-all whitespace-nowrap cursor-pointer"
            >
              <Lightbulb className="w-4 h-4" />
              <span>Gợi ý</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => setMobileHistoryOpen((v) => !v)}
            className="w-full py-2 text-xs text-[#d6b788] flex items-center justify-center gap-1.5 border-t border-[#c49858]/20 cursor-pointer"
          >
            <ScrollText className="w-3.5 h-3.5" />
            <span>
              Biên bản ván cờ ({history.length} nước)
            </span>
          </button>

          {mobileHistoryOpen && (
            <div
              className="rounded-lg p-3 max-h-40 overflow-y-auto wooden-scroll text-xs"
              style={{
                background: 'rgba(26, 14, 8, 0.88)',
                border: '1px solid rgba(196, 152, 88, 0.25)',
              }}
            >
              {movePairs.length === 0 ? (
                <p className="text-[#b8976c]/70 text-center py-2">
                  Chưa có nước đi nào.
                </p>
              ) : (
                <div className="flex flex-col gap-1">
                  {movePairs.map((pair) => (
                    <div
                      key={pair.round}
                      className="grid grid-cols-[28px_1fr_1fr] gap-2 py-0.5 border-b border-[#c49858]/10 last:border-b-0"
                    >
                      <span className="text-[#a8865c] tabular-nums">{pair.round}.</span>
                      <span className="text-[#f39e98] truncate">{pair.red?.notation ?? ''}</span>
                      <span className="text-[#e8d5b5] truncate">{pair.black?.notation ?? ''}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* ================= RIGHT COLUMN (DESKTOP): STATUS, CONTROLS & MOVE HISTORY ================= */}
        <aside className="hidden lg:flex flex-col gap-4 h-[min(90vh,700px)]">
          {/* Turn Status Card */}
          <div
            className="rounded-xl p-4 flex flex-col gap-1.5"
            style={{
              background:
                checkedSide === turn && !isGameOver
                  ? 'rgba(92, 18, 16, 0.84)'
                  : 'rgba(34, 18, 10, 0.82)',
              border:
                checkedSide === turn && !isGameOver
                  ? '1px solid rgba(239, 68, 68, 0.72)'
                  : '1px solid rgba(196, 152, 88, 0.28)',
              boxShadow: '0 10px 26px rgba(0, 0, 0, 0.36)',
            }}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-medium text-[#cfa974]">
                Trạng thái
              </span>
              <span className="text-[11px] tabular-nums text-[#e6c788]">
                Nước {Math.ceil(history.length / 2) + (isGameOver ? 0 : 1)}
              </span>
            </div>
            <p className="text-lg font-bold text-[#fff3d6] leading-snug">
              {statusText}
            </p>
            {hintMove && hintMove.notation && (
              <p className="text-xs text-[#7be0cf] mt-0.5">
                Gợi ý: {hintMove.notation}
              </p>
            )}
          </div>

          {/* Primary Game Controls */}
          <div
            className="rounded-xl p-3.5 flex flex-col gap-2"
            style={{
              background: 'rgba(34, 18, 10, 0.78)',
              border: '1px solid rgba(196, 152, 88, 0.28)',
              boxShadow: '0 10px 26px rgba(0, 0, 0, 0.36)',
            }}
          >
            <button
              type="button"
              onClick={() => handleNewGame()}
              className="w-full py-2.5 px-4 rounded-lg flex items-center justify-center gap-2 text-sm font-semibold bg-[#a91c16] text-[#fff6dc] hover:bg-[#c0241d] active:scale-[0.98] transition-all whitespace-nowrap cursor-pointer shadow-sm"
            >
              <RefreshCw className="w-4 h-4" />
              <span>Ván mới</span>
            </button>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={!canUndo}
                onClick={handleUndo}
                className="py-2 px-3 rounded-lg flex items-center justify-center gap-1.5 text-xs font-medium bg-[#29160c] text-[#f0d8ad] border border-[#c49858]/28 hover:bg-[#3a2013] disabled:opacity-40 disabled:cursor-not-allowed active:scale-[0.98] transition-all whitespace-nowrap cursor-pointer"
              >
                <Undo2 className="w-3.5 h-3.5" />
                <span>Đi lại</span>
              </button>
              <button
                type="button"
                disabled={isAnimating}
                onClick={handleSwitchSide}
                className="py-2 px-3 rounded-lg flex items-center justify-center gap-1.5 text-xs font-medium bg-[#29160c] text-[#f0d8ad] border border-[#c49858]/28 hover:bg-[#3a2013] disabled:opacity-40 active:scale-[0.98] transition-all whitespace-nowrap cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Đổi bên</span>
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={isAnimating || isAiThinking || !isHumanTurn || isGameOver || isHintLoading}
                onClick={handleHint}
                className="py-2 px-3 rounded-lg flex items-center justify-center gap-1.5 text-xs font-medium bg-[#14433e] text-[#d5f5ef] border border-[#2dd4bf]/28 hover:bg-[#19534d] disabled:opacity-40 disabled:cursor-not-allowed active:scale-[0.98] transition-all whitespace-nowrap cursor-pointer"
              >
                <Lightbulb className="w-3.5 h-3.5" />
                <span>{isHintLoading ? 'Đang tìm...' : 'Gợi ý'}</span>
              </button>
              <button
                type="button"
                onClick={handleToggleMute}
                className="py-2 px-3 rounded-lg flex items-center justify-center gap-1.5 text-xs font-medium bg-[#29160c] text-[#f0d8ad] border border-[#c49858]/28 hover:bg-[#3a2013] active:scale-[0.98] transition-all whitespace-nowrap cursor-pointer"
              >
                {muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
                <span>{muted ? 'Tắt tiếng' : 'Âm thanh'}</span>
              </button>
            </div>

            <PWAInstallButton />
          </div>

          {/* Vietnamese Move History Log */}
          <div
            className="rounded-xl p-3.5 flex-1 min-h-0 flex flex-col"
            style={{
              background: 'rgba(34, 18, 10, 0.78)',
              border: '1px solid rgba(196, 152, 88, 0.28)',
              boxShadow: '0 10px 26px rgba(0, 0, 0, 0.36)',
            }}
          >
            <div className="flex items-center justify-between gap-2 pb-2 mb-2 border-b border-[#c49858]/20">
              <span className="text-xs font-semibold text-[#ecd3a5]">
                Biên bản ván cờ
              </span>
              <span className="text-[11px] tabular-nums text-[#c4a272]">
                {history.length} nước
              </span>
            </div>

            <div
              ref={historyScrollRef}
              className="flex-1 overflow-y-auto wooden-scroll pr-1 text-xs"
            >
              {movePairs.length === 0 ? (
                <p className="text-[#b8976c]/65 text-center py-8 leading-relaxed">
                  Quân Đỏ đi trước.
                  <br />
                  Chọn một quân để bắt đầu.
                </p>
              ) : (
                <div className="flex flex-col gap-1">
                  <div className="grid grid-cols-[24px_1fr_1fr] gap-1.5 pb-1 text-[10px] font-medium text-[#b59369]">
                    <span>#</span>
                    <span>Đỏ</span>
                    <span>Đen</span>
                  </div>
                  {movePairs.map((pair) => (
                    <div
                      key={pair.round}
                      className="grid grid-cols-[24px_1fr_1fr] gap-1.5 py-1 border-b border-[#c49858]/10 last:border-b-0 tabular-nums"
                    >
                      <span className="text-[#a8865c]">{pair.round}.</span>
                      <span className="text-[#f5a39c] truncate" title={pair.red?.notation}>
                        {pair.red?.notation ?? ''}
                        {pair.red?.givesCheck ? ' +' : ''}
                      </span>
                      <span className="text-[#ebdcc1] truncate" title={pair.black?.notation}>
                        {pair.black?.notation ?? ''}
                        {pair.black?.givesCheck ? ' +' : ''}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Quiet Offline Score Record (vs AI) */}
          <div className="flex items-center justify-center gap-2 text-[11px] text-[#cfa974]/85 tabular-nums pt-0.5">
            <span>Thắng {stats.aiWins}</span>
            <span aria-hidden="true">·</span>
            <span>Thua {stats.aiLosses}</span>
            <span aria-hidden="true">·</span>
            <span>Hòa {stats.aiDraws}</span>
          </div>
        </aside>
      </main>

      {/* ================= END OF GAME MODAL ================= */}
      {showEndModal && outcome.status !== 'playing' && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          style={{
            backgroundColor: 'rgba(14, 7, 3, 0.72)',
            backdropFilter: 'blur(4px)',
          }}
        >
          <div
            className="relative w-full max-w-sm rounded-2xl p-6 text-center animate-modal-in"
            style={{
              background:
                'linear-gradient(165deg, #3c2113 0%, #26140a 100%)',
              border: '1px solid rgba(218, 174, 96, 0.5)',
              boxShadow: '0 24px 60px rgba(0, 0, 0, 0.72)',
            }}
          >
            <button
              type="button"
              onClick={() => setShowEndModal(false)}
              aria-label="Đóng thông báo"
              className="absolute top-3.5 right-3.5 w-8 h-8 rounded-lg flex items-center justify-center text-[#d2b487] hover:bg-[#4e2d1a] transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="w-16 h-16 mx-auto mb-3.5">
              <ChessPiece
                piece={{
                  id: 'modal-winner',
                  side: outcome.winner ?? 'red',
                  type: 'K',
                }}
                size="badge"
              />
            </div>

            <h2
              className="text-2xl font-bold text-[#f8e4bc] tracking-wide"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              {outcome.status === 'checkmate'
                ? 'Chiếu Bí!'
                : outcome.status === 'stalemate'
                  ? 'Hết Nước Đi!'
                  : 'Hòa Cờ'}
            </h2>

            <p className="text-sm text-[#e0c69a] mt-2 leading-relaxed">
              {outcome.reason}
            </p>

            <div className="flex items-center justify-center gap-2 text-xs text-[#c7a26f] mt-3 tabular-nums">
              <span>Tổng cộng {history.length} nước</span>
              <span aria-hidden="true">·</span>
              <span>
                {gameMode === 'ai'
                  ? `Máy ${DIFFICULTY_LABELS[difficulty]}`
                  : '2 Người chơi'}
              </span>
            </div>

            <div className="mt-6 flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => setShowEndModal(false)}
                className="flex-1 py-2.5 px-4 rounded-lg text-sm font-medium bg-[#2d190e] text-[#f0d8ad] border border-[#c49858]/32 hover:bg-[#3f2314] transition-colors whitespace-nowrap cursor-pointer"
              >
                Xem bàn cờ
              </button>
              <button
                type="button"
                onClick={() => handleNewGame()}
                className="flex-1 py-2.5 px-4 rounded-lg text-sm font-semibold bg-[#a91c16] text-[#fff6dc] hover:bg-[#c0241d] transition-colors whitespace-nowrap cursor-pointer shadow-sm"
              >
                Ván mới
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
