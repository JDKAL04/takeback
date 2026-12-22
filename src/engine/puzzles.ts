/** Puzzles from a person's own game: the moments where their move was much worse than what they could have played. */
import { san } from './notation.ts';
import { Position, type Move, type Side } from './position.ts';
import { search } from './search.ts';

export interface Found {
  /** Half-moves played before the puzzle position. */
  ply: number;
  /** What the person played, written the usual way. */
  played: string;
  /** Moves that count as solving it. The first is the computer's choice. */
  answers: string[];
  /** How much better the best move was, in hundredths of a pawn. */
  gain: number;
}

const SMALLEST_GAIN = 150;
const CLOSE_ENOUGH = 50;
// A mate counts as a big but ordinary lead, so that "missed mate in 3" and "missed a rook" compare.
const capped = (score: number) => Math.max(-1500, Math.min(1500, score));

/** Looks through `moves` from the side of `side`. Uses a fixed amount of work per position, so it finds the same puzzles everywhere. */
export function findPuzzles(moves: Move[], side: Side, nodes = 60_000): Found[] {
  const position = new Position();
  const found: Found[] = [];
  moves.forEach((move, ply) => {
    if (position.turn === side) {
      const best = search(position, { nodes });
      const before = capped(best.score);
      const after = best.move === move ? before : capped(search(position, { nodes }, [move]).score);
      // Skip games that were already lost, and moves after which the person was still clearly winning.
      if (before - after >= SMALLEST_GAIN && before > -300 && after < 300) {
        const others = position.moves().filter((m) => m !== best.move && m !== move);
        const answers = [best.move, ...others.filter((m) => capped(search(position, { nodes: nodes >> 2 }, [m]).score) >= before - CLOSE_ENOUGH)];
        found.push({ ply, played: san(position, move), answers: answers.map((m) => san(position, m)), gain: before - after });
      }
    }
    position.make(move);
  });
  return found;
}
