/** Runs the computer player away from the page, so the board never freezes while it thinks. */
import { think, type Level, type Options, type Strength } from './player.ts';
import { findPuzzles } from './puzzles.ts';
import { Position, type Move, type Side } from './position.ts';
import { search } from './search.ts';

export type Question =
  | { kind: 'move'; moves: Move[]; level: Level; options: Options }
  | { kind: 'puzzles'; moves: Move[]; side: Side }
  | { kind: 'reply'; fen: string }
  /** A run fight: its own start, powers for both sides, and a strength between the levels. */
  | { kind: 'run'; fen: string; powers: [number, number]; moves: Move[]; strength: Strength; options: Options };

self.onmessage = ({ data }: MessageEvent<Question>) => {
  if (data.kind === 'reply') {
    self.postMessage(search(new Position(data.fen), { time: 600 }).move);
    return;
  }
  if (data.kind === 'run') {
    const position = new Position(data.fen);
    position.powers[0] = data.powers[0];
    position.powers[1] = data.powers[1];
    for (const move of data.moves) position.make(move);
    self.postMessage(think(position, data.strength, Math.random, data.options).move);
    return;
  }
  if (data.kind === 'puzzles') {
    self.postMessage(findPuzzles(data.moves, data.side));
    return;
  }
  const position = new Position();
  for (const move of data.moves) position.make(move); // from the start, so that repeated positions are known
  self.postMessage(think(position, data.level, Math.random, data.options).move);
};
