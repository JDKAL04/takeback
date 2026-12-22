/**
 * The rules of chess.
 *
 * The board is an array of 128 squares, 16 to a row, of which the left 8 are used. Stepping off any edge then lands on
 * an index with a bit of 0x88 set, so one test replaces four.
 *
 * Smaller boards (5 by 5 up to 8 by 8, for the run mode) use the bottom-left corner. The squares outside it hold WALL,
 * which belongs to neither side, so pieces stop in front of it and can never take it.
 */

export const WHITE = 0;
export const BLACK = 1;
export type Side = 0 | 1;

export const PAWN = 1;
export const KNIGHT = 2;
export const BISHOP = 3;
export const ROOK = 4;
export const QUEEN = 5;
export const KING = 6;

/** A piece on the board is its kind, plus 8 if it is black. 0 is an empty square, WALL is outside a small board. */
export const WALL = 16;
export const kindOf = (piece: number) => piece & 7;
export const sideOf = (piece: number) => (piece >> 3) as Side;

/** a1 is 0, h1 is 7, a2 is 16. */
export const square = (file: number, rank: number) => rank * 16 + file;
export const fileOf = (sq: number) => sq & 7;
export const rankOf = (sq: number) => sq >> 4;
export const squareName = (sq: number) => 'abcdefgh'[fileOf(sq)] + (rankOf(sq) + 1);
export const squareFrom = (name: string) => square(name.charCodeAt(0) - 97, Number(name[1]) - 1);

/** A move is one number: where from, where to, what a pawn becomes, and what is special about it. */
export type Move = number;
export const NO_MOVE: Move = 0;
const EN_PASSANT = 1;
const CASTLE = 2;
const DOUBLE_STEP = 3;
const pack = (from: number, to: number, promotion = 0, special = 0): Move => from | (to << 7) | (promotion << 14) | (special << 17);
export const from = (move: Move) => move & 127;
export const to = (move: Move) => (move >> 7) & 127;
export const promotionOf = (move: Move) => (move >> 14) & 7;
const specialOf = (move: Move) => move >> 17;
export const isEnPassant = (move: Move) => specialOf(move) === EN_PASSANT;
export const isCastle = (move: Move) => specialOf(move) === CASTLE;

const KNIGHT_STEPS = [33, 31, 18, 14, -14, -18, -31, -33];
const DIAGONALS = [17, 15, -15, -17];
const STRAIGHTS = [16, 1, -1, -16];
const ALL_WAYS = [...DIAGONALS, ...STRAIGHTS];
const STEPS = [[], [], KNIGHT_STEPS, DIAGONALS, STRAIGHTS, ALL_WAYS, ALL_WAYS];
const SLIDES = [false, false, false, true, true, true, false];

/**
 * Powers, for the run mode: each kind of piece can get one extra way to move, for one side. `powers[side]` has bit
 * (1 << kind) set for each kind that has it. The extra steps never slide. Pawns step sideways without taking.
 */
export const POWER_STEPS = [[], [1, -1], ALL_WAYS, STRAIGHTS, DIAGONALS, KNIGHT_STEPS, KNIGHT_STEPS];

/** Castling rights: 1 white king side, 2 white queen side, 4 black king side, 8 black queen side. */
const RIGHTS_LOST = new Uint8Array(128);
for (const [name, rights] of [['e1', 3], ['h1', 1], ['a1', 2], ['e8', 12], ['h8', 4], ['a8', 8]] as const) RIGHTS_LOST[squareFrom(name)] = rights;

/** Random numbers that together identify a position. A fixed seed keeps them the same in every run. */
let seed = 0x9e3779b9;
function random32() {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return (t ^ (t >>> 14)) | 0;
}
const randoms = (n: number) => Int32Array.from({ length: n }, random32);
const PIECE_LOW = randoms(16 * 128);
const PIECE_HIGH = randoms(16 * 128);
const CASTLING_LOW = randoms(16);
const CASTLING_HIGH = randoms(16);
const EP_LOW = randoms(8);
const EP_HIGH = randoms(8);
const TURN_LOW = random32();
const TURN_HIGH = random32();

interface Undo {
  move: Move;
  captured: number;
  castling: number;
  ep: number;
  quiet: number;
  low: number;
  high: number;
}

export const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const LETTERS = ' PNBRQK  pnbrqk';

export class Position {
  readonly board = new Uint8Array(128);
  turn: Side = WHITE;
  castling = 0;
  /** The square a pawn just skipped, or -1. */
  ep = -1;
  /** Half-moves since a capture or a pawn move. */
  quiet = 0;
  moveNumber = 1;
  /** Two 32-bit halves of the number that identifies this position. */
  low = 0;
  high = 0;
  readonly kings = [-1, -1];
  readonly past: Undo[] = [];
  /** Width and height of the board. A FEN with fewer rows makes a smaller board. */
  readonly size: number;
  readonly powers = [0, 0];

