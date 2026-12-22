import type { Level, Options } from './engine/player.ts';
import type { Found } from './engine/puzzles.ts';
import type { Move, Side } from './engine/position.ts';
import type { Question } from './engine/worker.ts';

const start = () => new Worker(new URL('./engine/worker.ts', import.meta.url), { type: 'module' });
let worker: Worker | undefined;

/** Ask for a move. The returned function cancels the question. */
export function askComputer(moves: Move[], level: Level, options: Options, answer: (move: Move) => void): () => void {
  return ask({ kind: 'move', moves, level, options }, answer);
}

/** Ask for a move in a run fight. The returned function cancels the question. */
export function askRunMove(question: Omit<Extract<Question, { kind: 'run' }>, 'kind'>, answer: (move: Move) => void): () => void {
  return ask({ kind: 'run', ...question }, answer);
}

function ask(question: Question, answer: (move: Move) => void): () => void {
  worker ??= start();
  const asked = worker;
  let done = false;
  asked.onmessage = ({ data }: MessageEvent<Move>) => {
    done = true;
    answer(data);
  };
  asked.postMessage(question);
  return () => {
    if (done) return;
    asked.terminate(); // a search can't be interrupted from outside
    worker = undefined;
  };
}

/** The best answer in a position, for showing why a puzzle move fails. Its own worker, so it is never stuck behind the others. */
let helper: Worker | undefined;
export function bestReply(fen: string): Promise<Move> {
  helper ??= start();
  const asked = helper;
  return new Promise((resolve) => {
    asked.onmessage = ({ data }: MessageEvent<Move>) => resolve(data);
    asked.postMessage({ kind: 'reply', fen } satisfies Question);
  });
}

/** Its own worker, so looking through old games never slows down the game being played. Games are looked at one by one. */
let looker: Worker | undefined;
let queue = Promise.resolve();
export function lookForPuzzles(moves: Move[], side: Side): Promise<Found[]> {
  const next = queue.then(() => new Promise<Found[]>((resolve) => {
    looker ??= start();
    looker.onmessage = ({ data }: MessageEvent<Found[]>) => resolve(data);
    looker.postMessage({ kind: 'puzzles', moves, side } satisfies Question);
  }));
  queue = next.then(() => undefined);
  return next;
}
