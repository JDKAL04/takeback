/**
 * The computer player: looks ahead one level deeper at a time until its time is up, and keeps the best move so far.
 */
import { evaluate, VALUE } from './evaluate.ts';
import { KING, NO_MOVE, PAWN, QUEEN, from, isEnPassant, kindOf, promotionOf, to, type Move, type Position } from './position.ts';

export const MATE = 30_000;
const INFINITY = 32_000;
const MAX_PLY = 64;

/** Scores near MATE mean "mate in so many half-moves". */
export const isMateScore = (score: number) => Math.abs(score) > MATE - 500;

const EXACT = 1;
const AT_LEAST = 2;
const AT_MOST = 3;

/** Remembers positions that were already searched. The same position is often reached by different move orders. */
const SIZE = 1 << 20;
const keys = new Int32Array(SIZE);
const best = new Int32Array(SIZE);
const info = new Int32Array(SIZE); // score + 32768 in 16 bits, then depth in 8, then the kind of bound

const history = new Int32Array(16 * 128);
const killers = new Int32Array(MAX_PLY * 2);

export function forget() {
  keys.fill(0);
  best.fill(0);
  info.fill(0);
  history.fill(0);
}

export interface SearchLimits {
  /** Half-moves to look ahead. */
  depth?: number;
  /** Milliseconds. */
  time?: number;
  /** Stop after this many positions, which gives the same answer on every computer. */
  nodes?: number;
}

export interface SearchResult {
  move: Move;
  /** For the side to move, in hundredths of a pawn. */
  score: number;
  depth: number;
  nodes: number;
}

class OutOfTime extends Error {}

export function search(position: Position, limits: SearchLimits, only?: Move[]): SearchResult {
  const maxDepth = Math.min(limits.depth ?? MAX_PLY - 1, MAX_PLY - 1);
  const deadline = limits.time ? performance.now() + limits.time : Infinity;
  const maxNodes = limits.nodes ?? Infinity;
  let nodes = 0;
  killers.fill(0);
  for (let i = 0; i < history.length; i++) history[i] >>= 3;

  const depthAtStart = position.past.length;
  const rootMoves = only ?? position.moves();
  let result: SearchResult = { move: rootMoves[0] ?? NO_MOVE, score: 0, depth: 0, nodes: 0 };
  if (!rootMoves.length) return result;

  const countNode = () => {
    if ((++nodes & 1023) === 0 && performance.now() > deadline) throw new OutOfTime();
    if (nodes > maxNodes) throw new OutOfTime();
  };

  /** Only captures and promotions, so that the score is never taken in the middle of an exchange. */
  function settle(alpha: number, beta: number, ply: number): number {
    countNode();
    const checked = position.inCheck();
    let top = -INFINITY;
    if (!checked) {
      top = evaluate(position);
      if (top >= beta || ply >= MAX_PLY - 1) return top;
      if (top > alpha) alpha = top;
    } else if (ply >= MAX_PLY - 1) return evaluate(position);
    const moves = position.pseudoMoves(!checked);
    const scores = rate(position, moves, NO_MOVE, ply);
    let legal = 0;
    for (let i = 0; i < moves.length; i++) {
      const move = pickNext(moves, scores, i);
      if (!checked) {
        // Even winning this piece for nothing would not be enough.
        const gain = VALUE[kindOf(position.board[to(move)])] + (promotionOf(move) ? VALUE[QUEEN] : 0) + (isEnPassant(move) ? VALUE[PAWN] : 0);
        if (top + gain + 150 < alpha) continue;
      }
      if (!position.make(move)) continue;
      legal++;
      const score = -settle(-beta, -alpha, ply + 1);
      position.unmake();
      if (score > top) top = score;
      if (score > alpha) alpha = score;
      if (alpha >= beta) break;
    }
    return checked && !legal ? ply - MATE : top;
  }

  function look(depth: number, alpha: number, beta: number, ply: number, mayskip: boolean): number {
    if (position.quiet >= 100 || position.timesSeen() >= 2 || position.deadPosition()) {
      return position.quiet >= 100 && position.inCheck() && !position.moves().length ? ply - MATE : 0;
    }
    // A mate that was already found closer to the root can't be beaten.
    alpha = Math.max(alpha, ply - MATE);
    beta = Math.min(beta, MATE - ply - 1);
    if (alpha >= beta) return alpha;

    const checked = position.inCheck();
    if (checked) depth++;
    if (depth <= 0 || ply >= MAX_PLY - 1) return settle(alpha, beta, ply);
    countNode();

    const slot = position.low & (SIZE - 1);
    const known = keys[slot] === position.high && info[slot] !== 0;
    const remembered = known ? best[slot] : NO_MOVE;
    const narrow = beta - alpha === 1;
    if (known && narrow && ((info[slot] >> 16) & 255) >= depth) {
      const score = fromTable((info[slot] & 0xffff) - 32_768, ply);
      const bound = info[slot] >> 24;
      if (bound === EXACT || (bound === AT_LEAST && score >= beta) || (bound === AT_MOST && score <= alpha)) return score;
    }

    const now = checked ? -INFINITY : evaluate(position);
    if (narrow && !checked && !isMateScore(beta)) {
      if (depth <= 3 && now - 110 * depth >= beta) return now;
      // Skip a turn. If that is still too good, the position is. Not with only pawns, where having to move can be bad.
      if (mayskip && depth >= 3 && now >= beta && hasPieces(position)) {
        position.makeNull();
        const score = -look(depth - 3 - Math.trunc(depth / 5), -beta, -beta + 1, ply + 1, false);
        position.unmakeNull();
        if (score >= beta) return isMateScore(score) ? beta : score;
      }
    }

    const moves = position.pseudoMoves();
    const scores = rate(position, moves, remembered, ply);
    const start = alpha;
    let top = -INFINITY;
    let topMove = NO_MOVE;
    let legal = 0;
    for (let i = 0; i < moves.length; i++) {
      const move = pickNext(moves, scores, i);
      const quietMove = !position.board[to(move)] && !promotionOf(move) && !isEnPassant(move);
      const piece = position.board[from(move)];
      if (!position.make(move)) continue;
      legal++;
      const givesCheck = position.inCheck();
      if (narrow && quietMove && !checked && !givesCheck && legal > 1 && !isMateScore(alpha) && depth <= 4) {
        if (legal > 4 + depth * depth * 2 || (depth <= 3 && now + 90 + 110 * depth <= alpha)) {
          position.unmake();
          continue;
        }
      }
      let score: number;
      if (legal === 1) score = -look(depth - 1, -beta, -alpha, ply + 1, true);
      else {
        // Later moves are rarely best, so look at them less deeply, and again only if one surprises.
        let less = 0;
        if (depth >= 3 && legal > 3 && quietMove && !checked && !givesCheck) {
          less = Math.trunc(0.6 + (Math.log(depth) * Math.log(legal)) / 2.1);
          if (!narrow) less--;
          less = Math.max(0, Math.min(less, depth - 2));
        }
        score = -look(depth - 1 - less, -alpha - 1, -alpha, ply + 1, true);
        if (score > alpha && less) score = -look(depth - 1, -alpha - 1, -alpha, ply + 1, true);
        if (score > alpha && score < beta) score = -look(depth - 1, -beta, -alpha, ply + 1, true);
      }
      position.unmake();
      if (score > top) {
        top = score;
        topMove = move;
      }
      if (score > alpha) alpha = score;
      if (alpha >= beta) {
        if (quietMove) {
          if (killers[ply * 2] !== move) {
            killers[ply * 2 + 1] = killers[ply * 2];
            killers[ply * 2] = move;
          }
          const at = piece * 128 + to(move);
          history[at] += depth * depth;
          if (history[at] > 500_000) for (let k = 0; k < history.length; k++) history[k] >>= 1;
        }
        break;
      }
    }
    if (!legal) return checked ? ply - MATE : 0;
    keys[slot] = position.high;
    best[slot] = topMove;
    info[slot] = (toTable(top, ply) + 32_768) | (Math.min(depth, 255) << 16) | ((top >= beta ? AT_LEAST : top > start ? EXACT : AT_MOST) << 24);
    return top;
  }

  try {
    let order = [...rootMoves];
    for (let depth = 1; depth <= maxDepth; depth++) {
      let alpha = -INFINITY;
      const rated: [Move, number][] = [];
      for (const move of order) {
        position.make(move);
        let score = alpha === -INFINITY ? alpha : -look(depth - 1, -alpha - 1, -alpha, 1, true);
        if (alpha === -INFINITY || score > alpha) score = -look(depth - 1, -INFINITY, -alpha, 1, true);
        position.unmake();
        rated.push([move, score > alpha ? score : -INFINITY]);
        if (score > alpha) {
          alpha = score;
          // Good even if time runs out during this depth, because the best move of the last depth was looked at first.
          result = { move, score, depth, nodes };
        }
      }
      rated.sort((a, b) => b[1] - a[1]);
      order = rated.map(([move]) => move);
      if (rootMoves.length === 1 && depth >= 4 && limits.time) break;
      if (isMateScore(alpha) && depth > MATE - Math.abs(alpha)) break;
    }
  } catch (error) {
    if (!(error instanceof OutOfTime)) throw error;
    while (position.past.length > depthAtStart) position.past.at(-1)!.move === NO_MOVE ? position.unmakeNull() : position.unmake();
  }
  result.nodes = nodes;
  return result;
}