  constructor(fen = START) {
    const [rows, turn, castling, ep, quiet, moveNumber] = fen.trim().split(/\s+/);
    const lines = rows.split('/');
    this.size = lines.length;
    for (let sq = 0; sq < 128; sq++) if (!(sq & 0x88) && (fileOf(sq) >= this.size || rankOf(sq) >= this.size)) this.board[sq] = WALL;
    lines.forEach((row, i) => {
      let file = 0;
      for (const letter of row) {
        if (/\d/.test(letter)) file += Number(letter);
        else this.place(LETTERS.indexOf(letter), square(file++, this.size - 1 - i));
      }
    });
    this.turn = turn === 'b' ? BLACK : WHITE;
    if (this.turn === BLACK) this.flipTurnHash();
    this.castling = [...(castling ?? '-')].reduce((sum, letter) => sum | (({ K: 1, Q: 2, k: 4, q: 8 })[letter] ?? 0), 0);
    this.ep = ep && ep !== '-' ? squareFrom(ep) : -1;
    this.quiet = Number(quiet ?? 0);
    this.moveNumber = Number(moveNumber ?? 1);
    this.hashState();
  }

  get fen() {
    const rows = [];
    for (let rank = this.size - 1; rank >= 0; rank--) {
      let row = '';
      let empty = 0;
      for (let file = 0; file < this.size; file++) {
        const piece = this.board[square(file, rank)];
        if (!piece) empty++;
        else {
          row += (empty || '') + LETTERS[piece];
          empty = 0;
        }
      }
      rows.push(row + (empty || ''));
    }
    const rights = [...'KQkq'].filter((_, i) => this.castling & (1 << i)).join('') || '-';
    return `${rows.join('/')} ${this.turn === WHITE ? 'w' : 'b'} ${rights} ${this.ep < 0 ? '-' : squareName(this.ep)} ${this.quiet} ${this.moveNumber}`;
  }

  private place(piece: number, sq: number) {
    this.board[sq] = piece;
    this.low ^= PIECE_LOW[piece * 128 + sq];
    this.high ^= PIECE_HIGH[piece * 128 + sq];
    if (kindOf(piece) === KING) this.kings[sideOf(piece)] = sq;
  }

  private lift(sq: number) {
    const piece = this.board[sq];
    this.board[sq] = 0;
    this.low ^= PIECE_LOW[piece * 128 + sq];
    this.high ^= PIECE_HIGH[piece * 128 + sq];
    return piece;
  }

  private flipTurnHash() {
    this.low ^= TURN_LOW;
    this.high ^= TURN_HIGH;
  }

  /** Add the castling rights and en passant file to the hash, or take them out again. */
  private hashState() {
    this.low ^= CASTLING_LOW[this.castling];
    this.high ^= CASTLING_HIGH[this.castling];
    // Only counts if a pawn can really take, so that equal positions are seen as equal.
    if (this.ep >= 0 && this.pawnCanTake(this.ep)) {
      this.low ^= EP_LOW[fileOf(this.ep)];
      this.high ^= EP_HIGH[fileOf(this.ep)];
    }
  }

  /** Called while the side that could take en passant is the side to move. */
  private pawnCanTake(ep: number) {
    const pawn = this.turn === WHITE ? PAWN : PAWN + 8;
    const back = pawn === PAWN ? -16 : 16;
    return [back - 1, back + 1].some((step) => !((ep + step) & 0x88) && this.board[ep + step] === pawn);
  }

  /** Whether any piece of `by` attacks the square. */
  attacked(sq: number, by: Side) {
    const { board } = this;
    const colour = by << 3;
    const pawnStep = by === WHITE ? -16 : 16;
    if (!((sq + pawnStep - 1) & 0x88) && board[sq + pawnStep - 1] === (PAWN | colour)) return true;
    if (!((sq + pawnStep + 1) & 0x88) && board[sq + pawnStep + 1] === (PAWN | colour)) return true;
    for (let i = 0; i < 8; i++) {
      const at = sq + KNIGHT_STEPS[i];
      if (!(at & 0x88) && board[at] === (KNIGHT | colour)) return true;
    }
    for (let i = 0; i < 8; i++) {
      const step = ALL_WAYS[i];
      const slider = i < 4 ? BISHOP : ROOK;
      let at = sq + step;
      if (!(at & 0x88) && board[at] === (KING | colour)) return true;
      while (!(at & 0x88)) {
        const piece = board[at];
        if (piece) {
          if (piece === (slider | colour) || piece === (QUEEN | colour)) return true;
          break;
        }
        at += step;
      }
    }
    const powers = this.powers[by];
    if (powers) {
      for (let kind = KNIGHT; kind <= KING; kind++) {
        if (!(powers & (1 << kind))) continue;
        for (const step of POWER_STEPS[kind]) {
          const at = sq + step; // every power step has its opposite, so looking back from the square finds the attacker
          if (!(at & 0x88) && board[at] === (kind | colour)) return true;
        }
      }
    }
    return false;
  }

