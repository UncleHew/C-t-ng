import {
  BOARD_COLS,
  BOARD_ROWS,
  type Board,
  type Difficulty,
  type Move,
  type PieceType,
  type Side,
} from './types';
import {
  applyMoveMutating,
  getAllLegalMoves,
  isInCheck,
  oppositeSide,
  undoMoveMutating,
} from './xiangqi';

// Material values tuned for classical Xiangqi
const PIECE_VALUE: Record<PieceType, number> = {
  K: 100000,
  R: 900,
  C: 460,
  H: 410,
  E: 210,
  A: 210,
  P: 100,
};

// Piece-square tables from Red's perspective (row 0 = top enemy base, row 9 = bottom Red base)
const PST_RED: Record<PieceType, number[][]> = {
  K: [
    [0, 0, 0, 0, 0, 0, 0, 0, 0],
    [0, 0, 0, 0, 0, 0, 0, 0, 0],
    [0, 0, 0, 0, 0, 0, 0, 0, 0],
    [0, 0, 0, 0, 0, 0, 0, 0, 0],
    [0, 0, 0, 0, 0, 0, 0, 0, 0],
    [0, 0, 0, 0, 0, 0, 0, 0, 0],
    [0, 0, 0, 0, 0, 0, 0, 0, 0],
    [0, 0, 0, -2, -4, -2, 0, 0, 0],
    [0, 0, 0, 4, 8, 4, 0, 0, 0],
    [0, 0, 0, 10, 18, 10, 0, 0, 0],
  ],
  A: [
    [0, 0, 0, 0, 0, 0, 0, 0, 0],
    [0, 0, 0, 0, 0, 0, 0, 0, 0],
    [0, 0, 0, 0, 0, 0, 0, 0, 0],
    [0, 0, 0, 0, 0, 0, 0, 0, 0],
    [0, 0, 0, 0, 0, 0, 0, 0, 0],
    [0, 0, 0, 0, 0, 0, 0, 0, 0],
    [0, 0, 0, 0, 0, 0, 0, 0, 0],
    [0, 0, 0, 14, 0, 14, 0, 0, 0],
    [0, 0, 0, 0, 26, 0, 0, 0, 0],
    [0, 0, 0, 16, 0, 16, 0, 0, 0],
  ],
  E: [
    [0, 0, 0, 0, 0, 0, 0, 0, 0],
    [0, 0, 0, 0, 0, 0, 0, 0, 0],
    [0, 0, 0, 0, 0, 0, 0, 0, 0],
    [0, 0, 0, 0, 0, 0, 0, 0, 0],
    [0, 0, 0, 0, 0, 0, 0, 0, 0],
    [0, 0, 14, 0, 0, 0, 14, 0, 0],
    [0, 0, 0, 0, 0, 0, 0, 0, 0],
    [8, 0, 0, 0, 28, 0, 0, 0, 8],
    [0, 0, 0, 0, 0, 0, 0, 0, 0],
    [0, 0, 18, 0, 0, 0, 18, 0, 0],
  ],
  H: [
    [4, 8, 16, 12, 4, 12, 16, 8, 4],
    [4, 10, 28, 16, 8, 16, 28, 10, 4],
    [12, 14, 24, 32, 22, 32, 24, 14, 12],
    [8, 24, 18, 24, 26, 24, 18, 24, 8],
    [6, 16, 22, 28, 20, 28, 22, 16, 6],
    [4, 12, 22, 16, 18, 16, 22, 12, 4],
    [2, 10, 16, 16, 14, 16, 16, 10, 2],
    [4, 6, 16, 14, 12, 14, 16, 6, 4],
    [0, 2, 8, 6, -4, 6, 8, 2, 0],
    [0, -4, 0, 0, 0, 0, 0, -4, 0],
  ],
  R: [
    [16, 20, 16, 24, 24, 24, 16, 20, 16],
    [20, 28, 26, 36, 34, 36, 26, 28, 20],
    [18, 22, 24, 32, 28, 32, 24, 22, 18],
    [14, 24, 22, 30, 30, 30, 22, 24, 14],
    [14, 24, 22, 28, 26, 28, 22, 24, 14],
    [12, 20, 18, 24, 24, 24, 18, 20, 12],
    [8, 14, 12, 16, 14, 16, 12, 14, 8],
    [6, 12, 10, 16, 12, 16, 10, 12, 6],
    [4, 10, 8, 14, 10, 14, 8, 10, 4],
    [-4, 14, 4, 16, 10, 16, 4, 14, -4],
  ],
  C: [
    [8, 8, 4, 12, 16, 12, 4, 8, 8],
    [6, 6, 4, 8, 10, 8, 4, 6, 6],
    [4, 4, 8, 10, 14, 10, 8, 4, 4],
    [0, 6, 6, 6, 10, 6, 6, 6, 0],
    [0, 4, 6, 6, 8, 6, 6, 4, 0],
    [2, 2, 0, 2, 4, 2, 0, 2, 2],
    [0, 2, 0, 0, 2, 0, 0, 2, 0],
    [4, 6, 6, 4, 22, 4, 6, 6, 4],
    [2, 4, 4, 2, 4, 2, 4, 4, 2],
    [2, 0, 2, 0, 0, 0, 2, 0, 2],
  ],
  P: [
    [6, 8, 12, 16, 18, 16, 12, 8, 6],
    [30, 46, 56, 72, 78, 72, 56, 46, 30],
    [26, 42, 52, 64, 70, 64, 52, 42, 26],
    [20, 32, 40, 50, 56, 50, 40, 32, 20],
    [12, 20, 28, 36, 40, 36, 28, 20, 12],
    [2, 0, 10, 0, 16, 0, 10, 0, 2],
    [0, 0, -2, 0, 8, 0, -2, 0, 0],
    [0, 0, 0, 0, 0, 0, 0, 0, 0],
    [0, 0, 0, 0, 0, 0, 0, 0, 0],
    [0, 0, 0, 0, 0, 0, 0, 0, 0],
  ],
};

