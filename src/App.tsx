import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Account } from './Account.tsx';
import { Board } from './Board.tsx';
import { hasAccounts } from './cloud.ts';
import { askComputer } from './computer.ts';
import { pgn, san } from './engine/notation.ts';
import { LEVELS, type Level } from './engine/player.ts';
import { BLACK, Position, WHITE, sideOf, kindOf, type Move, type Result, type Side } from './engine/position.ts';
import { loadAll, readMoves, storeAll, writeMove, type SavedGame } from './saves.ts';
import { Piece } from './pieces.tsx';

interface Game {
  id: string;
  side: Side;
  level: Level;
  moves: Move[];
  resigned: boolean;
}

const NONE: Move[] = [];
const newGame = (side: Side, level: Level): Game => ({ id: crypto.randomUUID(), side, level, moves: [], resigned: false });

function positionAfter(moves: Move[]) {
  const position = new Position();
  for (const move of moves) position.make(move);
  return position;
}

function resultOf(game: Game, ended: Result | null) {
  if (game.resigned) return game.side === WHITE ? '0-1' : '1-0';
  if (!ended) return '*';
  return ended.winner === null ? '1/2-1/2' : ended.winner === WHITE ? '1-0' : '0-1';
}

function open(save: SavedGame): Game | null {
  const moves = readMoves(save.moves);
  if (!moves) return null;
  const { id, side, level } = save;
  return { id, side, level, moves, resigned: save.result !== '*' && !positionAfter(moves).result() };
}

export function App() {
  const [saves, setSaves] = useState(loadAll);
  const [game, setGame] = useState<Game>(() => {
    const unfinished = saves.find((s) => !s.deleted && s.result === '*');
    return (unfinished && open(unfinished)) || newGame(WHITE, 'casual');
  });
  const [looking, setLooking] = useState<number | null>(null); // the half-move being looked back at
  const [turned, setTurned] = useState(false);
  const [notStored, setNotStored] = useState(false);

  const { moves, side, level } = game;
  const shown = looking ?? moves.length;
  const now = useMemo(() => positionAfter(moves), [moves]);
  const position = useMemo(() => (shown === moves.length ? now : positionAfter(moves.slice(0, shown))), [now, moves, shown]);
  const ended = useMemo(() => now.result(), [now]);
  const over = ended !== null || game.resigned;
  const myTurn = !over && now.turn === side;
  const possible = useMemo(() => (myTurn && shown === moves.length ? now.moves() : NONE), [now, myTurn, shown, moves.length]);
  const written = useMemo(() => {
    const replay = new Position();
    return moves.map((move) => {
      const text = san(replay, move);
      replay.make(move);
      return text;
    });
  }, [moves]);

  const play = useCallback((move: Move) => {
    setLooking(null);
    setGame((g) => ({ ...g, moves: [...g.moves, move] }));
  }, []);

  useEffect(() => {
    if (over || now.turn === side) return;
    return askComputer(moves, level, play);
  }, [moves, side, level, over, now, play]);

  // Save after every change. An untouched game is not worth keeping.
  const lastSaved = useRef('');
  useEffect(() => {
    if (!moves.length) return;
    const save = { id: game.id, side, level, moves: moves.map(writeMove).join(' '), result: resultOf(game, ended) };
    const text = JSON.stringify(save);
    if (text === lastSaved.current) return;
    lastSaved.current = text;
    setSaves((all) => {
      const old = all.find((s) => s.id === save.id);
      if (old && old.moves === save.moves && old.result === save.result) return all;
      return [{ ...save, updated: new Date().toISOString() }, ...all.filter((s) => s.id !== save.id)];
    });
  }, [game, ended, moves, side, level]);
  useEffect(() => setNotStored(!storeAll(saves)), [saves]);

  const start = (next: Game) => {
    setLooking(null);
    setTurned(false);
    setGame(next);
  };
  const undo = () => {
    // Back to the person's own last move, also when the computer is still thinking.
    const back = now.turn === side ? 2 : 1;
    setLooking(null);
    setGame((g) => ({ ...g, moves: g.moves.slice(0, Math.max(0, g.moves.length - back)), resigned: false }));
  };
  const leave = () => {
    lastSaved.current = '';
    setSaves([]);
    start(newGame(WHITE, 'casual'));
  };
  const canUndo = moves.length > (side === WHITE ? 0 : 1);

  return (
    <div className="app">
      <main>
        <Board position={position} view={(side ^ (turned ? 1 : 0)) as Side} lastMove={moves[shown - 1]} moves={possible} onMove={play} />
        <section className="side" aria-label="Game">
          <h1 aria-live="polite">{headline(game, now, ended, myTurn)}</h1>
          <p className="versus">You play {side === WHITE ? 'white' : 'black'}. The computer plays at {LEVELS[level].name.toLowerCase()} level.</p>
          <Captured position={position} />
          <Moves written={written} shown={shown} onLook={(n) => setLooking(n === moves.length ? null : n)} />
          <div className="actions">
            <button type="button" onClick={undo} disabled={!canUndo}>Take back</button>
            <button type="button" onClick={() => setTurned(!turned)}>Turn board</button>
            {over
              ? <button type="button" onClick={() => download(game, written, ended)}>Download game</button>
              : <Confirm label="Resign" sure="Really resign?" disabled={!moves.length} onYes={() => setGame({ ...game, resigned: true })} />}
          </div>
          {notStored && <p className="warning" role="alert">This browser is not storing data, so your games will be gone when you close the page.</p>}
          <NewGame level={level} onStart={(s, l) => start(newGame(s, l))} />
          <Saves saves={saves} current={game.id}
            onOpen={(save) => {
              const opened = open(save);
              if (opened) start(opened);
            }}
            onDelete={(id) => setSaves((all) => all.map((s) => (s.id === id ? { ...s, moves: '', deleted: true, updated: new Date().toISOString() } : s)))} />
          {hasAccounts && <Account saves={saves} onSaves={setSaves} onLeave={leave} />}
        </section>
      </main>
    </div>
  );
}