  inCheck(side: Side = this.turn) {
    return this.attacked(this.kings[side], (side ^ 1) as Side);
  }

  /** Every move the pieces can make, including ones that leave the king in check. */
  pseudoMoves(capturesOnly = false): Move[] {
    const moves: Move[] = [];
    const { board, turn } = this;
    const enemy = turn ^ 1;
    const forward = turn === WHITE ? 16 : -16;
    for (let sq = 0; sq < 128; sq = (sq + 9) & ~8) {
      const piece = board[sq];
      if (!piece || piece >> 3 !== turn) continue;
      const kind = piece & 7;
      if (kind === PAWN) {
        const start = this.size < 6 ? -1 : turn === WHITE ? 1 : this.size - 2; // no double step on the smallest boards
        const last = turn === WHITE ? this.size - 2 : 1;
        const rank = sq >> 4;
        const add = (target: number, special = 0) => {
          if (rank === last) for (let k = QUEEN; k >= KNIGHT; k--) moves.push(pack(sq, target, k));
          else moves.push(pack(sq, target, 0, special));
        };
        if (!board[sq + forward] && (!capturesOnly || rank === last)) {
          add(sq + forward);
          if (rank === start && !board[sq + 2 * forward] && !capturesOnly) add(sq + 2 * forward, DOUBLE_STEP);
        }
        for (const side of [forward - 1, forward + 1]) {
          const target = sq + side;
          if (target & 0x88) continue;
          if (board[target] && board[target] >> 3 === enemy) add(target);
          else if (target === this.ep) add(target, EN_PASSANT);
        }
        if (this.powers[turn] & (1 << PAWN) && !capturesOnly) {
          for (const step of POWER_STEPS[PAWN]) if (!((sq + step) & 0x88) && !board[sq + step]) moves.push(pack(sq, sq + step));
        }
        continue;
      }
      const steps = STEPS[kind];
      for (let i = 0; i < steps.length; i++) {
        let target = sq + steps[i];
        while (!(target & 0x88)) {
          const there = board[target];
          if (there) {
            if (there >> 3 === enemy) moves.push(pack(sq, target));
            break;
          }
          if (!capturesOnly) moves.push(pack(sq, target));
          if (!SLIDES[kind]) break;
          target += steps[i];
        }
      }
      if (this.powers[turn] & (1 << kind)) {
        for (const step of POWER_STEPS[kind]) {
          const target = sq + step;
          if (target & 0x88) continue;
          const there = board[target];
          if (there ? there >> 3 === enemy : !capturesOnly) moves.push(pack(sq, target));
        }
      }
      if (kind === KING && !capturesOnly) this.addCastling(sq, moves);
    }
    return moves;
  }

  private addCastling(king: number, moves: Move[]) {
    const { board, turn } = this;
    const mine = this.castling >> (turn * 2);
    if (!(mine & 3)) return;
    const enemy = (turn ^ 1) as Side;
    if (this.attacked(king, enemy)) return;
    if (mine & 1 && !board[king + 1] && !board[king + 2] && !this.attacked(king + 1, enemy)) moves.push(pack(king, king + 2, 0, CASTLE));
    if (mine & 2 && !board[king - 1] && !board[king - 2] && !board[king - 3] && !this.attacked(king - 1, enemy)) moves.push(pack(king, king - 2, 0, CASTLE));
  }

