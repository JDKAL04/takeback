import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Account } from './Account.tsx';
import { Board } from './Board.tsx';
import { hasAccounts } from './cloud.ts';
import { askComputer } from './computer.ts';
import { pgn, san } from './engine/notation.ts';
import { LEVELS, STYLES, type Level, type Style } from './engine/player.ts';
import { BLACK, Position, WHITE, sideOf, kindOf, type Move, type Result, type Side } from './engine/position.ts';
import { loadAll, readMoves, storeAll, writeMove, type SavedGame } from './saves.ts';
import { Piece } from './pieces.tsx';
import { PuzzleList, PuzzleView, usePuzzles, type Puzzle } from './Puzzles.tsx';
import type { Problem } from './Practice.tsx';
// Each section loads its code only when it is opened, so the first page is quicker.
const Practice = lazy(() => import('./Practice.tsx').then((m) => ({ default: m.Practice })));
const Learn = lazy(() => import('./learn/Learn.tsx').then((m) => ({ default: m.Learn })));
const RunTab = lazy(() => import('./run/Run.tsx').then((m) => ({ default: m.RunTab })));
const Credits = lazy(() => import('./Credits.tsx').then((m) => ({ default: m.Credits })));
import { NowPlaying } from './NowPlaying.tsx';
import { playCalmPlaylist, saveSettings, useSoundSettings } from './run/sound.ts';

type Tab = 'play' | 'puzzles' | 'learn' | 'run' | 'credits';
const HASH: Record<Tab, string> = { play: 'play', puzzles: 'puzzles', learn: 'learn', run: 'roguelite', credits: 'credits' };
/** The roguelite is the main mode: it is what the site opens on. Plain chess is at #play. */
const HOME: Tab = 'run';
const tabFromHash = (): Tab => (Object.keys(HASH) as Tab[]).find((t) => `#${HASH[t]}` === location.hash) ?? HOME;
const TABS: [Tab, string][] = [['run', 'Roguelite'], ['play', 'Play'], ['puzzles', 'Puzzles'], ['learn', 'Learn']];

interface Game {
  id: string;
  side: Side;
  level: Level;
  style: Style;
  moves: Move[];
  resigned: boolean;
  takebacks: number;
  /** The computer thinks as long as the person took for their last move. */
  mirror: boolean;
}

const NONE: Move[] = [];
const newGame = (side: Side, level: Level, style: Style = 'plain', mirror = false): Game =>
  ({ id: crypto.randomUUID(), side, level, style, moves: [], resigned: false, takebacks: 0, mirror });