function headline(game: Game, now: Position, ended: Result | null, myTurn: boolean) {
  if (ended?.by === 'checkmate') return ended.winner === game.side ? 'Checkmate. You win.' : 'Checkmate. You lose.';
  if (ended) return ended.by === 'stalemate' ? 'Stalemate. A draw.' : `A draw by ${ended.by}.`;
  if (game.resigned) return 'You resigned.';
  if (!myTurn) return 'Thinking';
  return now.inCheck() ? 'You are in check.' : 'Your move.';
}

/** What each side has lost, compared with the start. */
function Captured({ position }: { position: Position }) {
  const lost = useMemo(() => {
    const left = new Array(16).fill(0);
    for (const piece of position.board) left[piece]++;
    return [WHITE, BLACK].map((s) => [5, 4, 3, 2, 1].flatMap((kind) => Array(Math.max(0, [0, 8, 2, 2, 2, 1][kind] - left[kind + s * 8])).fill(kind + s * 8) as number[]));
  }, [position]);
  if (!lost[0].length && !lost[1].length) return null;
  return (
    <div className="captured">
      {lost.map((pieces, i) => pieces.length > 0 && (
        <p key={i} aria-label={`${i ? 'Black' : 'White'} pieces taken: ${pieces.length}`}>{pieces.map((p, n) => <Piece key={`${sideOf(p)}${kindOf(p)}${n}`} piece={p} />)}</p>
      ))}
    </div>
  );
}

function Moves({ written, shown, onLook }: { written: string[]; shown: number; onLook: (n: number) => void }) {
  const list = useRef<HTMLOListElement>(null);
  useEffect(() => {
    const current = list.current?.querySelector<HTMLElement>('[aria-current]');
    if (list.current && current) list.current.scrollTop = current.offsetTop - list.current.clientHeight / 2;
  }, [shown, written.length]);
  if (!written.length) return null;
  return (
    <ol className="moves" ref={list} aria-label="Moves. Pick one to look back.">
      {written.map((text, i) => (
        <li key={i}>
          {i % 2 === 0 && <span className="number">{i / 2 + 1}</span>}
          <button type="button" aria-current={shown === i + 1 ? 'step' : undefined} onClick={() => onLook(i + 1)}>{text}</button>
        </li>
      ))}
    </ol>
  );
}

function NewGame({ level, onStart }: { level: Level; onStart: (side: Side, level: Level) => void }) {
  const [side, setSide] = useState<'white' | 'black' | 'random'>('white');
  const [chosen, setChosen] = useState(level);
  return (
    <form className="new" onSubmit={(event) => {
      event.preventDefault();
      onStart(side === 'random' ? (Math.random() < 0.5 ? WHITE : BLACK) : side === 'white' ? WHITE : BLACK, chosen);
    }}>
      <h2>New game</h2>
      <label>Opponent
        <select value={chosen} onChange={(e) => setChosen(e.target.value as Level)}>
          {Object.entries(LEVELS).map(([id, { name }]) => <option key={id} value={id}>{name}</option>)}
        </select>
      </label>
      <label>You play
        <select value={side} onChange={(e) => setSide(e.target.value as typeof side)}>
          <option value="white">White</option>
          <option value="black">Black</option>
          <option value="random">Either</option>
        </select>
      </label>
      <button type="submit" className="main">Start</button>
    </form>
  );
}

function Saves({ saves, current, onOpen, onDelete }: { saves: SavedGame[]; current: string; onOpen: (save: SavedGame) => void; onDelete: (id: string) => void }) {
  const others = saves.filter((s) => !s.deleted && s.id !== current);
  if (!others.length) return null;
  return (
    <section className="saves">
      <h2>Saved games</h2>
      <ul>
        {others.map((save) => (
          <li key={save.id}>
            <button type="button" className="open" onClick={() => onOpen(save)}>
              {describe(save)}
              <small>{LEVELS[save.level].name}, move {Math.ceil(save.moves.split(' ').length / 2)}, {new Date(save.updated).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}</small>
            </button>
            <Confirm label="Delete" sure="Really delete?" onYes={() => onDelete(save.id)} />
          </li>
        ))}
      </ul>
    </section>
  );
}

function describe({ result, side }: SavedGame) {
  if (result === '*') return 'Not finished';
  if (result === '1/2-1/2') return 'Draw';
  return (result === '1-0') === (side === WHITE) ? 'You won' : 'You lost';
}

/** A button that asks once more before it does something that can't be taken back. */
function Confirm({ label, sure, disabled, onYes }: { label: string; sure: string; disabled?: boolean; onYes: () => void }) {
  const [asked, setAsked] = useState(false);
  return (
    <button type="button" className={asked ? 'sure' : ''} disabled={disabled} onBlur={() => setAsked(false)}
      onClick={() => {
        if (asked) onYes();
        setAsked(!asked);
      }}>{asked ? sure : label}</button>
  );
}

function download(game: Game, written: string[], ended: Result | null) {
  const computer = `Computer (${LEVELS[game.level].name})`;
  const text = pgn(written, {
    white: game.side === WHITE ? 'You' : computer, black: game.side === BLACK ? 'You' : computer, date: new Date(), result: resultOf(game, ended),
  });
  const url = URL.createObjectURL(new Blob([text], { type: 'application/x-chess-pgn' }));
  Object.assign(document.createElement('a'), { href: url, download: 'game.pgn' }).click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