function evaluateBoard(board: Board, sideToEvaluate: Side): number {
  let score = 0;

  for (let r = 0; r < BOARD_ROWS; r++) {
    for (let c = 0; c < BOARD_COLS; c++) {
      const p = board[r][c];
      if (!p) continue;

      const pstRow = p.side === 'red' ? r : 9 - r;
      const val = PIECE_VALUE[p.type] + PST_RED[p.type][pstRow][c];

      if (p.side === sideToEvaluate) {
        score += val;
      } else {
        score -= val;
      }
    }
  }

  return score;
}

function scoreMoveForOrdering(move: Move): number {
  let score = 0;
  if (move.captured) {
    // MVV-LVA: capture highest value piece with lowest value attacker
    score += 10000 + PIECE_VALUE[move.captured.type] * 10 - PIECE_VALUE[move.piece.type];
  }
  // Encourage moving forward and centralizing
  if (move.piece.type === 'R' || move.piece.type === 'C' || move.piece.type === 'H') {
    const centerDist = Math.abs(move.to.col - 4);
    score += (4 - centerDist) * 3;
  }
  if (move.piece.type === 'P') {
    const progress = move.piece.side === 'red' ? 9 - move.to.row : move.to.row;
    score += progress * 2;
  }
  return score;
}

function quiescence(
  board: Board,
  side: Side,
  alpha: number,
  beta: number,
  depthLeft: number,
  deadline: number,
): number {
  const standPat = evaluateBoard(board, side);
  if (depthLeft <= 0 || Date.now() > deadline) return standPat;

  if (standPat >= beta) return beta;
  if (standPat > alpha) alpha = standPat;

  const moves = getAllLegalMoves(board, side).filter((m) => m.captured);
  moves.sort((a, b) => scoreMoveForOrdering(b) - scoreMoveForOrdering(a));

  for (const move of moves) {
    const captured = applyMoveMutating(board, move);
    const score = -quiescence(board, oppositeSide(side), -beta, -alpha, depthLeft - 1, deadline);
    undoMoveMutating(board, move, captured);

    if (score >= beta) return beta;
    if (score > alpha) alpha = score;
  }

  return alpha;
}

const MATE_SCORE = 900000;