const toTable = (score: number, ply: number) => (isMateScore(score) ? score + Math.sign(score) * ply : score);
const fromTable = (score: number, ply: number) => (isMateScore(score) ? score - Math.sign(score) * ply : score);

function hasPieces(position: Position) {
  for (let sq = 0; sq < 128; sq = (sq + 9) & ~8) {
    const piece = position.board[sq];
    if (piece && piece >> 3 === position.turn && (piece & 7) !== PAWN && (piece & 7) !== KING) return true;
  }
  return false;
}

/** A guess at how good each move is. The better the order, the less has to be searched. */
function rate(position: Position, moves: Move[], remembered: Move, ply: number): Int32Array {
  const scores = new Int32Array(moves.length);
  for (let i = 0; i < moves.length; i++) {
    const move = moves[i];
    const victim = isEnPassant(move) ? PAWN : position.board[to(move)] & 7;
    const piece = position.board[from(move)];
    if (move === remembered) scores[i] = 2_000_000_000;
    else if (victim) scores[i] = 1_000_000_000 + victim * 100 - (piece & 7) + promotionOf(move) * 50;
    else if (promotionOf(move) === QUEEN) scores[i] = 1_000_000_000;
    else if (move === killers[ply * 2]) scores[i] = 900_000_001;
    else if (move === killers[ply * 2 + 1]) scores[i] = 900_000_000;
    else scores[i] = history[piece * 128 + to(move)];
  }
  return scores;
}

function pickNext(moves: Move[], scores: Int32Array, i: number): Move {
  let top = i;
  for (let j = i + 1; j < moves.length; j++) if (scores[j] > scores[top]) top = j;
  if (top !== i) {
    [moves[i], moves[top]] = [moves[top], moves[i]];
    [scores[i], scores[top]] = [scores[top], scores[i]];
  }
  return moves[i];
}
