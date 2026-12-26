import {
  BOARD_COLS,
  BOARD_ROWS,
  type Board,
  type GameOutcome,
  type Move,
  type Piece,
  type PieceType,
  type Position,
  type Side,
  PIECE_NAMES_VI,
} from './types';

export function oppositeSide(side: Side): Side {
  return side === 'red' ? 'black' : 'red';
}

export function inBounds(row: number, col: number): boolean {
  return row >= 0 && row < BOARD_ROWS && col >= 0 && col < BOARD_COLS;
}

export function inPalace(row: number, col: number, side: Side): boolean {
  if (col < 3 || col > 5) return false;
  return side === 'red' ? row >= 7 && row <= 9 : row >= 0 && row <= 2;
}

export function hasCrossedRiver(row: number, side: Side): boolean {
  return side === 'red' ? row <= 4 : row >= 5;
}

export function createInitialBoard(): Board {
  const board: Board = Array.from({ length: BOARD_ROWS }, () =>
    Array.from({ length: BOARD_COLS }, () => null),
  );

  let seq = 1;
  const place = (row: number, col: number, side: Side, type: PieceType) => {
    board[row][col] = {
      id: `${side}-${type}-${seq++}`,
      side,
      type,
    };
  };

  // Black pieces (top, rows 0–3)
  const backRank: PieceType[] = ['R', 'H', 'E', 'A', 'K', 'A', 'E', 'H', 'R'];
  backRank.forEach((type, col) => place(0, col, 'black', type));
  place(2, 1, 'black', 'C');
  place(2, 7, 'black', 'C');
  [0, 2, 4, 6, 8].forEach((col) => place(3, col, 'black', 'P'));

  // Red pieces (bottom, rows 6–9)
  backRank.forEach((type, col) => place(9, col, 'red', type));
  place(7, 1, 'red', 'C');
  place(7, 7, 'red', 'C');
  [0, 2, 4, 6, 8].forEach((col) => place(6, col, 'red', 'P'));

  return board;
}

export function cloneBoard(board: Board): Board {
  return board.map((row) => row.map((cell) => (cell ? { ...cell } : null)));
}

export function findGeneral(board: Board, side: Side): Position | null {
  for (let r = 0; r < BOARD_ROWS; r++) {
    for (let c = 0; c < BOARD_COLS; c++) {
      const p = board[r][c];
      if (p && p.side === side && p.type === 'K') {
        return { row: r, col: c };
      }
    }
  }
  return null;
}

/**
 * Checks the Xiangqi "Lộ mặt Tướng" (Flying General) rule:
 * Returns true if the two generals are on the same file with zero pieces between them.
 */
export function areGeneralsFacing(board: Board): boolean {
  const redK = findGeneral(board, 'red');
  const blackK = findGeneral(board, 'black');
  if (!redK || !blackK) return false;
  if (redK.col !== blackK.col) return false;

  const minR = Math.min(redK.row, blackK.row);
  const maxR = Math.max(redK.row, blackK.row);
  for (let r = minR + 1; r < maxR; r++) {
    if (board[r][redK.col] !== null) return false;
  }
  return true;
}

/**
 * Generates pseudo-legal moves for a piece at (row, col).
 * Strictly enforces piece movement, palace, river, horse-leg, elephant-eye, and cannon-screen rules.
 * Does NOT filter out self-check or flying general.
 */
