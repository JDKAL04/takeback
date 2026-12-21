import type { Level } from './engine/player.ts';
import type { Move } from './engine/position.ts';

let worker: Worker | undefined;

/** Ask for a move. The returned function cancels the question. */
export function askComputer(moves: Move[], level: Level, answer: (move: Move) => void): () => void {
  worker ??= new Worker(new URL('./engine/worker.ts', import.meta.url), { type: 'module' });
  const asked = worker;
  let done = false;
  asked.onmessage = ({ data }: MessageEvent<Move>) => {
    done = true;
    answer(data);
  };
  asked.postMessage({ moves, level });
  return () => {
    if (done) return;
    asked.terminate(); // a search can't be interrupted from outside
    worker = undefined;
  };
}