function negamax(
  board: Board,
  side: Side,
  depth: number,
  alpha: number,
  beta: number,
  ply: number,
  useQuiescence: boolean,
  deadline: number,
): number {
  if (Date.now() > deadline) {
    return evaluateBoard(board, side);
  }

  if (depth <= 0) {
    return useQuiescence
      ? quiescence(board, side, alpha, beta, 2, deadline)
      : evaluateBoard(board, side);
  }

  const moves = getAllLegalMoves(board, side);
  if (moves.length === 0) {
    // Both checkmate and stalemate are losses in Xiangqi
    return -MATE_SCORE + ply;
  }

  moves.sort((a, b) => scoreMoveForOrdering(b) - scoreMoveForOrdering(a));

  let best = -Infinity;

  for (const move of moves) {
    const captured = applyMoveMutating(board, move);
    // Small extension if opponent is placed in check on deep searches
    const score = -negamax(
      board,
      oppositeSide(side),
      depth - 1,
      -beta,
      -alpha,
      ply + 1,
      useQuiescence,
      deadline,
    );
    undoMoveMutating(board, move, captured);

    if (score > best) best = score;
    if (score > alpha) alpha = score;
    if (alpha >= beta) break;
  }

  return best;
}

export function findBestMove(
  board: Board,
  side: Side,
  difficulty: Difficulty,
  avoidKeys?: Set<string>,
): Move | null {
  const workBoard = board.map((r) => r.map((c) => (c ? { ...c } : null)));
  const legalMoves = getAllLegalMoves(workBoard, side);
  if (legalMoves.length === 0) return null;
  if (legalMoves.length === 1) return legalMoves[0];

  const config =
    difficulty === 'easy'
      ? { depth: 1, useQuiescence: false, timeLimitMs: 500, noise: 95 }
      : difficulty === 'medium'
        ? { depth: 2, useQuiescence: false, timeLimitMs: 1200, noise: 24 }
        : { depth: 3, useQuiescence: true, timeLimitMs: 2600, noise: 6 };

  const deadline = Date.now() + config.timeLimitMs;

  legalMoves.sort((a, b) => scoreMoveForOrdering(b) - scoreMoveForOrdering(a));

  const scoredMoves: { move: Move; score: number }[] = [];
  let alpha = -Infinity;
  const beta = Infinity;

  for (const move of legalMoves) {
    const captured = applyMoveMutating(workBoard, move);

    let penalty = 0;
    if (avoidKeys && avoidKeys.size > 0) {
      // Soft penalty against repeating the same board immediately
      let posSig = oppositeSide(side) === 'red' ? 'r:' : 'b:';
      for (let r = 0; r < BOARD_ROWS; r++) {
        let empty = 0;
        for (let c = 0; c < BOARD_COLS; c++) {
          const p = workBoard[r][c];
          if (!p) empty++;
          else {
            if (empty > 0) {
              posSig += empty;
              empty = 0;
            }
            posSig += p.side === 'red' ? p.type : p.type.toLowerCase();
          }
        }
        if (empty > 0) posSig += empty;
        if (r < BOARD_ROWS - 1) posSig += '/';
      }
      if (avoidKeys.has(posSig)) penalty = 180;
    }

    // Small check encouragement
    const checksOpponent = isInCheck(workBoard, oppositeSide(side)) ? 14 : 0;

    const rawScore = -negamax(
      workBoard,
      oppositeSide(side),
      config.depth - 1,
      -beta,
      -alpha,
      1,
      config.useQuiescence,
      deadline,
    );

    undoMoveMutating(workBoard, move, captured);

    const jitter = config.noise > 0 ? (Math.random() - 0.5) * config.noise : 0;
    const totalScore = rawScore + checksOpponent - penalty + jitter;
    scoredMoves.push({ move, score: totalScore });

    if (difficulty === 'hard' && totalScore > alpha) {
      alpha = totalScore;
    }
  }

  scoredMoves.sort((a, b) => b.score - a.score);

  if (difficulty === 'easy') {
    const topPool = scoredMoves.slice(0, Math.min(4, scoredMoves.length));
    return topPool[Math.floor(Math.random() * topPool.length)].move;
  }

  return scoredMoves[0].move;
}