export function getPseudoLegalMovesForPiece(board: Board, row: number, col: number): Move[] {
  const piece = board[row][col];
  if (!piece) return [];

  const moves: Move[] = [];
  const side = piece.side;

  const pushIfValid = (tr: number, tc: number, isJump = false) => {
    if (!inBounds(tr, tc)) return;
    const target = board[tr][tc];
    if (target && target.side === side) return;
    moves.push({
      from: { row, col },
      to: { row: tr, col: tc },
      piece,
      captured: target,
      isJump,
    });
  };

  switch (piece.type) {
    case 'K': {
      const dirs = [
        [-1, 0],
        [1, 0],
        [0, -1],
        [0, 1],
      ];
      for (const [dr, dc] of dirs) {
        const nr = row + dr;
        const nc = col + dc;
        if (inPalace(nr, nc, side)) {
          pushIfValid(nr, nc, false);
        }
      }
      break;
    }

    case 'A': {
      const dirs = [
        [-1, -1],
        [-1, 1],
        [1, -1],
        [1, 1],
      ];
      for (const [dr, dc] of dirs) {
        const nr = row + dr;
        const nc = col + dc;
        if (inPalace(nr, nc, side)) {
          pushIfValid(nr, nc, false);
        }
      }
      break;
    }

    case 'E': {
      const deltas = [
        [-2, -2],
        [-2, 2],
        [2, -2],
        [2, 2],
      ];
      for (const [dr, dc] of deltas) {
        const nr = row + dr;
        const nc = col + dc;
        if (!inBounds(nr, nc)) continue;
        // Elephant cannot cross river
        if (side === 'red' && nr < 5) continue;
        if (side === 'black' && nr > 4) continue;
        // Check blocking eye ("Cản mắt tượng")
        const eyeR = row + dr / 2;
        const eyeC = col + dc / 2;
        if (board[eyeR][eyeC] !== null) continue;
        pushIfValid(nr, nc, true);
      }
      break;
    }

    case 'H': {
      // [legDr, legDc, destDr, destDc]
      const steps: [number, number, number, number][] = [
        [-1, 0, -2, -1],
        [-1, 0, -2, 1],
        [1, 0, 2, -1],
        [1, 0, 2, 1],
        [0, -1, -1, -2],
        [0, -1, 1, -2],
        [0, 1, -1, 2],
        [0, 1, 1, 2],
      ];
      for (const [legDr, legDc, dr, dc] of steps) {
        const lr = row + legDr;
        const lc = col + legDc;
        if (!inBounds(lr, lc)) continue;
        // Blocked horse leg ("Cản chân mã")
        if (board[lr][lc] !== null) continue;
        pushIfValid(row + dr, col + dc, true);
      }
      break;
    }

    case 'R': {
      const dirs = [
        [-1, 0],
        [1, 0],
        [0, -1],
        [0, 1],
      ];
      for (const [dr, dc] of dirs) {
        let nr = row + dr;
        let nc = col + dc;
        while (inBounds(nr, nc)) {
          const target = board[nr][nc];
          if (target === null) {
            moves.push({
              from: { row, col },
              to: { row: nr, col: nc },
              piece,
              captured: null,
              isJump: false,
            });
          } else {
            if (target.side !== side) {
              moves.push({
                from: { row, col },
                to: { row: nr, col: nc },
                piece,
                captured: target,
                isJump: false,
              });
            }
            break;
          }
          nr += dr;
          nc += dc;
        }
      }
      break;
    }

    case 'C': {
      const dirs = [
        [-1, 0],
        [1, 0],
        [0, -1],
        [0, 1],
      ];
      for (const [dr, dc] of dirs) {
        let nr = row + dr;
        let nc = col + dc;
        let jumped = false;
        while (inBounds(nr, nc)) {
          const target = board[nr][nc];
          if (!jumped) {
            if (target === null) {
              moves.push({
                from: { row, col },
                to: { row: nr, col: nc },
                piece,
                captured: null,
                isJump: false,
              });
            } else {
              // First obstacle becomes the cannon mount ("ngòi pháo")
              jumped = true;
            }
          } else {
            if (target !== null) {
              if (target.side !== side) {
                moves.push({
                  from: { row, col },
                  to: { row: nr, col: nc },
                  piece,
                  captured: target,
                  isJump: true,
                });
              }
              break;
            }
          }
          nr += dr;
          nc += dc;
        }
      }
      break;
    }

    case 'P': {
      const forward = side === 'red' ? -1 : 1;
      pushIfValid(row + forward, col, false);
      if (hasCrossedRiver(row, side)) {
        pushIfValid(row, col - 1, false);
        pushIfValid(row, col + 1, false);
      }
      break;
    }
  }

  return moves;
}

/**
 * Checks whether the given square (targetRow, targetCol) is attacked by any piece of `attackerSide`.
 * Optimized direct check without generating full move lists.
 */
