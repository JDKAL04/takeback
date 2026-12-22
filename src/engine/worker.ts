/** Runs the computer player away from the page, so the board never freezes while it thinks. */
import { think, type Level, type Options } from './player.ts';
import { findPuzzles } from './puzzles.ts';
import { Position, type Move, type Side } from './position.ts';
import { search } from './search.ts';

export type Question =
  | { kind: 'move'; moves: Move[]; level: Level; options: Options }
  | { kind: 'puzzles'; moves: Move[]; side: Side }
  | { kind: 'reply'; fen: string };

self.onmessage = ({ data }: MessageEvent<Question>) => {
  if (data.kind === 'reply') {
    self.postMessage(search(new Position(data.fen), { time: 600 }).move);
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
