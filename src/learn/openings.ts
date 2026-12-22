/** Names of openings, from the Lichess list (CC0, github.com/lichess-org/chess-openings). */
import { moveFrom } from '../engine/notation.ts';
import { Position } from '../engine/position.ts';

export interface Book {
  /** The name of a position, by its key. */
  named: Map<string, string>;
  /** Positions on the way to a named one, with that name. */
  toward: Map<string, string>;
  /** How many named lines pass through a position. Main lines have many, so this puts them first. */
  depth: Map<string, number>;
}

/** The position without the move counters, so that the same position reached in different ways matches. */
export const keyOf = (position: Position) => position.fen.split(' ').slice(0, 4).join(' ');

export function makeBook(lines: [eco: string, name: string, moves: string][]): Book {
  const named = new Map<string, string>();
  const toward = new Map<string, string>();
  const depth = new Map<string, number>();
  // Shortest lines first, so that a position gets the most general name.
  for (const [, name, moves] of [...lines].sort((a, b) => a[2].length - b[2].length)) {
    const position = new Position();
    const words = moves.split(' ');
    for (let i = 0; i < words.length; i++) {
      const move = moveFrom(position, words[i]);
      if (move === undefined) break;
      position.make(move);
      const key = keyOf(position);
      depth.set(key, (depth.get(key) ?? 0) + 1);
      if (i === words.length - 1) {
        if (!named.has(key)) named.set(key, name);
      } else if (!toward.has(key)) toward.set(key, name);
    }
  }
  return { named, toward, depth };
}

/** The name of the opening so far: the last named position on the way here. */
export function nameOf(book: Book, moves: number[]): string | null {
  const position = new Position();
  let name: string | null = null;
  for (const move of moves) {
    position.make(move);
    name = book.named.get(keyOf(position)) ?? name;
  }
  return name;
}

/** Moves from here that lead to a known opening, with that opening's name. */
export function nextMoves(book: Book, position: Position): { move: number; name: string }[] {
  const found: { move: number; name: string; lines: number }[] = [];
  for (const move of position.moves()) {
    position.make(move);
    const key = keyOf(position);
    const name = book.named.get(key) ?? book.toward.get(key);
    position.unmake();
    if (name) found.push({ move, name, lines: book.depth.get(key) ?? 0 });
  }
  return found.sort((a, b) => b.lines - a.lines);
}
