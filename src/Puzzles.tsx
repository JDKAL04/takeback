/** Puzzles made from the person's own finished games. They are kept in this browser only. */
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Board } from './Board.tsx';
import { lookForPuzzles } from './computer.ts';
import { san } from './engine/notation.ts';
import { LEVELS, STYLES } from './engine/player.ts';
import type { Found } from './engine/puzzles.ts';
import { Position, type Move } from './engine/position.ts';
import { readMoves, type SavedGame } from './saves.ts';

interface Kept {
  /** The `updated` of the game when it was looked through. */
  updated: string;
  found: (Found & { done?: boolean })[];
}
type Shelf = Record<string, Kept>;

const KEY = 'chess.puzzles';

function load(): Shelf {
  try {
    const shelf: unknown = JSON.parse(localStorage.getItem(KEY) ?? '{}');
    return shelf && typeof shelf === 'object' && !Array.isArray(shelf) ? shelf as Shelf : {};
  } catch {
    return {};
  }
}

export interface Puzzle {
  save: SavedGame;
  index: number;
  found: Found;
}

/** Looks through every finished game once, and again if it changed. */
export function usePuzzles(saves: SavedGame[]) {
  const [shelf, setShelf] = useState(load);
  const [looking, setLooking] = useState(0);
  const asked = useRef(new Set<string>());

  useEffect(() => {
    for (const save of saves) {
      if (save.deleted || save.result === '*' || shelf[save.id]?.updated === save.updated) continue;
      const key = save.id + save.updated;
      const moves = readMoves(save.moves);
      if (!moves || asked.current.has(key)) continue;
      asked.current.add(key);
      setLooking((n) => n + 1);
      void lookForPuzzles(moves, save.side).then((found) => {
        setLooking((n) => n - 1);
        setShelf((all) => ({ ...all, [save.id]: { updated: save.updated, found } }));
      });
    }
  }, [saves, shelf]);

  useEffect(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify(shelf));
    } catch { /* puzzles can be found again */ }
  }, [shelf]);

  const waiting = useMemo(() => saves.filter((s) => !s.deleted).flatMap((save) =>
    (shelf[save.id]?.updated === save.updated ? shelf[save.id].found : [])
      .map((found, index) => ({ save, index, found }))
      .filter(({ found }) => !found.done)), [saves, shelf]);

  const finish = ({ save, index }: Puzzle) => setShelf((all) => {
    const kept = all[save.id];
    if (!kept) return all;
    return { ...all, [save.id]: { ...kept, found: kept.found.map((f, i) => (i === index ? { ...f, done: true } : f)) } };
  });

  return { waiting, looking, finish };
}

export function PuzzleList({ waiting, looking, onStart }: { waiting: Puzzle[]; looking: number; onStart: () => void }) {
  if (!waiting.length && !looking) return null;
  return (
    <section className="puzzles">
      <h2>Puzzles from your games</h2>
      <p>
        {waiting.length ? `${waiting.length === 1 ? 'One position' : `${waiting.length} positions`} where you had a much better move. ` : ''}
        {looking ? 'Still looking through your games.' : ''}
      </p>
      {waiting.length > 0 && <button type="button" className="main" onClick={onStart}>Try one</button>}
    </section>
  );
}

const better = (gain: number) => (gain >= 900 ? 'worth more than a queen' : `about ${(gain / 100).toFixed(1)} pawns better`);

export function PuzzleView({ puzzle, onDone, onNext, onLeave, tabs }: { puzzle: Puzzle; onDone: () => void; onNext?: () => void; onLeave: () => void; tabs: ReactNode }) {
  const { save, found } = puzzle;
  const moves = useMemo(() => readMoves(save.moves) ?? [], [save.moves]);
  const start = useMemo(() => {
    const position = new Position();
    for (const move of moves.slice(0, found.ply)) position.make(move);
    return position;
  }, [moves, found.ply]);
  const [answer, setAnswer] = useState<{ move: Move; text: string; shown: boolean } | null>(null);
  const [wrong, setWrong] = useState('');
  const [tries, setTries] = useState(0);

  const position = useMemo(() => {
    if (!answer) return start;
    const after = new Position(start.fen);
    after.make(answer.move);
    return after;
  }, [start, answer]);
  // A new list after each wrong try, so that the board puts the piece down again.
  const legal = useMemo(() => (answer ? [] : start.moves()), [start, answer, tries]);

  const tryMove = (move: Move) => {
    const text = san(start, move);
    if (!found.answers.includes(text)) {
      setTries((n) => n + 1);
      setWrong(text === found.played ? `${text} is what you played. Look for something better.` : `Not ${text}. Try again.`);
      return;
    }
    setWrong('');
    setAnswer({ move, text, shown: false });
    onDone();
  };
  const show = () => {
    const move = start.moves().find((m) => san(start, m) === found.answers[0])!;
    setWrong('');
    setAnswer({ move, text: found.answers[0], shown: true });
    onDone();
  };

  const opponent = `${LEVELS[save.level].name}${save.style && save.style !== 'plain' ? `, ${STYLES[save.style].name.toLowerCase()}` : ''}`;
  const date = new Date(save.updated).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
  return (
    <main>
      <Board position={position} view={save.side} lastMove={answer ? answer.move : moves[found.ply - 1]} moves={legal} onMove={tryMove} />
      <section className="side" aria-label="Puzzle">
        {tabs}
        <h1 aria-live="polite">{!answer ? `Better than ${found.played}?` : answer.shown ? `It was ${answer.text}.` : `Yes, ${answer.text}.`}</h1>
        <p className="versus">
          Your game against {opponent}, {date}, move {Math.floor(found.ply / 2) + 1}. You played {found.played} here.
          {' '}{found.answers[0].endsWith('#')
            ? (answer ? `${found.answers[0]} was checkmate.` : 'There was a checkmate.')
            : (answer ? `${found.answers[0]} was ${better(found.gain)}.` : `There was a move ${better(found.gain)}.`)}
        </p>
        {answer && found.answers.length > 1 && (
          <p className="versus">Also good enough: {found.answers.filter((a) => a !== answer.text).join(', ')}.</p>
        )}
        {wrong && <p className="warning" role="status">{wrong}</p>}
        <div className="actions">
          {!answer && <button type="button" onClick={show}>Show the answer</button>}
          {answer && onNext && <button type="button" className="main" onClick={onNext}>Next puzzle</button>}
          <button type="button" onClick={onLeave}>Back to puzzles</button>
        </div>
      </section>
    </main>
  );
}
