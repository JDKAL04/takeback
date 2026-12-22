/**
 * How good a position is for the side to move, in hundredths of a pawn.
 *
 * Every term has a value for the middle game and one for the end game. The two are mixed by how many pieces are left,
 * because a king should hide in one and walk to the centre in the other.
 */
import { BISHOP, BLACK, KING, KNIGHT, PAWN, QUEEN, ROOK, WALL, WHITE, fileOf, rankOf, square, type Position } from './position.ts';

export const VALUE = [0, 100, 325, 335, 500, 975, 0];
const END_VALUE = [0, 125, 300, 320, 540, 960, 0];
/** How much each piece counts towards "this is still the middle game". */
const WEIGHT = [0, 0, 1, 1, 2, 4, 0];
const FULL_WEIGHT = 24;

const PASSED_MIDDLE = [0, 5, 8, 15, 30, 55, 90, 0];
const PASSED_END = [0, 12, 18, 35, 65, 115, 180, 0];

/** Value of a piece on a square, seen from its own side (rank 0 is its back row). */
function placement(kind: number, file: number, rank: number): [number, number] {
  const centre = Math.abs(file - 3.5) + Math.abs(rank - 3.5) - 1; // 0 in the middle, 6 in a corner
  const middleFile = Math.min(file, 7 - file); // 0 at the edge, 3 for d and e
  switch (kind) {
    case PAWN: {
      const push = [0, 0, 4, 12, 20, 35, 60, 0][rank];
      const heldBack = rank === 1 && middleFile === 3 ? -18 : 0;
      return [push + (rank >= 2 && rank <= 4 ? middleFile * 5 : 0) + heldBack, rank * 9];
    }
    case KNIGHT:
      return [18 - centre * 9 - (rank === 0 ? 8 : 0), 12 - centre * 8];
    case BISHOP:
      return [12 - centre * 4 - (rank === 0 ? 10 : 0), 8 - centre * 3];
    case ROOK:
      return [(rank === 6 ? 18 : 0) + middleFile * 3, rank === 6 ? 14 : 4];
    case QUEEN:
      return [4 - centre * 2 - (rank === 0 ? 0 : rank < 3 ? 4 : 0), 14 - centre * 5];
    default:
      return [(rank === 0 ? 18 : -22 * rank) + (3 - middleFile) * 10 - (rank === 0 && file === 4 ? 6 : 0), 24 - centre * 11];
  }
}

/** Piece plus square values for a board of `size`. A smaller board is scored as if stretched to 8 by 8. */
const TABLES = new Map<number, [Int16Array, Int16Array]>();
function tablesFor(size: number) {
  let found = TABLES.get(size);
  if (found) return found;
  const middleTable = new Int16Array(16 * 128);
  const endTable = new Int16Array(16 * 128);
  const stretch = (n: number) => Math.round((n * 7) / (size - 1));
  for (let kind = PAWN; kind <= KING; kind++) {
    for (let file = 0; file < size; file++) {
      for (let rank = 0; rank < size; rank++) {
        const [middle, end] = placement(kind, stretch(file), stretch(rank));
        const white = kind * 128 + square(file, rank);
        const black = (kind + 8) * 128 + square(file, size - 1 - rank);
        middleTable[white] = middleTable[black] = VALUE[kind] + middle;
        endTable[white] = endTable[black] = END_VALUE[kind] + end;
      }
    }
  }
  found = [middleTable, endTable];
  TABLES.set(size, found);
  return found;
}
/** What an extra power adds to a piece (see POWER_STEPS in position.ts). */
const POWER_VALUE = [0, 30, 130, 110, 90, 220, 60];

const KNIGHT_STEPS = [33, 31, 18, 14, -14, -18, -31, -33];
const DIAGONALS = [17, 15, -15, -17];
const STRAIGHTS = [16, 1, -1, -16];

/** Changes a personality makes to the scoring. See STYLES in player.ts. */
export const tilt = {
  knight: 0,
  bishop: 0,
  /** This side wants to keep pieces on the board while it is behind: -1 for neither. */
  keeper: -1,
  /** The side the next four belong to: -1 for neither. */
  side: -1,
  /** Bonus for each row its pawns have gone forward. */
  push: 0,
  /** Bonus for each of its pieces close to the other king. */
  hunt: 0,
  /** Bonus for each row its king has walked forward. */
  walk: 0,
  /** How much more its own king's shelter counts. */
  caution: 0,
  /** Material counts this many tenths more, for both sides. */
  greed: 0,
};

const pawnsOn = [new Int8Array(10), new Int8Array(10)]; // per file, with an empty file on both sides
const front = [new Int8Array(10), new Int8Array(10)];   // the pawn furthest back on each file, from its own side
const pieces = new Int16Array(32);