  /** Make a move from pseudoMoves(). Returns false, with nothing changed, if it leaves the king in check. */
  make(move: Move): boolean {
    const start = from(move);
    const end = to(move);
    const { turn } = this;
    const undo: Undo = { move, captured: 0, castling: this.castling, ep: this.ep, quiet: this.quiet, low: this.low, high: this.high };
    this.hashState();
    const victim = isEnPassant(move) ? end + (turn === WHITE ? -16 : 16) : end;
    if (this.board[victim]) undo.captured = this.lift(victim);
    const piece = this.lift(start);
    this.place(promotionOf(move) ? promotionOf(move) | (turn << 3) : piece, end);
    if (isCastle(move)) this.place(this.lift(end > start ? end + 1 : end - 2), end > start ? end - 1 : end + 1);
    this.castling &= ~(RIGHTS_LOST[start] | RIGHTS_LOST[end]);
    this.quiet = undo.captured || kindOf(piece) === PAWN ? 0 : this.quiet + 1;
    this.ep = specialOf(move) === DOUBLE_STEP ? (start + end) >> 1 : -1;
    this.turn = (turn ^ 1) as Side;
    if (turn === BLACK) this.moveNumber++;
    this.flipTurnHash();
    this.hashState();
    this.past.push(undo);
    if (this.inCheck(turn)) {
      this.unmake();
      return false;
    }
    return true;
  }

  unmake() {
    const undo = this.past.pop()!;
    const { move } = undo;
    const start = from(move);
    const end = to(move);
    this.turn = (this.turn ^ 1) as Side;
    if (this.turn === BLACK) this.moveNumber--;
    const piece = this.lift(end);
    this.place(promotionOf(move) ? PAWN | (this.turn << 3) : piece, start);
    if (isCastle(move)) this.place(this.lift(end > start ? end - 1 : end + 1), end > start ? end + 1 : end - 2);
    if (undo.captured) this.place(undo.captured, isEnPassant(move) ? end + (this.turn === WHITE ? -16 : 16) : end);
    this.castling = undo.castling;
    this.ep = undo.ep;
    this.quiet = undo.quiet;
    this.low = undo.low;
    this.high = undo.high;
  }

  /** Let the other side move twice. The search uses this to see whether a position is so good that even this is fine. */
  makeNull() {
    this.past.push({ move: NO_MOVE, captured: 0, castling: this.castling, ep: this.ep, quiet: this.quiet, low: this.low, high: this.high });
    this.hashState();
    this.ep = -1;
    this.turn = (this.turn ^ 1) as Side;
    this.quiet = 0; // positions on either side of a skipped turn must not count as repeated
    this.flipTurnHash();
    this.hashState();
  }

  unmakeNull() {
    const undo = this.past.pop()!;
    this.turn = (this.turn ^ 1) as Side;
    this.ep = undo.ep;
    this.quiet = undo.quiet;
    this.low = undo.low;
    this.high = undo.high;
  }

  moves(): Move[] {
    return this.pseudoMoves().filter((move) => {
      if (!this.make(move)) return false;
      this.unmake();
      return true;
    });
  }

  /** How often this position has been on the board, counting now. */
  timesSeen() {
    let times = 1;
    for (let back = 2; back <= this.quiet && back <= this.past.length; back += 2) {
      const old = this.past[this.past.length - back];
      if (old.low === this.low && old.high === this.high) times++;
    }
    return times;
  }

  /** Neither side has enough left to give checkmate in any way. */
  deadPosition() {
    let knights = 0;
    const bishopsOn = [0, 0];
    if (this.powers[0] || this.powers[1]) return false; // powered pieces may mate where plain ones can't
    for (let sq = 0; sq < 128; sq = (sq + 9) & ~8) {
      const kind = kindOf(this.board[sq]);
      if (kind === PAWN || kind === ROOK || kind === QUEEN) return false;
      if (kind === KNIGHT) knights++;
      if (kind === BISHOP) bishopsOn[(fileOf(sq) + rankOf(sq)) & 1]++;
    }
    const bishops = bishopsOn[0] + bishopsOn[1];
    return knights + bishops <= 1 || (knights === 0 && (bishopsOn[0] === 0 || bishopsOn[1] === 0));
  }

  result(): Result | null {
    if (!this.moves().length) return this.inCheck() ? { winner: (this.turn ^ 1) as Side, by: 'checkmate' } : { winner: null, by: 'stalemate' };
    if (this.deadPosition()) return { winner: null, by: 'not enough pieces' };
    if (this.timesSeen() >= 3) return { winner: null, by: 'threefold repetition' };
    if (this.quiet >= 100) return { winner: null, by: 'the fifty-move rule' };
    return null;
  }
}

export interface Result {
  winner: Side | null;
  by: 'checkmate' | 'stalemate' | 'not enough pieces' | 'threefold repetition' | 'the fifty-move rule';
}

/** Count every position that can be reached in `depth` half-moves. Known totals exist, so this proves the rules. */
export function perft(position: Position, depth: number): number {
  if (depth === 0) return 1;
  let count = 0;
  for (const move of position.pseudoMoves()) {
    if (!position.make(move)) continue;
    count += perft(position, depth - 1);
    position.unmake();
  }
  return count;
}
