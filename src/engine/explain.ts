/** What a move does, in a sentence a beginner can follow. Used to walk through puzzle solutions and refutations. */
import { san } from './notation.ts';
import { BISHOP, KING, PAWN, QUEEN, ROOK, WALL, Position, from, isCastle, isEnPassant, kindOf, promotionOf, squareName, to, type Move } from './position.ts';
import { VALUE } from './evaluate.ts';

const NAMES = ['', 'pawn', 'knight', 'bishop', 'rook', 'queen', 'king'];
const piece = (position: Position, sq: number) => `${NAMES[kindOf(position.board[sq])]} on ${squareName(sq)}`;

/** Squares of enemy pieces each of the side to move's pieces could take now, keyed by the attacker's square. */
function targets(position: Position) {
  const found = new Map<number, number[]>();
  for (const m of position.pseudoMoves(true)) {
    if (!position.board[to(m)]) continue; // en passant: not worth mentioning as a threat
    found.set(from(m), [...(found.get(from(m)) ?? []), to(m)]);
  }
  return found;
}

/** Is `sq` guarded by the side that owns the piece on it? */
function guarded(position: Position, sq: number) {
  const owner = (position.board[sq] >> 3) as 0 | 1;
  return position.attacked(sq, owner);
}

const list = (items: string[]) => (items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`);

/** Call this before the move is made. Leaves the position as it was. */
export function explain(position: Position, move: Move): string {
  const text = san(position, move);
  const start = from(move);
  const end = to(move);
  const mover = kindOf(position.board[start]);
  const parts: string[] = [];

  if (isCastle(move)) parts.push('castles: the king goes to safety and the rook comes towards the middle');
  else if (isEnPassant(move)) parts.push('takes the pawn that just went past, en passant');
  else if (position.board[end]) parts.push(`takes the ${piece(position, end)}`);
  if (promotionOf(move)) parts.push(`turns into a ${NAMES[promotionOf(move)]}`);

  const before = new Set([...targets(position).entries()].flatMap(([a, ts]) => ts.map((t) => `${a}-${t}`)));
  position.make(move);
  const check = position.inCheck();
  const mate = check && !position.moves().length;
  if (mate) parts.push('checkmate');
  else if (check) parts.push('check');

  if (!mate) {
    position.makeNull(); // the same side to move again, to see what it now threatens
    const after = targets(position);
    const own = (after.get(end) ?? []).filter((t) => kindOf(position.board[t]) !== KING
      && (VALUE[kindOf(position.board[t])] > VALUE[mover] || !guarded(position, t)));
    const uncovered = [...after.entries()].filter(([a]) => a !== end)
      .flatMap(([a, ts]) => ts.filter((t) => !before.has(`${a}-${t}`) && kindOf(position.board[t]) !== PAWN).map((t) => ({ a, t })));
    const names = own.map((t) => `the ${piece(position, t)}`);
    if (own.length >= 2) parts.push(`attacks two pieces at once, ${list(names)} (a fork)`);
    else if (own.length === 1 && check && kindOf(position.board[own[0]]) !== PAWN && fromEnd(position, end)) parts.push(`and attacks ${names[0]} at the same time (a fork)`);
    else if (own.length === 1) parts.push(`attacks ${names[0]}`);
    const line = throughLine(position, end);
    if (line) parts.push(line);
    const revealed = uncovered.find(({ t }) => kindOf(position.board[t]) >= 4 || !guarded(position, t)); // king, queen, rook, or a loose piece
    if (revealed) parts.push(`and opens a line for the ${piece(position, revealed.a)} to hit the ${piece(position, revealed.t)}`);
    if (!check && !parts.length && threatensMate(position)) parts.push('threatens checkmate next move');
    position.unmakeNull();
  }
  position.unmake();
  if (!parts.length) parts.push(mover === PAWN ? 'a quiet pawn move' : 'a quiet move that improves the piece');
  return `${text}: ${parts.join(', ').replace(', and', ' and')}.`;
}

const LINES = { [BISHOP]: [17, 15, -15, -17], [ROOK]: [16, 1, -1, -16], [QUEEN]: [17, 15, -15, -17, 16, 1, -1, -16] } as Record<number, number[]>;

/** A pin or a skewer by the piece on `sq`: it hits one enemy piece, and a more valuable one stands behind it (pin), or the king stands in front of one (skewer). */
function throughLine(position: Position, sq: number): string | null {
  const me = position.board[sq] >> 3;
  for (const step of LINES[kindOf(position.board[sq])] ?? []) {
    const hit: number[] = [];
    for (let at = sq + step; !(at & 0x88) && hit.length < 2; at += step) {
      if (!position.board[at]) continue;
      if (position.board[at] === WALL || position.board[at] >> 3 === me) break;
      hit.push(at);
    }
    if (hit.length < 2) continue;
    const [front, back] = hit.map((h) => kindOf(position.board[h]));
    if (front === KING && back !== PAWN) return `and the ${piece(position, hit[1])} behind the king is next in line (a skewer)`;
    if (back === KING && front !== PAWN) return `and pins the ${piece(position, hit[0])}: it can't move without exposing the king`;
    if (back !== KING && front !== KING && VALUE[back] > VALUE[front] && front !== PAWN) return `and pins the ${piece(position, hit[0])} to the ${piece(position, hit[1])} behind it`;
  }
  return null;
}

/** The check comes from the piece that moved, not from a line it opened. */
function fromEnd(position: Position, end: number) {
  return position.pseudoMoves(true).some((m) => from(m) === end && kindOf(position.board[to(m)]) === KING);
}

function threatensMate(position: Position) {
  for (const m of position.moves()) {
    position.make(m);
    const mate = position.inCheck() && !position.moves().length;
    position.unmake();
    if (mate) return true;
  }
  return false;
}