export function evaluate(position: Position): number {
  const { board, kings, powers, size } = position;
  const [MIDDLE, END] = tablesFor(size);
  const top = size - 1;
  const stretch = size === 8 ? (n: number) => n : (n: number) => Math.round((n * 7) / top);
  let middle = 0;
  let end = 0;
  let weight = 0;
  let count = 0;
  let material = 0;
  const bishops = [0, 0];
  for (const side of [WHITE, BLACK]) {
    pawnsOn[side].fill(0);
    front[side].fill(9);
  }
  for (let sq = 0; sq < 128; sq = (sq + 9) & ~8) {
    const piece = board[sq];
    if (!piece || piece === WALL) continue;
    pieces[count++] = sq;
    const side = piece >> 3;
    const kind = piece & 7;
    const sign = side === WHITE ? 1 : -1;
    middle += sign * MIDDLE[piece * 128 + sq];
    end += sign * END[piece * 128 + sq];
    weight += WEIGHT[kind];
    material += sign * VALUE[kind];
    const liking = (kind === KNIGHT ? tilt.knight : kind === BISHOP ? tilt.bishop : 0) + (powers[side] & (1 << kind) ? POWER_VALUE[kind] : 0);
    middle += sign * liking;
    end += sign * liking;
    if (kind === BISHOP) bishops[side]++;
    if (kind === PAWN) {
      const file = fileOf(sq) + 1;
      pawnsOn[side][file]++;
      front[side][file] = Math.min(front[side][file], side === WHITE ? rankOf(sq) : top - rankOf(sq));
    }
  }

  for (let i = 0; i < count; i++) {
    const sq = pieces[i];
    const piece = board[sq];
    const side = piece >> 3;
    const other = side ^ 1;
    const kind = piece & 7;
    const sign = side === WHITE ? 1 : -1;
    const file = fileOf(sq) + 1;
    const rank = side === WHITE ? rankOf(sq) : top - rankOf(sq);
    if (side === tilt.side) {
      const forward = kind === PAWN ? tilt.push : kind === KING ? tilt.walk : 0;
      middle += sign * forward * stretch(rank);
      end += sign * forward * stretch(rank);
      if (kind !== PAWN && kind !== KING && tilt.hunt && kings[other] >= 0) {
        const near = Math.max(Math.abs(fileOf(sq) - fileOf(kings[other])), Math.abs(rankOf(sq) - rankOf(kings[other])));
        middle += sign * tilt.hunt * Math.max(0, 4 - near);
      }
    }
    if (kind === PAWN) {
      if (pawnsOn[side][file] > 1) {
        middle -= sign * 7;
        end -= sign * 14;
      }
      if (!pawnsOn[side][file - 1] && !pawnsOn[side][file + 1]) {
        middle -= sign * 12;
        end -= sign * 10;
      }
      // Passed: no enemy pawn ahead on this file or the next ones. An enemy pawn's rank, seen from here, is top minus its own.
      if ([file - 1, file, file + 1].every((f) => !pawnsOn[other][f] || top - front[other][f] <= rank)) {
        middle += sign * PASSED_MIDDLE[stretch(rank)];
        end += sign * PASSED_END[stretch(rank)];
      }
    } else if (kind === ROOK) {
      if (!pawnsOn[side][file]) {
        const bonus = pawnsOn[other][file] ? 10 : 22;
        middle += sign * bonus;
        end += sign * (bonus >> 1);
      }
      const free = reach(board, sq, STRAIGHTS, true);
      middle += sign * 2 * (free - 6);
      end += sign * 4 * (free - 6);
    } else if (kind === BISHOP) {
      const free = reach(board, sq, DIAGONALS, true);
      middle += sign * 4 * (free - 5);
      end += sign * 4 * (free - 5);
    } else if (kind === KNIGHT) {
      const free = reach(board, sq, KNIGHT_STEPS, false);
      middle += sign * 3 * (free - 4);
      end += sign * 3 * (free - 4);
    } else if (kind === QUEEN) {
      const free = reach(board, sq, DIAGONALS, true) + reach(board, sq, STRAIGHTS, true);
      middle += sign * (free - 12);
      end += sign * 2 * (free - 12);
    }
  }

  for (const side of [WHITE, BLACK]) {
    const sign = side === WHITE ? 1 : -1;
    if (bishops[side] >= 2) {
      middle += sign * 25;
      end += sign * 45;
    }
    middle += sign * shelter(board, kings[side], side) * (side === tilt.side ? 1 + tilt.caution : 1);
  }

  const mix = Math.min(weight, FULL_WEIGHT);
  let score = Math.trunc((middle * mix + end * (FULL_WEIGHT - mix)) / FULL_WEIGHT);
  score += Math.trunc((material * tilt.greed) / 10);
  if (tilt.keeper >= 0) {
    const sign = tilt.keeper === WHITE ? 1 : -1;
    if (sign * material < -50) score += sign * weight * 8; // every piece still on the board is worth more to it
  }
  return (position.turn === WHITE ? score : -score) + 10;
}

/** How many squares a piece can go to, counting captures and own pieces it protects as one each. */
function reach(board: Uint8Array, sq: number, steps: number[], slides: boolean) {
  let free = 0;
  for (let i = 0; i < steps.length; i++) {
    let at = sq + steps[i];
    while (!(at & 0x88)) {
      if (board[at]) {
        if (board[at] !== WALL && board[at] >> 3 !== board[sq] >> 3) free++;
        break;
      }
      free++;
      if (!slides) break;
      at += steps[i];
    }
  }
  return free;
}

/** Pawns in front of a king that stayed home are worth something. Open files next to it cost something. */
function shelter(board: Uint8Array, king: number, side: number) {
  if (king < 0) return 0;
  const forward = side === WHITE ? 16 : -16;
  const pawn = PAWN | (side << 3);
  let score = 0;
  for (const step of [-1, 0, 1]) {
    const near = king + forward + step;
    if (near & 0x88) continue;
    const far = near + forward;
    if (board[near] === pawn) score += 10;
    else if (!(far & 0x88) && board[far] === pawn) score += 5;
    else score -= 12;
  }
  return score;
}
