/** Practice puzzles by rating, from the Lichess puzzle database (CC0). A wrong move is answered and explained, and the solution can be walked through. */
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Board } from './Board.tsx';
import { bestReply } from './computer.ts';
import { explain } from './engine/explain.ts';
import { NO_MOVE, Position, WHITE, type Move } from './engine/position.ts';
import { writeMove } from './saves.ts';

/** Lichess id, position before the opponent's move, moves (the first is the opponent's), rating, the idea it teaches. */
export type Problem = [id: string, fen: string, moves: string, rating: number, motif: string];

export const MOTIFS: Record<string, string> = {
  smotheredMate: 'Smothered mate: a knight mates a king that is boxed in by its own pieces.',
  backRankMate: 'Back-rank mate: the king is stuck on its back row behind its own pawns, and a rook or queen mates it there.',
  doubleCheck: 'Double check: two pieces give check at once. Nothing can block or take both, so the king has to move.',
  fork: 'Fork: one piece attacks two at once, and only one can be saved.',
  pin: 'Pin: a piece can\'t move without exposing something more valuable behind it.',
  skewer: 'Skewer: a valuable piece is attacked and has to move, and the piece behind it falls.',
  discoveredAttack: 'Discovered attack: moving one piece opens a line for another one to attack.',
  deflection: 'Deflection: pull a defender away from what it is guarding.',
  attraction: 'Attraction: lure a piece, often the king, onto a square where it can be hit.',
  interference: 'Interference: put a piece in the way between a defender and what it defends.',
  clearance: 'Clearance: move a piece out of the way to free a square or a line for another piece.',
  xRayAttack: 'X-ray: a piece works through another piece standing on the same line.',
  capturingDefender: 'Remove the defender: take the piece that guards something, then take what it guarded.',
  intermezzo: 'In-between move: before the expected move, play one the opponent has to answer first.',
  trappedPiece: 'Trapped piece: a piece has no safe square left, so it can be won.',
  hangingPiece: 'Loose piece: something is left unguarded. Take it.',
  promotion: 'Promotion: a pawn reaches the last row and becomes a queen, or another piece if that is better.',
  zugzwang: 'Zugzwang: every move the opponent has makes things worse. They would rather pass, but can\'t.',
  quietMove: 'Quiet move: the key move takes nothing and gives no check, but sets up a threat that can\'t be stopped.',
  defensiveMove: 'Defence: the best move here stops the opponent\'s threat.',
  sacrifice: 'Sacrifice: give up material on purpose to get something bigger.',
  mateIn1: 'Mate in one.',
  mateIn2: 'Mate in two: a forcing move first, then mate.',
  mateIn3: 'Mate in three: keep giving forcing moves until it is mate.',
};

const RATING = 'chess.puzzleRating';
interface Progress { rating: number; solved: string[] }
function loadProgress(): Progress {
  try {
    const saved = JSON.parse(localStorage.getItem(RATING) ?? 'null') as Progress | null;
    if (saved && typeof saved.rating === 'number' && Array.isArray(saved.solved)) return saved;
  } catch { /* start fresh */ }
  return { rating: 1000, solved: [] };
}

export const BANDS = Array.from({ length: 12 }, (_, i) => 400 + i * 200);
const bandOf = (rating: number) => BANDS.reduce((found, band) => (rating >= band ? band : found), BANDS[0]);
const moveIn = (position: Position, text: string) => position.moves().find((m) => writeMove(m) === text) ?? NO_MOVE;

function isMate(position: Position, move: Move) {
  position.make(move);
  const mate = position.inCheck() && !position.moves().length;
  position.unmake();
  return mate;
}

type Phase = 'solving' | 'wrong' | 'walk' | 'solved';

export function Practice({ problems, tabs, extra }: { problems: Problem[]; tabs: ReactNode; extra?: ReactNode }) {
  const [progress, setProgress] = useState(loadProgress);
  const [band, setBand] = useState(() => bandOf(progress.rating));
  const pick = (inBand: number, not?: string) => {
    const here = problems.filter((p) => bandOf(p[3]) === inBand && p[0] !== not);
    return here.find((p) => !progress.solved.includes(p[0])) ?? here[Math.floor(Math.random() * here.length)];
  };
  const [problem, setProblem] = useState(() => pick(band));
  useEffect(() => {
    try {
      localStorage.setItem(RATING, JSON.stringify(progress));
    } catch { /* only progress */ }
  }, [progress]);

  const score = (won: boolean) => setProgress((p) => {
    const expected = 1 / (1 + 10 ** ((problem[3] - p.rating) / 400));
    return { rating: Math.round(p.rating + 32 * ((won ? 1 : 0) - expected)), solved: won ? [...p.solved, problem[0]] : p.solved };
  });

  return (
    <Solve key={problem[0]} problem={problem} rating={progress.rating} tabs={tabs} extra={extra} onScore={score}
      band={band} onBand={(b) => {
        setBand(b);
        setProblem(pick(b));
      }}
      onNext={() => setProblem(pick(band, problem[0]))} />
  );
}

