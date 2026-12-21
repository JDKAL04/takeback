/** Runs the computer player away from the page, so the board never freezes while it thinks. */
import { think, type Level } from './player.ts';
import { Position, type Move } from './position.ts';

export interface Question {
  moves: Move[];
  level: Level;
}

self.onmessage = ({ data }: MessageEvent<Question>) => {
  const position = new Position();
  for (const move of data.moves) position.make(move); // from the start, so that repeated positions are known
  self.postMessage(think(position, data.level).move);
};