export function isSquareAttacked(
  board: Board,
  targetRow: number,
  targetCol: number,
  attackerSide: Side,
): boolean {
  // 1. Orthogonal checks: Chariot (R), Cannon (C), or opposing General (K)
  const orthoDirs = [
    [-1, 0],
    [1, 0],
    [0, -1],
    [0, 1],
  ];
  for (const [dr, dc] of orthoDirs) {
    let r = targetRow + dr;
    let c = targetCol + dc;
    let blockers = 0;
    while (inBounds(r, c)) {
      const p = board[r][c];
      if (p !== null) {
        if (blockers === 0) {
          if (p.side === attackerSide) {
            if (p.type === 'R') return true;
            if (p.type === 'K' && r === targetRow + dr && c === targetCol + dc) return true;
            // Flying general check if target square holds the other general
            if (p.type === 'K' && dr !== 0 && c === targetCol) {
              const targetPiece = board[targetRow][targetCol];
              if (targetPiece && targetPiece.type === 'K' && targetPiece.side !== attackerSide) {
                return true;
              }
            }
          }
          blockers = 1;
        } else {
          if (p.side === attackerSide && p.type === 'C') return true;
          break;
        }
      }
      r += dr;
      c += dc;
    }
  }

  // 2. Horse checks (H) — check reverse L jumps with horse leg adjacent to the horse
  const horseChecks: [number, number, number, number][] = [
    [-2, -1, -1, -1],
    [-2, 1, -1, 1],
    [2, -1, 1, -1],
    [2, 1, 1, 1],
    [-1, -2, -1, -1],
    [1, -2, 1, -1],
    [-1, 2, -1, 1],
    [1, 2, 1, 1],
  ];
  for (const [hdr, hdc, legDr, legDc] of horseChecks) {
    const hr = targetRow + hdr;
    const hc = targetCol + hdc;
    if (!inBounds(hr, hc)) continue;
    const p = board[hr][hc];
    if (p && p.side === attackerSide && p.type === 'H') {
      const lr = targetRow + legDr;
      const lc = targetCol + legDc;
      if (board[lr][lc] === null) return true;
    }
  }

  // 3. Soldier (P) attacks
  // Attacker pushes forward: if attacker is red, attacks row - 1 (so red pawn sits at targetRow + 1)
  const pawnFromRow = attackerSide === 'red' ? targetRow + 1 : targetRow - 1;
  if (inBounds(pawnFromRow, targetCol)) {
    const p = board[pawnFromRow][targetCol];
    if (p && p.side === attackerSide && p.type === 'P') return true;
  }
  // Sideways pawn attack (only if the attacking pawn has crossed the river)
  for (const dc of [-1, 1]) {
    const pc = targetCol + dc;
    if (!inBounds(targetRow, pc)) continue;
    const p = board[targetRow][pc];
    if (p && p.side === attackerSide && p.type === 'P' && hasCrossedRiver(targetRow, attackerSide)) {
      return true;
    }
  }

  return false;
}

export function isInCheck(board: Board, side: Side): boolean {
  const gen = findGeneral(board, side);
  if (!gen) return false;
  if (areGeneralsFacing(board)) return true;
  return isSquareAttacked(board, gen.row, gen.col, oppositeSide(side));
}

export function applyMoveMutating(board: Board, move: Move): Piece | null {
  const captured = board[move.to.row][move.to.col];
  board[move.to.row][move.to.col] = board[move.from.row][move.from.col];
  board[move.from.row][move.from.col] = null;
  return captured;
}

export function undoMoveMutating(board: Board, move: Move, captured: Piece | null): void {
  board[move.from.row][move.from.col] = board[move.to.row][move.to.col];
  board[move.to.row][move.to.col] = captured;
}

export function applyMoveImmutable(board: Board, move: Move): Board {
  const next = cloneBoard(board);
  next[move.to.row][move.to.col] = next[move.from.row][move.from.col];
  next[move.from.row][move.from.col] = null;
  return next;
}

export function getLegalMovesForPiece(board: Board, row: number, col: number): Move[] {
  const piece = board[row][col];
  if (!piece) return [];

  const pseudo = getPseudoLegalMovesForPiece(board, row, col);
  const legal: Move[] = [];

  for (const move of pseudo) {
    const captured = applyMoveMutating(board, move);
    const illegal = isInCheck(board, piece.side);
    undoMoveMutating(board, move, captured);
    if (!illegal) {
      legal.push(move);
    }
  }

  return legal;
}

export function getAllLegalMoves(board: Board, side: Side): Move[] {
  const moves: Move[] = [];
  for (let r = 0; r < BOARD_ROWS; r++) {
    for (let c = 0; c < BOARD_COLS; c++) {
      const p = board[r][c];
      if (p && p.side === side) {
        const pieceMoves = getLegalMovesForPiece(board, r, c);
        for (const m of pieceMoves) moves.push(m);
      }
    }
  }
  return moves;
}

export function hasAnyLegalMove(board: Board, side: Side): boolean {
  for (let r = 0; r < BOARD_ROWS; r++) {
    for (let c = 0; c < BOARD_COLS; c++) {
      const p = board[r][c];
      if (p && p.side === side) {
        const pseudo = getPseudoLegalMovesForPiece(board, r, c);
        for (const move of pseudo) {
          const captured = applyMoveMutating(board, move);
          const illegal = isInCheck(board, side);
          undoMoveMutating(board, move, captured);
          if (!illegal) return true;
        }
      }
    }
  }
  return false;
}

/**
 * Generates a unique compact position key for threefold repetition detection.
 */
