/**
 * Small boards and powers have no published move counts, so this compares the real rules with a second, slow and
 * simple version written only for this test. If both count the same positions, both are very likely right.
 */
import { describe, expect, it } from 'vitest';
import { BISHOP, KING, KNIGHT, PAWN, Position, QUEEN, ROOK, perft } from '../src/engine/position.ts';

type Board = (string | null)[][]; // [rank][file], uppercase is white
interface Slow { board: Board; white: boolean; ep: [number, number] | null; size: number; powers: [number, number] }

function read(fen: string, powers: [number, number]): Slow {
  const [rows, turn, , ep] = fen.split(' ');
  const lines = rows.split('/');
  const size = lines.length;
  const board: Board = Array.from({ length: size }, () => Array(size).fill(null));
  lines.forEach((line, i) => {
    let f = 0;
    for (const ch of line) {
      if (/\d/.test(ch)) f += Number(ch);
      else board[size - 1 - i][f++] = ch;
    }
  });
  return { board, white: turn === 'w', ep: ep && ep !== '-' ? [Number(ep[1]) - 1, ep.charCodeAt(0) - 97] : null, size, powers };
}

const KINDS: Record<string, number> = { p: PAWN, n: KNIGHT, b: BISHOP, r: ROOK, q: QUEEN, k: KING };
const KNIGHT_D = [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]];
const DIAG = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
const STRAIGHT = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const EXTRA: Record<number, number[][]> = { [KNIGHT]: [...DIAG, ...STRAIGHT], [BISHOP]: STRAIGHT, [ROOK]: DIAG, [QUEEN]: KNIGHT_D, [KING]: KNIGHT_D };

interface SlowMove { from: [number, number]; to: [number, number]; promo?: string; ep?: boolean; double?: boolean }

function slowPseudo(s: Slow): SlowMove[] {
  const out: SlowMove[] = [];
  const mine = (p: string | null) => p !== null && (p === p.toUpperCase()) === s.white;
  const theirs = (p: string | null) => p !== null && !mine(p);
  const inside = (r: number, f: number) => r >= 0 && f >= 0 && r < s.size && f < s.size;
  const power = s.powers[s.white ? 0 : 1];
  for (let r = 0; r < s.size; r++) {
    for (let f = 0; f < s.size; f++) {
      const p = s.board[r][f];
      if (!mine(p)) continue;
      const kind = KINDS[p!.toLowerCase()];
      const step = (dr: number, df: number, slide: boolean) => {
        for (let rr = r + dr, ff = f + df; inside(rr, ff); rr += dr, ff += df) {
          if (mine(s.board[rr][ff])) break;
          out.push({ from: [r, f], to: [rr, ff] });
          if (theirs(s.board[rr][ff]) || !slide) break;
        }
      };
      if (kind === PAWN) {
        const dir = s.white ? 1 : -1;
        const last = s.white ? s.size - 1 : 0;
        const push = (to: [number, number], extra: Partial<SlowMove> = {}) => {
          if (to[0] === last) for (const promo of 'qrbn') out.push({ from: [r, f], to, promo });
          else out.push({ from: [r, f], to, ...extra });
        };
        if (inside(r + dir, f) && !s.board[r + dir][f]) {
          push([r + dir, f]);
          const startRank = s.white ? 1 : s.size - 2;
          if (s.size >= 6 && r === startRank && !s.board[r + 2 * dir][f]) push([r + 2 * dir, f], { double: true });
        }
        for (const df of [-1, 1]) {
          if (!inside(r + dir, f + df)) continue;
          if (theirs(s.board[r + dir][f + df])) push([r + dir, f + df]);
          else if (s.ep && s.ep[0] === r + dir && s.ep[1] === f + df) push([r + dir, f + df], { ep: true });
        }
        if (power & (1 << PAWN)) for (const df of [-1, 1]) if (inside(r, f + df) && !s.board[r][f + df]) out.push({ from: [r, f], to: [r, f + df] });
        continue;
      }
      if (kind === KNIGHT) KNIGHT_D.forEach(([a, b]) => step(a, b, false));
      if (kind === BISHOP || kind === QUEEN) DIAG.forEach(([a, b]) => step(a, b, true));
      if (kind === ROOK || kind === QUEEN) STRAIGHT.forEach(([a, b]) => step(a, b, true));
      if (kind === KING) [...DIAG, ...STRAIGHT].forEach(([a, b]) => step(a, b, false));
      if (power & (1 << kind)) EXTRA[kind].forEach(([a, b]) => step(a, b, false));
    }
  }
  return out;
}

function play(s: Slow, m: SlowMove): Slow {
  const board = s.board.map((row) => [...row]);
  const piece = board[m.from[0]][m.from[1]]!;
  board[m.from[0]][m.from[1]] = null;
  if (m.ep) board[m.from[0]][m.to[1]] = null;
  board[m.to[0]][m.to[1]] = m.promo ? (s.white ? m.promo.toUpperCase() : m.promo) : piece;
  return { ...s, board, white: !s.white, ep: m.double ? [(m.from[0] + m.to[0]) / 2, m.from[1]] : null };
}

function kingTaken(s: Slow) {
  // After a move, the side to move could take the other king.
  return slowPseudo(s).some((m) => s.board[m.to[0]][m.to[1]]?.toLowerCase() === 'k');
}

function slowPerft(s: Slow, depth: number): number {
  if (depth === 0) return 1;
  let n = 0;
  for (const m of slowPseudo(s)) {
    const next = play(s, m);
    if (!kingTaken(next)) n += slowPerft(next, depth - 1);
  }
  return n;
}

const CASES: [string, [number, number]][] = [
  ['rnbqk/ppppp/5/PPPPP/RNBQK w - - 0 1', [0, 0]],
  ['rnbqk/ppppp/5/PPPPP/RNBQK w - - 0 1', [0b1111110, 0b0000100]],
  ['rnbqkr/pppppp/6/6/PPPPPP/RNBQKR w - - 0 1', [0, 0]],
  ['rnbqkr/pppppp/6/6/PPPPPP/RNBQKR w - - 0 1', [1 << PAWN | 1 << ROOK, 1 << QUEEN | 1 << KNIGHT]],
  ['k6/7/2p4/1P5/7/7/6K w - - 0 1', [1 << PAWN, 1 << PAWN]],
  ['4k2/1P5/7/7/7/5p1/K6 b - - 0 1', [1 << KING, 1 << BISHOP]],
  ['r3k1r/p1pp1pp/bn2pn1/2PP3/1p2P2/2N2Q1/R3K1R w - - 0 1', [1 << KNIGHT, 1 << KING]],
];

describe('small boards and powers', () => {
  it.each(CASES)('%s with powers %j: the same positions as the slow version', (fen, powers) => {
    const position = new Position(fen);
    position.powers[0] = powers[0];
    position.powers[1] = powers[1];
    expect(position.fen).toBe(fen);
    const slow = read(fen, powers);
    for (let depth = 1; depth <= 3; depth++) expect(perft(position, depth), `depth ${depth}`).toBe(slowPerft(slow, depth));
  });

  it('a pawn on a small board turns into a piece on the last row, and pieces never go off it', () => {
    const position = new Position('4k/1P3/5/5/K4 w - - 0 1');
    const promotions = position.moves().filter((m) => (m >> 14) & 7);
    expect(promotions).toHaveLength(4);
    const corner = new Position('k4/5/5/5/4K w - - 0 1');
    expect(corner.moves()).toHaveLength(3); // e1 king: d1, d2, e2
  });
});
