export type Side = 'red' | 'black';

export type PieceType = 'K' | 'A' | 'E' | 'H' | 'R' | 'C' | 'P';

export interface Piece {
  id: string;
  side: Side;
  type: PieceType;
}

export type Board = (Piece | null)[][];

export interface Position {
  row: number; // 0 (top / initial Black) to 9 (bottom / initial Red)
  col: number; // 0 (left) to 8 (right)
}

export interface Move {
  from: Position;
  to: Position;
  piece: Piece;
  captured?: Piece | null;
  isJump?: boolean; // Horse, Elephant, or Cannon capturing over screen
  notation?: string;
  givesCheck?: boolean;
}

export interface HistoryEntry {
  move: Move;
  boardBefore: Board;
  boardAfter: Board;
  turnAfter: Side;
  positionKey: string;
}

export type GameMode = 'ai' | 'pvp';

export type Difficulty = 'easy' | 'medium' | 'hard';

export type GameStatus =
  | 'playing'
  | 'checkmate'
  | 'stalemate'
  | 'draw_repetition'
  | 'draw_limit';

export interface GameOutcome {
  status: GameStatus;
  winner: Side | null;
  reason: string;
}

export interface ActiveAnimation {
  id: number;
  move: Move;
  startTime: number;
  duration: number;
  hitstop: number; // ms pause on capture impact
  isCapture: boolean;
}

export interface ImpactEffect {
  id: number;
  row: number;
  col: number;
  capturedPiece?: Piece | null;
  isCapture: boolean;
  isCheck: boolean;
  createdAt: number;
}

export interface BannerAlert {
  id: number;
  text: string;
  subtext?: string;
  kind: 'check' | 'checkmate' | 'stalemate';
}

export interface SavedStats {
  aiWins: number;
  aiLosses: number;
  aiDraws: number;
}

export const PIECE_CHARS: Record<Side, Record<PieceType, string>> = {
  red: {
    K: '帥',
    A: '仕',
    E: '相',
    H: '傌',
    R: '俥',
    C: '炮',
    P: '兵',
  },
  black: {
    K: '將',
    A: '士',
    E: '象',
    H: '馬',
    R: '車',
    C: '砲',
    P: '卒',
  },
};

export const PIECE_NAMES_VI: Record<Side, Record<PieceType, string>> = {
  red: {
    K: 'Tướng',
    A: 'Sĩ',
    E: 'Tượng',
    H: 'Mã',
    R: 'Xe',
    C: 'Pháo',
    P: 'Binh',
  },
  black: {
    K: 'Tướng',
    A: 'Sĩ',
    E: 'Tượng',
    H: 'Mã',
    R: 'Xe',
    C: 'Pháo',
    P: 'Tốt',
  },
};

export const PIECE_DISPLAY_VALUE: Record<PieceType, number> = {
  K: 0,
  R: 9,
  C: 4.5,
  H: 4,
  E: 2,
  A: 2,
  P: 1,
};

export const BOARD_ROWS = 10;
export const BOARD_COLS = 9;