/** What the New game form offers next time. Each game keeps its own. */
const MIRROR = 'chess.mirror';
const CONTRAST = 'chess.contrast';
const THEME = 'chess.theme';
const remembered = (key: string) => {
  try {
    return localStorage.getItem(key) === 'on';
  } catch {
    return false;
  }
};
const remember = (key: string, on: boolean) => {
  try {
    localStorage.setItem(key, on ? 'on' : 'off');
  } catch { /* only a setting */ }
};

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
  return { id, side, level, style: save.style ?? 'plain', moves, resigned: save.result !== '*' && !positionAfter(moves).result(), takebacks: save.takebacks ?? 0, mirror: save.mirror ?? false };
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
  const [mirrorNext, setMirrorNext] = useState(() => remembered(MIRROR));
  const [contrast, setContrast] = useState(() => remembered(CONTRAST));
  const [dark, setDark] = useState(() => {
    try {
      return localStorage.getItem(THEME) !== 'light';
    } catch {
      return true;
    }
  });
  useEffect(() => {
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#0f2f35' : '#eaf1f0');
    try {
      localStorage.setItem(THEME, dark ? 'dark' : 'light');
    } catch { /* only a setting */ }
  }, [dark]);
  const [puzzle, setPuzzle] = useState<Puzzle | null>(null);
  const sound = useSoundSettings();
  // The section lives in the address (#roguelite), so a refresh stays put, Back works, and a section can be linked to.
  const [tab, setTab] = useState<Tab>(tabFromHash);
  useEffect(() => {
    const follow = () => setTab(tabFromHash());
    window.addEventListener('hashchange', follow);
    return () => window.removeEventListener('hashchange', follow);
  }, []);
  useEffect(() => {
    const hash = tab === HOME ? '' : `#${HASH[tab]}`;
    if (location.hash !== hash) history.pushState(null, '', hash || location.pathname);
  }, [tab]);
  const [problems, setProblems] = useState<Problem[] | null>(null);
  useEffect(() => {
    if (tab !== 'puzzles' || problems) return;
    void import('./data/puzzles.json').then(({ default: all }) => setProblems(all as Problem[]));
  }, [tab, problems]);
  const { waiting, looking: lookingThrough, finish } = usePuzzles(saves);
  const spent = useRef(0); // milliseconds the person took for their last move
  const turnStarted = useRef(0);

  const { moves, side, level, style, mirror } = game;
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
  const playMine = (move: Move) => {
    spent.current = performance.now() - turnStarted.current;
    play(move);
  };
  useEffect(() => {
    if (myTurn) turnStarted.current = performance.now();
  }, [myTurn, moves.length, game.id]);
  const mirrorTime = Math.min(30_000, Math.max(200, spent.current));

  useEffect(() => {
    if (over || now.turn === side) return;
    return askComputer(moves, level, { style, time: mirror && spent.current ? mirrorTime : undefined }, play);
    // mirrorTime is read when the computer's turn starts; it changing later must not restart the search
  }, [moves, side, level, style, mirror, over, now, play]);

  useEffect(() => {
    document.documentElement.toggleAttribute('data-contrast', contrast);
    remember(CONTRAST, contrast);
  }, [contrast]);

  // Save after every change. An untouched game is not worth keeping.
  const lastSaved = useRef('');
  useEffect(() => {
    if (!moves.length) return;
    const save = { id: game.id, side, level, style, mirror, moves: moves.map(writeMove).join(' '), result: resultOf(game, ended), takebacks: game.takebacks };
    const text = JSON.stringify(save);
    if (text === lastSaved.current) return;
    lastSaved.current = text;
    setSaves((all) => {
      const old = all.find((s) => s.id === save.id);
      if (old && old.moves === save.moves && old.result === save.result && old.takebacks === save.takebacks) return all;
      return [{ ...save, updated: new Date().toISOString() }, ...all.filter((s) => s.id !== save.id)];
    });
  }, [game, ended, moves, side, level, style, mirror]);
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
    setGame((g) => ({ ...g, moves: g.moves.slice(0, Math.max(0, g.moves.length - back)), resigned: false, takebacks: g.takebacks + 1 }));
  };
  const leave = () => {
    lastSaved.current = '';
    setSaves([]);
    start(newGame(WHITE, 'casual'));
  };
  const canUndo = moves.length > (side === WHITE ? 0 : 1);
  // Keyboard: Ctrl+Z (or Backspace) takes back, T turns the board. Typing in a field is left alone.
  const keys = useRef({ undo, canUndo, turn: () => setTurned((t) => !t) });
  keys.current = { undo, canUndo, turn: () => setTurned((t) => !t) };
  useEffect(() => {
    if (tab !== 'play') return;
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      if (target.closest('input, textarea, select') || e.altKey) return;
      if (((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') || (e.key === 'Backspace' && !e.ctrlKey && !e.metaKey)) {
        if (keys.current.canUndo) { e.preventDefault(); keys.current.undo(); }
      } else if (e.key.toLowerCase() === 't' && !e.ctrlKey && !e.metaKey) keys.current.turn();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [tab]);
  const contrastSwitch = (
    <label className="switch"><input type="checkbox" checked={contrast} onChange={(e) => setContrast(e.target.checked)} /> High-contrast board</label>
  );

  // Calm lofi in every chess mode. The roguelite chooses its own music, so it is left to it.
  const runTab = tab === 'run';
  useEffect(() => {
    if (!runTab && sound.music) playCalmPlaylist();
  }, [runTab, sound.music]);

  const tabs = (
    <nav className="tabs" aria-label="Sections">
      <span className="brand">Takeback</span>
      {TABS.map(([id, label]) => (
        <button key={id} type="button" aria-current={tab === id ? 'page' : undefined} onClick={() => {
          setPuzzle(null);
          setTab(id);
          window.scrollTo(0, 0);
        }}>{label}</button>
      ))}
      <span className="sound-settings">
        <button type="button" className="mute" aria-pressed={!sound.music} onClick={() => saveSettings({ ...sound, music: !sound.music })}>{sound.music ? 'Mute music' : 'Music off'}</button>
        <button type="button" className="mute" aria-pressed={!sound.sounds} onClick={() => saveSettings({ ...sound, sounds: !sound.sounds })}>{sound.sounds ? 'Mute sounds' : 'Sounds off'}</button>
      </span>
      <button type="button" className="theme" aria-pressed={dark} onClick={() => setDark(!dark)}>{dark ? 'Dark mode: on' : 'Dark mode: off'}</button>
      <button type="button" className="source" aria-current={tab === 'credits' ? 'page' : undefined} onClick={() => { setPuzzle(null); setTab('credits'); window.scrollTo(0, 0); }}>Credits</button>
    </nav>
  );
  // One header for every section, above the board, so on a phone it is the first thing on the page.
  const page = (content: ReactNode) => <div className="app"><header className="site-head">{tabs}<NowPlaying /></header><Suspense fallback={<main />}>{content}</Suspense></div>;

  if (tab === 'credits') return page(<Credits />);
  if (tab === 'run') return <div className="app"><Suspense fallback={<header className="site-head">{tabs}</header>}><RunTab tabs={tabs} dark={dark} /></Suspense></div>;

  if (tab === 'learn') {
    return page(
        <Learn tabs={null} onPlayFrom={(from, playAs) => {
          start({ ...newGame(playAs, level, 'plain', mirrorNext), moves: from });
          setTab('play');
        }} />,
    );
  }

  if (tab === 'puzzles' && !puzzle) {
    const own = <PuzzleList waiting={waiting} looking={lookingThrough} onStart={() => setPuzzle(waiting[0])} />;
    return page(problems ? <Practice problems={problems} tabs={null} extra={own} /> : <main><section className="side"><p className="versus">Loading puzzles.</p></section></main>);
  }

  if (puzzle) {
    const next = waiting.find((p) => p.save.id !== puzzle.save.id || p.index !== puzzle.index);
    return page(
      <PuzzleView key={puzzle.save.id + puzzle.index} puzzle={puzzle} onDone={() => finish(puzzle)}
        onNext={next && (() => setPuzzle(next))} onLeave={() => setPuzzle(null)} tabs={null} />,
    );
  }

  return page(
      <main>
        <Board position={position} view={(side ^ (turned ? 1 : 0)) as Side} lastMove={moves[shown - 1]} moves={possible} onMove={playMine} />
        <section className="side" aria-label="Game">
          <h1 aria-live="polite">{headline(game, now, ended, myTurn)}</h1>
          <p className="versus">
            You play {side === WHITE ? 'white' : 'black'}. The computer plays at {LEVELS[level].name.toLowerCase()} level ({LEVELS[level].rating}).
            {style !== 'plain' && <> Its personality: <b>{STYLES[style].name}</b>. {STYLES[style].about}</>}
            {mirror && ` It thinks as long as you took for your last move${spent.current ? ` (${(mirrorTime / 1000).toFixed(1)} s)` : ''}, so it plays stronger than its level when you think long.`}
          </p>
          <Record saves={saves} game={game} />
          <Captured position={position} />
          <Moves written={written} shown={shown} onLook={(n) => setLooking(n === moves.length ? null : n)} />
          <div className="actions">
            <button type="button" onClick={undo} disabled={!canUndo} aria-keyshortcuts="Control+Z Backspace">Take back <kbd>Ctrl Z</kbd></button>
            <button type="button" onClick={() => setTurned(!turned)} aria-keyshortcuts="T">Turn board <kbd>T</kbd></button>
            {over
              ? <button type="button" onClick={() => download(game, written, ended)}>Download game</button>
              : <Confirm label="Resign" sure="Really resign?" disabled={!moves.length} onYes={() => setGame({ ...game, resigned: true })} />}
          </div>
          {notStored && <p className="warning" role="alert">This browser is not storing data, so your games will be gone when you close the page.</p>}
          <NewGame level={level} style={style} mirror={mirrorNext} onStart={(s, l, st, m) => {
            setMirrorNext(m);
            remember(MIRROR, m);
            start(newGame(s, l, st, m));
          }} />
          <Saves saves={saves} current={game.id}
            onOpen={(save) => {
              const opened = open(save);
              if (opened) start(opened);
            }}
            onDelete={(id) => setSaves((all) => all.map((s) => (s.id === id ? { ...s, moves: '', deleted: true, updated: new Date().toISOString() } : s)))} />
          {hasAccounts && <Account saves={saves} onSaves={setSaves} onLeave={leave} />}
          {contrastSwitch}
        </section>
      </main>,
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

function NewGame({ level, style, mirror, onStart }: { level: Level; style: Style; mirror: boolean; onStart: (side: Side, level: Level, style: Style, mirror: boolean) => void }) {
  const [side, setSide] = useState<'white' | 'black' | 'random'>('white');
  const [chosen, setChosen] = useState(level);
  const [manner, setManner] = useState(style);
  const [mirrored, setMirrored] = useState(mirror);
  return (
    <form className="new" onSubmit={(event) => {
      event.preventDefault();
      onStart(side === 'random' ? (Math.random() < 0.5 ? WHITE : BLACK) : side === 'white' ? WHITE : BLACK, chosen, manner, mirrored);
    }}>
      <h2>New game</h2>
      <label>Strength
        <select value={chosen} onChange={(e) => setChosen(e.target.value as Level)}>
          {Object.entries(LEVELS).map(([id, { name, rating }]) => <option key={id} value={id}>{name}, {rating}</option>)}
        </select>
      </label>
      <label>Manner
        <select value={manner} onChange={(e) => setManner(e.target.value as Style)}>
          {Object.entries(STYLES).map(([id, { name }]) => <option key={id} value={id}>{name}</option>)}
        </select>
      </label>
      <label>You play
        <select value={side} onChange={(e) => setSide(e.target.value as typeof side)}>
          <option value="white">White</option>
          <option value="black">Black</option>
          <option value="random">Either</option>
        </select>
      </label>
      <label className="switch wide"><input type="checkbox" checked={mirrored} onChange={(e) => setMirrored(e.target.checked)} /> The computer takes as long as you did</label>
      <p className="hint">{STYLES[manner].about}{manner !== 'plain' && ` How to beat it: ${STYLES[manner].tip}`}</p>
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
              <small>{opponentName(save.level, save.style ?? 'plain', save.mirror)}, move {Math.ceil(save.moves.split(' ').length / 2)}, {new Date(save.updated).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}</small>
            </button>
            <Confirm label="Delete" sure="Really delete?" onYes={() => onDelete(save.id)} />
          </li>
        ))}
      </ul>
    </section>
  );
}

const opponentName = (level: Level, style: Style, mirror?: boolean) =>
  `${LEVELS[level].name}${style === 'plain' ? '' : `, ${STYLES[style].name.toLowerCase()}`}${mirror ? ', your clock' : ''}`;

const won = (save: SavedGame) => save.result !== '*' && save.result !== '1/2-1/2' && (save.result === '1-0') === (save.side === WHITE);
const lost = (save: SavedGame) => save.result !== '*' && save.result !== '1/2-1/2' && !won(save);

/** The person's history with this exact opponent, from the saved games. Take-backs count in it. */
function Record({ saves, game }: { saves: SavedGame[]; game: Game }) {
  const past = saves.filter((s) => !s.deleted && s.id !== game.id && s.result !== '*' && s.level === game.level && (s.style ?? 'plain') === game.style && (s.mirror ?? false) === game.mirror);
  if (!past.length) return null;
  const wins = past.filter(won).length;
  const losses = past.filter(lost).length;
  const draws = past.length - wins - losses;
  const backs = past.reduce((sum, s) => sum + (s.takebacks ?? 0), 0);
  const last = past[0].takebacks ?? 0; // saves are newest first
  return (
    <p className="record">
      Against this opponent: {wins} won, {losses} lost{draws ? `, ${draws} drawn` : ''}.
      {' '}{backs ? `You took back ${backs === 1 ? 'one move' : `${backs} moves`} in those games${last ? `, ${last} of them last time` : ''}.` : 'You never took a move back.'}
      {game.takebacks > 0 && ` This game: ${game.takebacks}.`}
    </p>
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
  const computer = `Computer (${opponentName(game.level, game.style, game.mirror)})`;
  const text = pgn(written, {
    white: game.side === WHITE ? 'You' : computer, black: game.side === BLACK ? 'You' : computer, date: new Date(), result: resultOf(game, ended),
  });
  const url = URL.createObjectURL(new Blob([text], { type: 'application/x-chess-pgn' }));
  Object.assign(document.createElement('a'), { href: url, download: 'game.pgn' }).click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
