/** Learning openings: step through a line with the reason for each move, practise it, or explore any opening by name. */
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Board } from '../Board.tsx';
import { moveFrom, san } from '../engine/notation.ts';
import { Position, type Move, type Side, WHITE } from '../engine/position.ts';
import { GUIDES, type Guide } from './guides.ts';
import { LESSONS, PRINCIPLES, type Lesson } from './lessons.ts';
import { makeBook, nameOf, nextMoves, type Book } from './openings.ts';

const NONE: Move[] = [];

function positionAfter(moves: Move[]) {
  const position = new Position();
  for (const move of moves) position.make(move);
  return position;
}

function lineOf(lesson: Lesson): Move[] {
  const position = new Position();
  return lesson.steps.map(([text]) => {
    const move = moveFrom(position, text)!;
    position.make(move);
    return move;
  });
}

interface Props {
  tabs: ReactNode;
  /** Start a game against the computer from these moves. */
  onPlayFrom: (moves: Move[], side: Side) => void;
}

export function Learn({ tabs, onPlayFrom }: Props) {
  const [book, setBook] = useState<Book | null>(null);
  const [lesson, setLesson] = useState<Lesson | null>(null);
  const [guide, setGuide] = useState<Guide | null>(null);
  useEffect(() => {
    let live = true;
    void import('../data/openings.json').then(({ default: lines }) => {
      if (live) setBook(makeBook(lines as [string, string, string][]));
    });
    return () => {
      live = false;
    };
  }, []);

  if (guide) return <GuideView key={guide.name} guide={guide} tabs={tabs} onBack={() => setGuide(null)} />;
  if (lesson) return <LessonView key={lesson.name} lesson={lesson} tabs={tabs} onBack={() => setLesson(null)} onPlayFrom={onPlayFrom} />;
  return <Explore book={book} tabs={tabs} onLesson={setLesson} onGuide={setGuide} onPlayFrom={onPlayFrom} />;
}

function Explore({ book, tabs, onLesson, onGuide, onPlayFrom }: { book: Book | null; tabs: ReactNode; onLesson: (lesson: Lesson) => void; onGuide: (guide: Guide) => void; onPlayFrom: Props['onPlayFrom'] }) {
  const [moves, setMoves] = useState<Move[]>([]);
  const position = useMemo(() => positionAfter(moves), [moves]);
  const name = useMemo(() => (book ? nameOf(book, moves) : null), [book, moves]);
  const next = useMemo(() => (book ? nextMoves(book, position) : []), [book, position]);
  const written = useMemo(() => {
    const replay = new Position();
    return moves.map((m) => {
      const text = san(replay, m);
      replay.make(m);
      return text;
    });
  }, [moves]);
  const play = (move: Move) => setMoves((all) => [...all, move]);

  // For someone new, the beginner course comes first; once they are exploring an opening it moves below.
  const howToPlay = (
    <section className="lessons">
      <h2>How to play chess</h2>
      <ul>
        {GUIDES.map((g, i) => (
          <li key={g.name}><button type="button" className="open" onClick={() => onGuide(g)}>{i + 1}. {g.name}<small>{g.about}</small></button></li>
        ))}
      </ul>
    </section>
  );
  return (
    <main>
      <Board position={position} view={WHITE} lastMove={moves[moves.length - 1]} moves={position.moves()} onMove={play} />
      <section className="side" aria-label="Learn">
        {tabs}
        <h1 aria-live="polite">{name ?? (moves.length ? 'An unnamed line' : 'Learn chess')}</h1>
        <p className="versus">
          {moves.length ? written.map((w, i) => (i % 2 ? `${w} ` : `${i / 2 + 1}. ${w} `)).join('') : 'New to chess? Start with How to play chess, just below. Or play moves for both sides here to see which opening you are in.'}
        </p>
        {!moves.length && howToPlay}
        {!book && <p className="versus">Loading the list of openings.</p>}
        {next.length > 0 && (
          <section className="next">
            <h2>Known moves from here</h2>
            <ul>
              {next.slice(0, 12).map(({ move, name: leadsTo }) => (
                <li key={move}><button type="button" onClick={() => play(move)}><b>{san(position, move)}</b> {leadsTo}</button></li>
              ))}
            </ul>
          </section>
        )}
        {book && moves.length > 0 && !next.length && <p className="versus">No named opening goes further from here.</p>}
        <div className="actions">
          <button type="button" onClick={() => setMoves(moves.slice(0, -1))} disabled={!moves.length}>Back</button>
          <button type="button" onClick={() => setMoves([])} disabled={!moves.length}>Start again</button>
          {moves.length > 0 && <button type="button" onClick={() => onPlayFrom(moves, position.turn)}>Play on against the computer</button>}
        </div>

        {moves.length > 0 && howToPlay}
        <section className="lessons">
          <h2>Opening lessons</h2>
          <ul>
            {LESSONS.map((l) => (
              <li key={l.name}><button type="button" className="open" onClick={() => onLesson(l)}>{l.name}<small>{l.side === WHITE ? 'For white' : 'For black'}. {l.about}</small></button></li>
            ))}
          </ul>
        </section>
        <section className="principles">
          <h2>What every opening tries to do</h2>
          <ol>{PRINCIPLES.map((p) => <li key={p}>{p}</li>)}</ol>
        </section>
      </section>
    </main>
  );
}