function Solve({ problem, rating, tabs, extra, band, onBand, onScore, onNext }: {
  problem: Problem; rating: number; tabs: ReactNode; extra?: ReactNode; band: number;
  onBand: (band: number) => void; onScore: (won: boolean) => void; onNext: () => void;
}) {
  const [id, fen, line, lichessRating, motif] = problem;
  // The puzzle never changes while this is shown (see the key in Practice), so these are worked out once.
  const [{ start, opening, solution }] = useState(() => {
    const words = line.split(' ');
    const position = new Position(fen);
    const first = moveIn(position, words[0]);
    position.make(first);
    const begin = new Position(position.fen);
    const moves = words.slice(1).map((w) => {
      const move = moveIn(position, w);
      position.make(move);
      return move;
    });
    return { start: begin, opening: first, solution: moves };
  });
  const side = start.turn;

  const [done, setDone] = useState(0); // solution moves played
  const [phase, setPhase] = useState<Phase>('solving');
  const [hint, setHint] = useState(false);
  const [wrong, setWrong] = useState<{ move: Move; reply: Move; said: string } | null>(null);
  const [walked, setWalked] = useState(0);
  const [said, setSaid] = useState(''); // what the last move did
  const scored = useRef(false);
  const result = (won: boolean) => {
    if (scored.current) return;
    scored.current = true;
    onScore(won);
  };

  const after = (count: number) => {
    const position = new Position(start.fen);
    for (const move of solution.slice(0, count)) position.make(move);
    return position;
  };
  const position = useMemo(() => {
    if (phase === 'walk') return after(walked);
    const here = after(done);
    if (phase === 'wrong' && wrong) {
      here.make(wrong.move);
      if (wrong.reply !== NO_MOVE) here.make(wrong.reply);
    }
    return here;
  }, [phase, walked, done, wrong]);

  // The opponent's answers in the solution play themselves.
  useEffect(() => {
    if (phase !== 'solving' || done % 2 === 0 || done >= solution.length) return;
    const timer = setTimeout(() => {
      setSaid(`They answer ${explain(after(done), solution[done])}`);
      setDone(done + 1);
    }, 500);
    return () => clearTimeout(timer);
  }, [phase, done]);

  const tryMove = (move: Move) => {
    const here = after(done);
    if (move === solution[done] || isMate(here, move)) {
      const text = explain(here, move);
      if (done + 1 >= solution.length || isMate(here, move)) {
        setSaid(text);
        setDone(done + 1);
        setPhase('solved');
        result(!hint);
      } else {
        setSaid(`Right. ${text}`);
        setDone(done + 1);
      }
      return;
    }
    result(false);
    const yours = explain(here, move);
    here.make(move);
    void bestReply(here.fen).then((reply) => {
      const answer = reply === NO_MOVE ? 'The game is over there.' : `Then ${explain(here, reply)}`;
      setWrong({ move, reply, said: `You tried ${yours} ${answer}` });
      setPhase('wrong');
    });
  };

  const walkSaid = walked === 0 ? MOTIFS[motif] : `${walked % 2 ? 'You' : 'They'}: ${explain(after(walked - 1), solution[walked - 1])}`;
  const toMove = side === WHITE ? 'white' : 'black';
  const headline = { solving: `Best move for ${toMove}?`, wrong: 'Not that one.', walk: 'How it goes', solved: 'Solved.' }[phase];
  const shownMoves = phase === 'walk' ? walked : done;
  const lastMove = phase === 'wrong' && wrong ? (wrong.reply !== NO_MOVE ? wrong.reply : wrong.move)
    : shownMoves ? solution[shownMoves - 1] : opening;

  return (
    <main>
      <Board position={position} view={side} lastMove={lastMove} moves={phase === 'solving' && done % 2 === 0 ? position.moves() : []} onMove={tryMove} />
      <section className="side" aria-label="Puzzle">
        {tabs}
        <h1 aria-live="polite">{headline}</h1>
        <p className="versus">
          You play {toMove}. {solution.length > 1 ? `The solution is ${Math.ceil(solution.length / 2)} moves long.` : 'One move wins.'}
          {' '}Your puzzle rating: {rating}.
        </p>
        {(hint || phase === 'solved' || phase === 'wrong') && phase !== 'walk' && <p className="step">{MOTIFS[motif]}</p>}
        {phase === 'wrong' && wrong && <p className="warning" role="status">{wrong.said}</p>}
        {phase === 'walk' && <p className="step" role="status">{walkSaid}</p>}
        {(phase === 'solving' || phase === 'solved') && said && <p className="step" role="status">{said}</p>}
        <div className="actions">
          {phase === 'solving' && !hint && <button type="button" onClick={() => setHint(true)}>Hint</button>}
          {phase === 'solving' && <button type="button" onClick={() => { result(false); setWalked(0); setPhase('walk'); }}>Show me</button>}
          {phase === 'wrong' && <button type="button" className="main" onClick={() => { setWrong(null); setPhase('solving'); }}>Try again</button>}
          {phase === 'wrong' && <button type="button" onClick={() => { setWalked(0); setPhase('walk'); }}>Walk me through it</button>}
          {phase === 'walk' && <>
            <button type="button" onClick={() => setWalked(walked - 1)} disabled={!walked}>Back</button>
            <button type="button" className="main" onClick={() => setWalked(walked + 1)} disabled={walked >= solution.length}>Next step</button>
            <button type="button" onClick={() => { setDone(0); setSaid(''); setPhase('solving'); }}>Try it myself</button>
          </>}
          {(phase === 'solved' || (phase === 'walk' && walked >= solution.length)) && <button type="button" className={phase === 'solved' ? 'main' : ''} onClick={onNext}>Next puzzle</button>}
        </div>
        <label className="band">Puzzle level
          <select value={band} onChange={(e) => onBand(Number(e.target.value))}>
            {BANDS.map((b) => <option key={b} value={b}>{b}–{b + 199}</option>)}
          </select>
        </label>
        <p className="credit">Puzzle <a href={`https://lichess.org/training/${id}`} target="_blank" rel="noreferrer">{id}</a> from the Lichess puzzle database, rated {lichessRating} there.</p>
        {extra}
      </section>
    </main>
  );
}