export function getPositionKey(board: Board, turn: Side): string {
  let key = turn === 'red' ? 'r:' : 'b:';
  for (let r = 0; r < BOARD_ROWS; r++) {
    let empty = 0;
    for (let c = 0; c < BOARD_COLS; c++) {
      const p = board[r][c];
      if (!p) {
        empty++;
      } else {
        if (empty > 0) {
          key += empty;
          empty = 0;
        }
        key += p.side === 'red' ? p.type : p.type.toLowerCase();
      }
    }
    if (empty > 0) key += empty;
    if (r < BOARD_ROWS - 1) key += '/';
  }
  return key;
}

/**
 * Formats a move in classic Vietnamese Xiangqi notation.
 * E.g. "Pháo 2 bình 5", "Mã 8 tiến 7", "Xe 1 thoái 2", "Binh 3 tiến 1".
 * Red counts files 1..9 from right to left; Black counts files 1..9 from left to right.
 */
export function formatMoveNotation(boardBefore: Board, move: Move): string {
  const { piece, from, to } = move;
  const side = piece.side;
  const name = PIECE_NAMES_VI[side][piece.type];

  const fileNum = (col: number) => (side === 'red' ? 9 - col : col + 1);
  const fromFile = fileNum(from.col);
  const toFile = fileNum(to.col);

  // Check for duplicate piece of same side/type on the same column
  const sameColRows: number[] = [];
  for (let r = 0; r < BOARD_ROWS; r++) {
    const p = boardBefore[r][from.col];
    if (p && p.side === side && p.type === piece.type) {
      sameColRows.push(r);
    }
  }

  let prefix = `${name} ${fromFile}`;
  if (sameColRows.length === 2 && piece.type !== 'P') {
    const isFront =
      side === 'red'
        ? from.row === Math.min(...sameColRows)
        : from.row === Math.max(...sameColRows);
    prefix = `${name} ${isFront ? 'trước' : 'sau'}`;
  } else if (sameColRows.length >= 2 && piece.type === 'P') {
    const sorted =
      side === 'red'
        ? [...sameColRows].sort((a, b) => a - b)
        : [...sameColRows].sort((a, b) => b - a);
    const idx = sorted.indexOf(from.row);
    if (sameColRows.length === 2) {
      prefix = `${name} ${idx === 0 ? 'trước' : 'sau'}`;
    } else {
      prefix = `${name} ${idx + 1} (c.${fromFile})`;
    }
  }

  if (from.row === to.row) {
    return `${prefix} bình ${toFile}`;
  }

  const movingForward = side === 'red' ? to.row < from.row : to.row > from.row;
  const verb = movingForward ? 'tiến' : 'thoái';

  // Orthogonal pieces (K, R, C, P) specify number of steps when moving straight
  if (piece.type === 'K' || piece.type === 'R' || piece.type === 'C' || piece.type === 'P') {
    const steps = Math.abs(to.row - from.row);
    return `${prefix} ${verb} ${steps}`;
  }

  // Diagonal / L-shaped pieces (A, E, H) specify destination file
  return `${prefix} ${verb} ${toFile}`;
}

export function evaluateGameOutcome(
  board: Board,
  turnToMove: Side,
  positionCounts: Map<string, number>,
  halfMoveClock: number,
): GameOutcome {
  const inCheck = isInCheck(board, turnToMove);
  const canMove = hasAnyLegalMove(board, turnToMove);

  if (!canMove) {
    const winner = oppositeSide(turnToMove);
    if (inCheck) {
      return {
        status: 'checkmate',
        winner,
        reason: `${winner === 'red' ? 'Bên Đỏ' : 'Bên Đen'} chiếu bí giành chiến thắng!`,
      };
    }
    // In Xiangqi rules, stalemate ("hết nước đi / bị vây khốn") is a loss for the side with no legal moves.
    return {
      status: 'stalemate',
      winner,
      reason: `${turnToMove === 'red' ? 'Bên Đỏ' : 'Bên Đen'} hết nước đi hợp lệ (bị khốn).`,
    };
  }

  const key = getPositionKey(board, turnToMove);
  if ((positionCounts.get(key) ?? 0) >= 3) {
    return {
      status: 'draw_repetition',
      winner: null,
      reason: 'Hòa cờ do lặp lại thế cờ 3 lần.',
    };
  }

  if (halfMoveClock >= 120) {
    return {
      status: 'draw_limit',
      winner: null,
      reason: 'Hòa cờ do 60 nước liên tiếp không ăn quân.',
    };
  }

  return {
    status: 'playing',
    winner: null,
    reason: '',
  };
}