/** A guide: one step at a time, each with a position the learner can try moves in. */
function GuideView({ guide, tabs, onBack }: { guide: Guide; tabs: ReactNode; onBack: () => void }) {
  const [step, setStep] = useState(0);
  const [moves, setMoves] = useState<Move[]>([]);
  const { text, fen } = guide.steps[step];
  const position = useMemo(() => {
    const p = new Position(fen);
    for (const m of moves) p.make(m);
    return p;
  }, [fen, moves]);
  const ended = position.result();
  const go = (next: number) => {
    setStep(next);
    setMoves([]);
  };
  return (
    <main>
      <Board position={position} view={WHITE} lastMove={moves[moves.length - 1]} moves={ended ? NONE : position.moves()} onMove={(m) => setMoves([...moves, m])} />
      <section className="side" aria-label={guide.name}>
        {tabs}
        <h1>{guide.name}</h1>
        <p className="versus">Step {step + 1} of {guide.steps.length}</p>
        <p className="step">{text}</p>
        {moves.length > 0 && (
          <p className="soft" role="status">
            {ended?.by === 'checkmate' ? 'Checkmate.' : ended ? `Over: ${ended.by}.` : position.inCheck() ? 'Check.' : 'Moved.'} You can keep moving for both sides, or start the step again.
          </p>
        )}
        <div className="actions">
          <button type="button" onClick={() => go(step - 1)} disabled={!step}>Back</button>
          <button type="button" className="main" onClick={() => go(step + 1)} disabled={step === guide.steps.length - 1}>Next</button>
          <button type="button" onClick={() => setMoves([])} disabled={!moves.length}>Start the step again</button>
          <button type="button" onClick={onBack}>All guides</button>
        </div>
      </section>
    </main>
  );
}

function LessonView({ lesson, tabs, onBack, onPlayFrom }: { lesson: Lesson; tabs: ReactNode; onBack: () => void; onPlayFrom: Props['onPlayFrom'] }) {
  const line = useMemo(() => lineOf(lesson), [lesson]);
  const [shown, setShown] = useState(0); // moves of the line on the board
  const [practising, setPractising] = useState(false);
  const [wrong, setWrong] = useState('');
  const position = useMemo(() => positionAfter(line.slice(0, shown)), [line, shown]);
  const done = shown === line.length;
  const learnersTurn = practising && !done && position.turn === lesson.side;

  // When practising, the other side's moves of the line play themselves.
  useEffect(() => {
    if (!practising || done || position.turn === lesson.side) return;
    const timer = setTimeout(() => setShown((n) => n + 1), 600);
    return () => clearTimeout(timer);
  }, [practising, done, position, lesson.side]);

  const tryMove = (move: Move) => {
    if (move === line[shown]) {
      setWrong('');
      setShown(shown + 1);
      return;
    }
    const [expected, why] = lesson.steps[shown];
    setWrong(`Not ${san(position, move)}. In this line you play ${expected}. ${why}`);
  };
  const practise = () => {
    setShown(0);
    setWrong('');
    setPractising(true);
  };

  const step = shown > 0 ? lesson.steps[shown - 1] : null;
  const headline = practising
    ? done ? 'You played the whole line.' : learnersTurn ? 'Your move.' : 'Watch.'
    : lesson.name;
  return (
    <main>
      <Board position={position} view={lesson.side} lastMove={line[shown - 1]} moves={learnersTurn ? position.moves() : NONE} onMove={tryMove} />
      <section className="side" aria-label={lesson.name}>
        {tabs}
        <h1 aria-live="polite">{headline}</h1>
        <p className="versus">{practising ? `Play the ${lesson.name} as ${lesson.side === WHITE ? 'white' : 'black'}. The other side's moves play themselves.` : lesson.about}</p>
        {!practising && step && <p className="step"><b>{Math.ceil(shown / 2)}{shown % 2 ? '.' : '...'} {step[0]}</b> {step[1]}</p>}
        {!practising && !step && <p className="step">Press Next to see the first move and why it is played.</p>}
        {practising && step && !wrong && <p className="step"><b>{step[0]}</b> {step[1]}</p>}
        {wrong && <p className="warning" role="status">{wrong}</p>}
        <div className="actions">
          {!practising && <>
            <button type="button" onClick={() => setShown(shown - 1)} disabled={!shown}>Back</button>
            <button type="button" className="main" onClick={() => setShown(shown + 1)} disabled={done}>Next</button>
          </>}
          {wrong && <button type="button" onClick={() => tryMove(line[shown])}>Show me</button>}
          <button type="button" className={done ? 'main' : ''} onClick={practise}>{practising ? 'Start again' : 'Practise it'}</button>
          {done && <button type="button" onClick={() => onPlayFrom(line, lesson.side)}>Play on against the computer</button>}
          <button type="button" onClick={onBack}>All openings</button>
        </div>
      </section>
    </main>
  );
}
