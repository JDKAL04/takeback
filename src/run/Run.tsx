/** The run mode's screens: the start, the route, the fight, the shop, and the end of a run. */
import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { RunAccount } from '../Account.tsx';
import { Board } from '../Board.tsx';
import { NowPlaying } from '../NowPlaying.tsx';
import { PieceSkins } from '../PieceSkins.tsx';
import EXPECTED from './expect.json';
import { hasAccounts, pullProgress, pushProgress, watchAccount } from '../cloud.ts';
import { askRunMove } from '../computer.ts';
import { STYLES } from '../engine/player.ts';
import { BLACK, KING, WHITE, type Move, type Position } from '../engine/position.ts';
import { Piece } from '../pieces.tsx';
import {
  BOSSES, CHAPTERS, DIFFICULTIES, FINAL, NAMES, POWER_TEXT, UPGRADES, afterFight, buy, buyUpgrade, chapterOf, countFight, countRun,
  fightFor, fightOver, isBoss, material, moveLimit, trades, newRun, owned, positionFor, readMeta, reroll, rerollPrice, reward, room, starsFor, survivors,
  mergeMeta, type Fight, type FightRecord, type Meta, type Run,
} from './run.ts';
import { play, playFightMusic, playTrack, stopMusic, useSoundSettings } from './sound.ts';

const kinds = (powers: number) => [1, 2, 3, 4, 5, 6].filter((k) => powers & (1 << k));

/** The rules of one fight: first what is special about this one, then what holds in every fight. */
function rulesFor(fight: Fight, run: Run): { special: string[]; common: string[] } {
  const { size } = fight;
  const style = STYLES[fight.style];
  return {
    special: [
      `${size === 8 ? "An" : "A"} ${size} by ${size} board, and ${moveLimit(size)} moves each. When the moves run out, whoever has done better from trades wins: what you have taken minus what you have lost (pawn 1, knight and bishop 3, rook 5, queen 9). Even trades are a draw.`,
      ...(size === 8 ? [] : ['No castling on a board this small.']),
      ...(size >= 6 ? [] : ['Pawns only ever step one square.']),
      ...kinds(fight.enemyPowers).map((k) => `The computer's power: ${POWER_TEXT[k].replace('Your king', 'Its king')}`),
      ...kinds(run.powers).map((k) => `Your power: ${POWER_TEXT[k]}`),
      `Its personality is ${style.name}: ${style.about} How to beat it: ${style.tip}`,
      `A win pays ${reward(run.level)} coins.`,
    ],
    common: [
      'You are white and move first.',
      'You win at once by checkmate, or by taking every piece except the king.',
      `A loss or a draw costs a heart (you have ${run.hearts}), and you play this fight again with your army as it was.`,
      ...(size === 8 ? ['Castling works as usual.'] : []),
      ...(size >= 6 ? ['Pawns may step two squares on their first move.'] : []),
      'Pawns that reach the far row become any piece you choose, and stay that piece for the rest of the run.',
      'Pieces you lose are gone for the rest of the run.',
    ],
  };
}

function Rules({ fight, run }: { fight: Fight; run: Run }) {
  const { special, common } = rulesFor(fight, run);
  return (
    <section className="fight-rules">
      <h2>What is different in this fight</h2>
      <ul className="rules special">{special.map((rule) => <li key={rule}>{rule}</li>)}</ul>
      <h3>The usual rules</h3>
      <ul className="rules common">{common.map((rule) => <li key={rule}>{rule}</li>)}</ul>
    </section>
  );
}

/** CC0 chiptunes by Juhani Junkala, from OpenGameArt (see the credits). */
const TRACKS = { home: '/music/home.ogg', shop: '/music/shop.ogg' };
const RUN = 'chess.run';
const META = 'chess.meta';
const STAMP = 'chess.runStamp';
const NONE: Move[] = [];

interface Saved { run: Run; moves: Move[] }
/** What the account keeps: one copy of everything, with the time of the last change. */
interface Synced { meta: Meta; saved: Saved | null; updated: string }
function load<T>(key: string): T | null {
  try {
    return JSON.parse(localStorage.getItem(key) ?? 'null') as T | null;
  } catch {
    return null;
  }
}
function store(key: string, value: unknown) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(value));
  } catch { /* the run still works until the page closes */ }
}

/** The colours of each chapter. The run starts on the board's light square and ends in the dark of the table. */
const THEMES = [
  { ground: '#f2c597', ink: '#16353a', soft: '#5b4a3e', accent: '#a83a25', onAccent: '#fff4e8', panel: '#f7d6b3' },
  { ground: '#e49a6a', ink: '#14262a', soft: '#4d3123', accent: '#0f3a40', onAccent: '#fff4e8', panel: '#eab089' },
  { ground: '#c4513a', ink: '#fff2e3', soft: '#fbd9c4', accent: '#ffe27a', onAccent: '#3a1c10', panel: '#b5452f' },
  { ground: '#7d2f25', ink: '#fbeee0', soft: '#ecc5b4', accent: '#f0bf8e', onAccent: '#3a1c10', panel: '#6c271e' },
  { ground: '#3a1c24', ink: '#fbeee0', soft: '#d8bcc0', accent: '#ffe27a', onAccent: '#3a1c24', panel: '#4a2530' },
  { ground: '#0a2429', ink: '#fbeee0', soft: '#a9c2c1', accent: '#f07050', onAccent: '#1a0d08', panel: '#103238' },
];
/** In dark mode every chapter sits on a dark ground, and its light colour becomes the accent. */
function themeFor(level: number, dark = false): CSSProperties {
  const index = Math.min(CHAPTERS.indexOf(CHAPTERS.find((c) => c.kind === chapterOf(level).kind)!), THEMES.length - 1);
  const here = THEMES[index];
  const next = THEMES[Math.min(index + 1, THEMES.length - 1)];
  // Within a chapter the colours lean a little further towards the next one with each fight.
  const chapter = chapterOf(level);
  const lean = level > FINAL ? 30 : Math.round(((level - chapter.first) / Math.max(1, chapter.last - chapter.first + 1)) * 35);
  const mix = (a: string, b: string) => `color-mix(in oklab, ${a}, ${b} ${lean}%)`;
  if (dark) {
    const ground = `color-mix(in oklab, ${mix(here.ground, next.ground)}, #0a1517 78%)`;
    return {
      '--ground': ground, '--panel': `color-mix(in oklab, ${here.ground}, #0a1517 64%)`, '--ink': '#fbeee0', '--soft': '#cdbfb3',
      '--accent': index < 2 ? here.ground : here.accent, '--on-accent': '#1a0f0b',
    } as CSSProperties;
  }
  return { '--ground': mix(here.ground, next.ground), '--ink': here.ink, '--soft': here.soft, '--accent': here.accent, '--on-accent': here.onAccent, '--panel': mix(here.panel, next.panel) } as CSSProperties;
}

const reduced = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/** A number that counts to its new value instead of jumping. */
function Count({ value }: { value: number }) {
  const [shown, setShown] = useState(value);
  const from = useRef(value);
  useEffect(() => {
    if (reduced()) {
      setShown(value);
      return;
    }
    const start = performance.now();
    const begin = from.current;
    let frame = 0;
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / 600);
      const eased = 1 - (1 - t) ** 3;
      setShown(Math.round(begin + (value - begin) * eased));
      if (t < 1) frame = requestAnimationFrame(tick);
      else from.current = value;
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [value]);
  return <span className="count">{shown}</span>;
}

function Army({ kinds, black, label }: { kinds: number[]; black?: boolean; label: string }) {
  return (
    <p className="army" aria-label={`${label}: ${kinds.length ? kinds.map((k) => NAMES[k]).join(', ') : 'only the king'}`}>
      <span><Piece piece={KING + (black ? 8 : 0)} /></span>
      {kinds.map((k, i) => <span key={i} style={{ '--i': i } as CSSProperties}><Piece piece={k + (black ? 8 : 0)} /></span>)}
    </p>
  );
}

/**
 * A boss's turning 3D sprite: 16 frames in one strip (made by tools/boss-sprites.py), stepped through with CSS so the
 * page draws nothing itself.
 */
function BossSprite({ id, size = 'large' }: { id: string; size?: 'large' | 'medium' }) {
  return (
    <span className={`boss-sprite ${size}`} aria-hidden="true">
      <img src={`/sprites/${id}.png`} alt="" width={832} height={96} decoding="async" />
    </span>
  );
}

/** The ordinary fights of a chapter share one sprite: the chapter's piece. */
const ORDINARY = ['pawn', 'knight', 'bishop', 'rook', 'queen'];
const spriteFor = (fight: Fight, level: number) =>
  fight.boss?.id ?? ORDINARY[CHAPTERS.findIndex((c) => c.kind === chapterOf(level).kind)] ?? 'queen';

function HeartIcon() {
  return (
    <svg className="heart-icon" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 21s-7.5-4.6-9.6-9.4C.9 8.1 3 4 6.9 4c2.2 0 3.8 1.2 5.1 3 1.3-1.8 2.9-3 5.1-3C21 4 23.1 8.1 21.6 11.6 19.5 16.4 12 21 12 21z" />
    </svg>
  );
}

/** What the dot on a piece means, shown wherever a side in this fight has a power. */
function PowerKey({ powers }: { powers: number }) {
  return powers ? <p className="power-key"><span className="power-dot" aria-hidden="true" /> A dot on a piece means it has a power. The rules below say what each power does.</p> : null;
}

function Readouts({ run }: { run: Run }) {
  return (
    <dl className="readouts">
      <div><dt>Level</dt><dd><Count value={run.level} />{run.level <= FINAL && <small>/{FINAL}</small>}</dd></div>
      <div className={run.hearts === 1 ? 'low' : ''}><dt>Hearts</dt><dd key={run.hearts} className="heart"><HeartIcon /><Count value={run.hearts} /></dd></div>
      <div><dt>Coins</dt><dd><Count value={run.coins} /></dd></div>
    </dl>
  );
}

/**
 * Each chapter's route is drawn in its piece's own move: pawns straight on, knights in L-shapes, bishops on the
 * diagonal, rooks in long straight runs, queens in all of those, and the king one step.
 */
const SHAPES: Record<number, [number, number][]> = {
  1: [[1, 0]],
  2: [[2, 1], [2, -1]],
  3: [[1, 1], [1, -1]],
  4: [[2, 0], [0, 1], [2, 0], [0, -1]],
  5: [[1, 1], [2, 0], [1, -1]],
  6: [[1, 0]],
};
function routePoints(level: number) {
  const chapter = chapterOf(level);
  const steps = chapter.last - chapter.first + 1;
  const shape = SHAPES[chapter.kind];
  const points: [number, number][] = [[0, 0]];
  for (let i = 1; i < Math.max(steps, 2); i++) {
    const [dx, dy] = shape[(i - 1) % shape.length];
    const [x, y] = points[i - 1];
    points.push([x + dx, y - dy]);
  }
  const xs = points.map((p) => p[0]);
  const ys = points.map((p) => p[1]);
  const [minX, maxX, minY] = [Math.min(...xs), Math.max(...xs), Math.min(...ys)];
  const scale = Math.min(900 / Math.max(1, maxX - minX), 140);
  // Keep the drawing's own proportions: the top margin leaves room for the king riding above the line.
  return points.slice(0, steps).map(([x, y]) => [50 + (x - minX) * scale + (900 - (maxX - minX) * scale) / 2, 70 + (y - minY) * scale] as [number, number]);
}

/** The chapter's route. The leg to the current fight draws itself when you arrive, with your king riding it. */
function Route({ level }: { level: number }) {
  const chapter = chapterOf(level);
  const points = useMemo(() => routePoints(level), [level]);
  const here = level - chapter.first;
  const leg = useRef<SVGPathElement>(null);
  const rider = useRef<SVGGElement>(null);
  useEffect(() => {
    const path = leg.current;
    const marker = rider.current;
    if (!path || !marker) return;
    const place = (k: number) => {
      path.style.strokeDashoffset = String(1 - k);
      const point = path.getPointAtLength(path.getTotalLength() * k);
      marker.setAttribute('transform', `translate(${point.x} ${point.y})`);
    };
    if (reduced() || here === 0) {
      place(1);
      return;
    }
    const start = performance.now();
    let frame = 0;
    const tick = (now: number) => {
      const t = Math.min(1, (now - start - 250) / 900);
      place(1 - (1 - Math.max(0, t)) ** 3);
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [here, level]);
  const line = (from: number, to: number) => points.slice(from, to + 1).map(([x, y], i) => `${i ? 'L' : 'M'}${x} ${y}`).join(' ');
  return (
    <svg className="route" viewBox={`0 0 1000 ${Math.max(...points.map((p) => p[1])) + 40}`} role="img" aria-label={`${chapter.name}: fight ${here + 1} of ${points.length}.`}>
      <path className="ghost" d={line(0, points.length - 1)} />
      {here > 0 && <path className="done" d={line(0, here - 1)} />}
      {here > 0 && <path className="leg" ref={leg} pathLength={1} d={line(here - 1, here)} />}
      {points.map(([x, y], i) => {
        const boss = isBoss(chapter.first + i);
        return (
          <g key={i} className={`stop${i < here ? ' cleared' : ''}${i === here ? ' current' : ''}${boss ? ' boss' : ''}`} transform={`translate(${x} ${y})`}>
            <circle r={boss ? 17 : 9} />
            {boss && <text y="5">{NAMES[chapter.kind][0].toUpperCase()}</text>}
          </g>
        );
      })}
      <g ref={rider} className="rider" transform={`translate(${points[here][0]} ${points[here][1]})`}>
        <circle r="22" className="halo" />
        <svg x="-21" y="-62" width="42" height="42" overflow="visible"><Piece piece={KING} /></svg>
      </g>
    </svg>
  );
}

export function RunTab({ tabs, dark }: { tabs: ReactNode; dark: boolean }) {
  const [meta, setMeta] = useState<Meta>(() => readMeta(load<Meta>(META)));
  const [saved, setSaved] = useState<Saved | null>(() => load<Saved>(RUN));
  const [difficulty, setDifficulty] = useState(() => saved?.run.difficulty ?? 0);
  const [email, setEmail] = useState<string | null>(null);
  const [summary, setSummary] = useState<{ stars: number; run: Run } | null>(null);
  const [home, setHome] = useState(true); // the roguelite's own home: start, continue, upgrades, stats
  const [fighting, setFighting] = useState(false);
  const sound = useSoundSettings();
  const musicOn = sound.music > 0;

  useEffect(() => store(META, meta), [meta]);
  useEffect(() => store(RUN, saved), [saved]);

  // With an account, everything follows the player: stars, upgrades, stats and the run in progress. Each change here
  // gets a time, and when the account and this browser disagree, the newer copy wins.
  const [stamp, setStamp] = useState(() => load<string>(STAMP) ?? new Date(0).toISOString());
  // Only a real difference counts as a change: not opening the page, and not a copy that just came from the account.
  const known = useRef(JSON.stringify([meta, saved]));
  const synced = useRef(false);
  const [choice, setChoice] = useState<Saved | null>(null); // the account's run, when it differs from this browser's
  useEffect(() => {
    const now = JSON.stringify([meta, saved]);
    if (now === known.current) return;
    known.current = now;
    const time = new Date().toISOString();
    setStamp(time);
    store(STAMP, time);
  }, [meta, saved]);
  useEffect(() => {
    if (!hasAccounts) return;
    let stop: (() => void) | undefined;
    void watchAccount(setEmail).then((unwatch) => { stop = unwatch; });
    return () => stop?.();
  }, []);
  useEffect(() => {
    synced.current = false;
    if (!email) return;
    void pullProgress<Synced>().then((theirs) => {
      if (theirs?.meta) {
        // Stars, upgrades and stats merge, so nothing earned on another device is lost. Two different runs in
        // progress can't be merged, so the player chooses between them on the roguelite's home.
        setMeta((mine) => mergeMeta(mine, readMeta(theirs.meta)));
        const other = theirs.saved ?? null;
        setSaved((mine) => {
          if (!mine) return other;
          if (other && JSON.stringify(other) !== JSON.stringify(mine)) setChoice(other);
          return mine;
        });
        setHome(true);
        setFighting(false);
      }
      synced.current = true;
      setPush((n) => n + 1);
    }).catch(() => undefined);
    // Only when the account changes.
  }, [email]);
  const [push, setPush] = useState(0);
  useEffect(() => {
    if (!email || !synced.current) return;
    const wait = setTimeout(() => void pushProgress({ meta, saved, updated: stamp }).catch(() => undefined), 1500); // one request for a move and its answer
    return () => clearTimeout(wait);
  }, [email, stamp, push]);

  const run = saved?.run ?? null;
  const fight = useMemo(() => (run ? fightFor(run) : null), [run]);
  const style = themeFor(home || !run ? 1 : run.level, dark);
  const chapterIndex = run && !home ? CHAPTERS.findIndex((c) => c.kind === chapterOf(run.level).kind) : 0;

  // Each level has its own lofi, uptempo for a boss; the calm screens play the arcade tracks. It stops when the tab is left.
  const calm = home || !run ? TRACKS.home : run.shop || (run.won && !run.cheered) ? TRACKS.shop : null;
  useEffect(() => {
    if (!musicOn) stopMusic();
    else if (calm) playTrack(calm);
    else if (run) playFightMusic(run.level, chapterIndex, isBoss(run.level));
  }, [musicOn, calm, run?.level, chapterIndex]);
  useEffect(() => () => stopMusic(), []);

  const finish = (ended: Run) => {
    setMeta((m) => countRun(m, ended));
    setSummary({ stars: starsFor(ended), run: ended });
    setSaved(null);
    setFighting(false);
    setHome(true);
  };
  const quit = () => {
    setFighting(false);
    setHome(true);
  };

  const screenName = home || !run ? 'home' : run.won && !run.cheered ? 'victory' : run.shop ? 'shop' : fighting ? 'fight' : 'before';
  useEffect(() => { window.scrollTo(0, 0); }, [screenName, run?.level]); // each screen starts at its top

  let screen: ReactNode;
  if (home || !run) {
    screen = <Home meta={meta} run={run} summary={summary}
      choice={choice?.run ?? null} onChoose={(keepAccount) => { if (keepAccount && choice) setSaved(choice); setChoice(null); }} difficulty={difficulty} onDifficulty={setDifficulty}
      onUpgrade={(id) => { const next = buyUpgrade(meta, id, difficulty); if (next) { setMeta(next); play('buy'); } }}
      onStart={() => { setSummary(null); setSaved({ run: newRun(difficulty, meta), moves: [] }); setHome(false); }}
      onContinue={() => { setSummary(null); setHome(false); setFighting((saved?.moves.length ?? 0) > 0); }}
      onAbandon={() => run && finish({ ...run, over: true })} />;
  } else if (run.won && !run.cheered) {
    screen = <Victory run={run} onEnd={() => finish(run)} onContinue={() => setSaved({ run: { ...run, cheered: true }, moves: [] })} />;
  } else if (run.shop) {
    screen = <Shop run={run} meta={meta} onQuit={quit}
      onRun={(next) => { setSaved({ run: next, moves: [] }); play(next.coins < run.coins ? 'buy' : 'coin'); }}
      onLeave={() => setSaved({ run: { ...run, shop: null }, moves: [] })} />;
  } else if (!fighting) {
    screen = <Before run={run} onQuit={quit} onFight={() => { setFighting(true); if (fight?.boss) play('boss'); }} />;
  } else {
    screen = <FightView key={`${run.level}-${run.hearts}`} run={run} moves={saved!.moves} meta={meta} onQuit={quit}
      onMoves={(moves) => setSaved({ run, moves })}
      onDone={(next, record) => {
        setMeta((m) => countFight(m, record));
        setFighting(false);
        if (next.over) finish(next);
        else setSaved({ run: next, moves: [] });
      }} />;
  }

  return (
    <div className={`run skin-${home || !run ? 0 : chapterIndex}`} style={style}>
      <PieceSkins />
      <header className="run-head">{tabs}<NowPlaying /></header>
      {fighting && run && !home ? screen : <main className="run-stage">{screen}</main>}
    </div>
  );
}

function Stats({ meta }: { meta: Meta }) {
  const s = meta.stats;
  const rows: [string, string | number][] = [
    ['Runs played', meta.runs],
    ['Runs won', meta.wins],
    ['Most levels cleared in one run', meta.best],
    ['Fights won', s.fightsWon],
    ['Fights lost or drawn', s.fightsLost],
    ['Bosses beaten', s.bosses],
    ['Moves played', s.movesPlayed],
    ['Pieces taken', s.piecesTaken],
    ['Pieces lost', s.piecesLost],
    ['Coins earned', s.coinsEarned],
    ['Stars earned', s.starsEarned],
  ];
  return (
    <section className="stats">
      <h2>How you have played</h2>
      <div className="stat-tables">
        <table>
          <tbody>{rows.map(([label, value]) => <tr key={label}><th scope="row">{label}</th><td>{value}</td></tr>)}</tbody>
        </table>
        <table>
          <thead><tr><th scope="col">Difficulty</th><th scope="col">Runs</th><th scope="col">Best</th></tr></thead>
          <tbody>{DIFFICULTIES.map((d, i) => <tr key={d.name}><th scope="row">{d.name}</th><td>{s.runsBy[i]}</td><td>{s.bestBy[i] ? `level ${s.bestBy[i]}` : 'none'}</td></tr>)}</tbody>
        </table>
      </div>
    </section>
  );
}

function Home({ meta, run, summary, choice, onChoose, difficulty, onDifficulty, onUpgrade, onStart, onContinue, onAbandon }: {
  meta: Meta; run: Run | null; summary: { stars: number; run: Run } | null; choice: Run | null; onChoose: (keepAccount: boolean) => void;
  difficulty: number; onDifficulty: (d: number) => void;
  onUpgrade: (id: string) => void; onStart: () => void; onContinue: () => void; onAbandon: () => void;
}) {
  const [sure, setSure] = useState(false);
  return (
    <section className="run-start">
      <div className="run-title">
        <h1>The <em>roguelite</em></h1>
        <p>Fifty fights, from a five-square board of pawns to the King himself on the full board. The pieces you lose stay lost. After the King, it keeps going.</p>
      </div>
      {summary && (
        <div className="last-run" role="status">
          <h2>{summary.run.won ? 'You beat the King.' : `Your run ended at level ${summary.run.level}.`}</h2>
          <p>{summary.run.bosses} {summary.run.bosses === 1 ? 'boss' : 'bosses'} beaten on {DIFFICULTIES[summary.run.difficulty].name.toLowerCase()}. You earned <b>{summary.stars} {summary.stars === 1 ? 'star' : 'stars'}</b> for {DIFFICULTIES[summary.run.difficulty].name}. Spend them on lasting upgrades below, then start again.</p>
        </div>
      )}
      {choice && run && (
        <div className="last-run" role="alert">
          <h2>Two runs in progress</h2>
          <p>This browser has a run on {DIFFICULTIES[run.difficulty].name.toLowerCase()} at level {run.level}. Your account has one on {DIFFICULTIES[choice.difficulty].name.toLowerCase()} at level {choice.level}. Your stars, upgrades and stats from both are already kept. Which run do you want to carry on?</p>
          <div className="row">
            <button type="button" className="go" onClick={() => onChoose(false)}>Level {run.level}, from this browser</button>
            <button type="button" className="quiet" onClick={() => onChoose(true)}>Level {choice.level}, from the account</button>
          </div>
        </div>
      )}
      {run ? (
        <div className="continue">
          <p>You have a run on {DIFFICULTIES[run.difficulty].name} at level {run.level}, with {run.hearts} {run.hearts === 1 ? 'heart' : 'hearts'} and {run.coins} {run.coins === 1 ? 'coin' : 'coins'}.</p>
          <div className="row">
            <button type="button" className="go" onClick={onContinue}>Continue the run</button>
            <button type="button" className={sure ? 'quiet sure' : 'quiet'} onBlur={() => setSure(false)} onClick={() => (sure ? onAbandon() : setSure(true))}>
              {sure ? 'Really end it? You keep its stars.' : 'End this run'}
            </button>
          </div>
        </div>
      ) : (
        <>
          <fieldset className="difficulty">
            <legend>How hard</legend>
            {DIFFICULTIES.map((d, i) => (
              <label key={d.name} className={i === difficulty ? 'chosen' : ''}>
                <input type="radio" name="difficulty" checked={i === difficulty} onChange={() => onDifficulty(i)} />
                <b>{d.name}</b><span>{d.about}</span>
              </label>
            ))}
          </fieldset>
          <button type="button" className="go" onClick={onStart}>Start a run</button>
          <HowItWorks open={meta.runs === 0} />
          <WhatToExpect />
        </>
      )}
      <p className="soft">Your run saves itself after every move, in this browser and, when you are logged in, to your account. Close the page or use Save and quit at any time, and carry on later, on any device you log in on.</p>
      <section className="upgrades">
        <h2>Lasting upgrades on {DIFFICULTIES[difficulty].name} <span className="stars"><Count value={meta.stars[difficulty]} /> stars</span></h2>
        <p className="soft">Stars are their own money, apart from the coins inside a run. Every run earns some, even a short one, and upgrades last for every run after.</p>
        <p className="per-difficulty"><b>Stars and upgrades belong to one difficulty.</b> Stars earned on {DIFFICULTIES[difficulty].name} can only be spent here, and these upgrades only help runs on {DIFFICULTIES[difficulty].name}. Move up a difficulty and you start that one with no upgrades.{!run && " Pick a difficulty above to see its stars and upgrades."}</p>
        <ul>
          {UPGRADES.map((u) => {
            const have = owned(meta, u.id, difficulty);
            const done = have >= u.costs.length;
            return (
              <li key={u.id} className={have ? 'owned' : ''}>
                <b>{u.name}{u.costs.length > 1 && <small> {have}/{u.costs.length}</small>}</b>
                <span>{u.about}</span>
                <button type="button" disabled={done || meta.stars[difficulty] < u.costs[have]} onClick={() => onUpgrade(u.id)}>{done ? 'Owned' : `${u.costs[have]} stars`}</button>
              </li>
            );
          })}
        </ul>
      </section>
      {meta.runs > 0 && <Stats meta={meta} />}
      {hasAccounts && <RunAccount />}
    </section>
  );
}

/** Who each difficulty is made for, on Lichess's rating scale. Matches bench/campaign-sim.ts. */
const MADE_FOR = ['A below-average player, about 900', 'A casual player, about 1300', 'A club player, about 1800', 'A strong player, 2100 or more', 'A strong player, 2100 or more'];

interface Expectation { difficulty: number; players: number; firstRunWins: number; wonBy5: number; wonBy10: number; firstRunLevel: number; lastRunLevel: number }
const EXPECT = EXPECTED as Expectation[];

/** What simulated players of each difficulty's rating managed over their first ten runs (bench/campaign-sim.ts). */
function WhatToExpect() {
  if (!EXPECT.length) return null;
  const players = Math.min(...EXPECT.map((e) => e.players));
  // A few dozen simulated players only give rough numbers, so they are shown rounded to the nearest 5%.
  const rough = (percent: number) => (percent === 0 ? 'None' : percent === 100 ? 'All' : `About ${Math.max(5, Math.round(percent / 5) * 5)}%`);
  return (
    <details className="how expect">
      <summary>What to expect</summary>
      <p>The first run is meant to end before the King. What you keep between runs, stars spent on lasting upgrades, is what gets you there. These numbers come from computer stand-ins for players of each rating, {players} per difficulty, each playing their first ten runs: buying in the shop, and spending stars on upgrades between runs. For Hard and Hardest the stand-in thinks less per move than a real 2100 player, about like a 2000 one, to keep the simulation fast.</p>
      <div className="table-scroll stats">
        <table className="expect-table">
          <thead>
            <tr><th scope="col">Difficulty</th><th scope="col">Made for</th><th scope="col">Beat the King on the first run</th><th scope="col">Had beaten it by the 5th run</th><th scope="col">By the 10th run</th><th scope="col">A first run usually ends at</th><th scope="col">A 10th run usually ends at</th></tr>
          </thead>
          <tbody>
            {EXPECT.map((e) => (
              <tr key={e.difficulty}>
                <th scope="row">{DIFFICULTIES[e.difficulty].name}</th>
                <td>{MADE_FOR[e.difficulty]}</td>
                <td>{rough(e.firstRunWins)}</td>
                <td>{rough(e.wonBy5)}</td>
                <td>{rough(e.wonBy10)}</td>
                <td>Level {e.firstRunLevel}</td>
                <td>{e.lastRunLevel > FINAL ? 'Past the King' : `Level ${e.lastRunLevel}`}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="soft">Real people play differently from these stand-ins, and {players} players per difficulty only give a rough picture, so the numbers are rounded. To repeat them, see bench/campaign-sim.ts.</p>
    </details>
  );
}

function HowItWorks({ open }: { open: boolean }) {
  return (
    <details className="how" open={open}>
      <summary>How it works</summary>
      <ol>
        <li><b>Fifty fights in a row.</b> You play white against the computer. Levels 1 to 10 are pawns, 11 to 20 knights, 21 to 30 bishops, 31 to 40 rooks, 41 to 49 queens, and level 50 is the King.</li>
        <li><b>The board grows.</b> Pawns fight on 5 by 5, knights and bishops on 6 by 6, rooks on 7 by 7, queens and the King on the full 8 by 8. On the small boards there is no castling, and on 5 by 5 pawns can't step two squares.</li>
        <li><b>Your army carries over.</b> You start with your king, two pawns and a knight. A piece taken in a fight is gone for the rest of the run. A pawn that reaches the far row becomes a new piece and stays one.</li>
        <li><b>Winning a fight.</b> Checkmate the computer's king, or take every piece it has except the king. Fights are short: each side gets a set number of moves (20 on 5 by 5, up to 35 on the full board). When they run out, whoever has done better from trades wins: what you have taken minus what you have lost, counting pawn 1, knight and bishop 3, rook 5, queen 9. A pawn you promote counts for you. Even trades are a draw. Bosses bring bigger armies, but only the trades count.</li>
        <li><b>Losing a fight.</b> A loss or a draw costs a heart, and you play the same fight again with your army as it was before. With no hearts left, the run is over.</li>
        <li><b>Bosses.</b> Levels 10, 20, 30, 40, 49 and 50 are bosses. Each has a personality and a power: {Object.values(BOSSES).map((b) => b.name).join(', ')}. The screen before each fight says what is coming.</li>
        <li><b>Coins and the shop.</b> Every win pays coins. Between fights you can buy pieces (as many as fit on your two home rows), powers that change how one kind of your pieces moves, and extra hearts, or skip the shop and keep your coins. Fights pay more as the run goes on, and the shop's prices rise with them, chapter by chapter.</li>
        <li><b>Stars.</b> Every run ends with stars, even a short one. Spend them below on upgrades that last for every run after. Stars and upgrades belong to the difficulty they were earned on: they don't carry over when you change difficulty.</li>
        <li><b>After the King</b>, you can stop and take your stars, or keep going on the full board for as long as you last.</li>
      </ol>
    </details>
  );
}

function Before({ run, onFight, onQuit }: { run: Run; onFight: () => void; onQuit: () => void }) {
  const fight = useMemo(() => fightFor(run), [run]);
  const chapter = chapterOf(run.level);
  return (
    <section className="run-before">
      <Readouts run={run} />
      <p className="chapter">{chapter.name}{run.level > FINAL ? ', again' : ''}. {chapter.size} by {chapter.size} board.</p>
      <Route level={run.level} />
      {fight.boss ? (
        <div className={`boss-card boss-${fight.boss.id}`} key={run.level}>
          <BossSprite id={fight.boss.id} />
          <p className="eyebrow">Boss</p>
          <h2>{fight.boss.name}</h2>
          <p>{fight.boss.about}</p>
        </div>
      ) : (
        <div className="foe" key={run.level}>
          <BossSprite id={spriteFor(fight, run.level)} />
          <p>Level {run.level}. The computer's personality: <b>{STYLES[fight.style].name}</b>.</p>

        </div>
      )}
      <div className="sides">
        <Army kinds={run.army} label="Your army" />
        <span className="versus-mark">against</span>
        <Army kinds={fight.enemy} black label="The computer's army" />
      </div>
      <PowerKey powers={run.powers | fight.enemyPowers} />
      <Rules fight={fight} run={run} />
      <div className="row">
        <button type="button" className="go" onClick={onFight}>{fight.boss ? 'Face the boss' : 'Fight'}</button>
        <button type="button" className="quiet" onClick={onQuit}>Save and quit</button>
      </div>
    </section>
  );
}

/** Pieces of one side on the board, apart from the king. */
const countPieces = (position: Position, side: number) => {
  let n = 0;
  for (let sq = 0; sq < 128; sq = (sq + 9) & ~8) {
    const piece = position.board[sq];
    if (piece && piece < 16 && piece >> 3 === side && (piece & 7) !== KING) n++;
  }
  return n;
};

function FightView({ run, moves, meta, onMoves, onDone, onQuit }: {
  run: Run; moves: Move[]; meta: Meta; onMoves: (moves: Move[]) => void; onDone: (next: Run, record: FightRecord) => void; onQuit: () => void;
}) {
  const fight = useMemo(() => fightFor(run), [run]);
  const position = useMemo(() => {
    const p = positionFor(fight, run.powers);
    for (const move of moves) p.make(move);
    return p;
  }, [fight, run.powers, moves]);
  const start = useMemo(() => material(positionFor(fight, run.powers)), [fight, run.powers]);
  const over = useMemo(() => fightOver(position, moves.length, start), [position, moves.length, start]);
  const limit = moveLimit(fight.size);
  const score = trades(position, start);
  const [entering, setEntering] = useState(moves.length === 0);
  const [giveUp, setGiveUp] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setEntering(false), fight.boss ? 3800 : 1400);
    // Any key or tap skips the entrance.
    const skip = () => setEntering(false);
    window.addEventListener('keydown', skip, { once: true });
    window.addEventListener('pointerdown', skip, { once: true });
    return () => {
      clearTimeout(timer);
      window.removeEventListener('keydown', skip);
      window.removeEventListener('pointerdown', skip);
    };
  }, [fight.boss]);
  const myTurn = !over && position.turn === WHITE;
  const report = useRef(onMoves); // the parent makes a new function each time; the computer's question must not restart
  report.current = onMoves;
  const legal = useMemo(() => (myTurn ? position.moves() : NONE), [position, myTurn]);

  useEffect(() => {
    if (over || position.turn === WHITE) return;
    return askRunMove({ fen: fight.fen, powers: [run.powers, fight.enemyPowers], moves, strength: fight.strength, options: { style: fight.style } },
      (move) => report.current([...moves, move]));
  }, [over, position, fight, run.powers, moves]);

  // The board sounds each move; the end of the fight gets its own sound once the last move's has played.
  const ended = useRef(Boolean(over));
  useEffect(() => {
    if (!over || ended.current) return;
    ended.current = true;
    const later = setTimeout(() => play(over.outcome === 'won' ? 'win' : 'lose'), 900);
    return () => clearTimeout(later);
  }, [over]);

  const left = over ? survivors(position) : [];
  const lostPieces = run.army.length - (over ? left.length : run.army.length);
  const next = over ? afterFight(run, over.outcome, left, meta) : null;
  const record = (outcome: FightRecord['outcome']): FightRecord => ({
    outcome, moves: Math.ceil(moves.length / 2), lost: run.army.length - countPieces(position, WHITE),
    taken: fight.enemy.length - countPieces(position, BLACK), coins: reward(run.level), boss: Boolean(fight.boss),
  });
  return (
    <main className={[entering && 'entering', fight.boss && `boss-${fight.boss.id}`].filter(Boolean).join(' ')}>
      {entering && fight.boss && <div className="boss-intro" aria-hidden="true"><BossSprite id={fight.boss.id} /><span>{fight.boss.name}</span></div>}
      {entering && !fight.boss && <div className="level-intro" aria-hidden="true"><span>Level {run.level}</span><small>{chapterOf(run.level).name}</small></div>}
      <Board position={position} view={WHITE} lastMove={moves[moves.length - 1]} moves={legal} onMove={(m) => onMoves([...moves, m])} />
      <section className="side run-side" aria-label="Fight">
        <Readouts run={run} />
        {!over && (
          <p className="move-clock" aria-live="off">
            <span>Move <b>{Math.min(limit, Math.floor(moves.length / 2) + 1)}</b> of {limit}</span>
            <span>Trades <b>{score > 0 ? `+${score}` : score}</b>{score > 0 ? ', you lead' : score < 0 ? ', you trail' : ', even'}</span>
          </p>
        )}
        <h1 aria-live="polite">{over ? (over.outcome === 'won' ? 'Won.' : over.outcome === 'drawn' ? 'A draw.' : 'Lost.') : myTurn ? (position.inCheck() ? 'You are in check.' : 'Your move.') : 'Thinking'}</h1>
        <div className={`foe-head${fight.boss ? ' boss' : ''}`}>
          <span className="stage"><BossSprite id={spriteFor(fight, run.level)} size="medium" /></span>
          <div>
            <p className="eyebrow">{fight.boss ? 'Boss' : `Level ${run.level}, ${chapterOf(run.level).name}`}</p>
            <p className="foe-name">{fight.boss ? fight.boss.name : STYLES[fight.style].name}</p>
            <p className="versus">{fight.boss ? fight.boss.about : STYLES[fight.style].about}</p>
          </div>
        </div>
        {over && next && (
          <div className={`result ${over.outcome}`} role="status">
            {over.outcome === 'won'
              ? <p>By {over.by}. +{reward(run.level)} coins. {lostPieces > 0 ? `You lost ${lostPieces === 1 ? 'a piece' : `${lostPieces} pieces`} for good.` : 'You kept every piece.'}</p>
              : <p>By {over.by}. That costs a heart. {next.over ? 'There are none left, so the run ends here.' : 'Your army is back as it was, and you play this fight again.'}</p>}
            <button type="button" className="go" onClick={() => onDone(next, record(over.outcome))}>{next.over ? 'Back to the start' : over.outcome === 'won' ? 'To the shop' : 'Try again'}</button>
          </div>
        )}
        {!over && (
          <div className="row">
            <button type="button" className="quiet" onClick={onQuit}>Save and quit</button>
            <button type="button" className={giveUp ? 'quiet sure' : 'quiet'} onBlur={() => setGiveUp(false)}
              onClick={() => (giveUp ? onDone(afterFight(run, 'lost', [], meta), record('lost')) : setGiveUp(true))}>
              {giveUp ? (run.hearts <= 1 ? 'Really give up? It is your last heart, so the run ends.' : 'Really give up? You lose a heart.') : 'Give up this fight (costs a heart)'}
            </button>
          </div>
        )}
        <div className="sides small">
          <Army kinds={run.army} label="Your army" />
          <Army kinds={fight.enemy} black label="The computer's army" />
        </div>
        <PowerKey powers={run.powers | fight.enemyPowers} />
        <Rules fight={fight} run={run} />
      </section>
    </main>
  );
}

function Shop({ run, meta, onRun, onLeave, onQuit }: { run: Run; meta: Meta; onRun: (run: Run) => void; onLeave: () => void; onQuit: () => void }) {
  const full = run.army.length >= room(chapterOf(run.level).size);
  const [bought, setBought] = useState(false); // the shop is a new one after every fight
  return (
    <section className="run-shop">
      <Readouts run={run} />
      <h1>The shop</h1>
      <p className="soft">Prices here rise each chapter, along with what fights pay. Nothing you want? Skip the shop and keep your coins for later.</p>
      <p className="soft">Next is level {run.level}{isBoss(run.level) ? ', a boss' : ''}, on a {chapterOf(run.level).size} by {chapterOf(run.level).size} board. {full ? 'Your army is as big as the board allows.' : `Room for ${room(chapterOf(run.level).size) - run.army.length} more pieces.`}</p>
      <ul className="wares">
        {(run.shop ?? []).map((item, i) => (
          <li key={`${run.rerolls}-${item.kind}-${item.piece}`} style={{ '--i': i } as CSSProperties}>
            <span className="ware-piece">{item.kind === 'heart' ? <HeartIcon /> : <Piece piece={item.piece!} />}</span>
            <b>{item.kind === 'piece' ? `A ${NAMES[item.piece!]}` : item.kind === 'power' ? `${NAMES[item.piece!][0].toUpperCase()}${NAMES[item.piece!].slice(1)} power` : 'A heart'}</b>
            <span>{item.kind === 'piece' ? 'Joins your army for the rest of the run.' : item.kind === 'power' ? POWER_TEXT[item.piece!] : 'One more loss you can take.'}</span>
            <button type="button" disabled={run.coins < item.price} onClick={() => { const next = buy(run, i); if (next) { setBought(true); onRun(next); } }}>{item.price} coins</button>
          </li>
        ))}
      </ul>
      <div className="row">
        <button type="button" className="go" onClick={onLeave}>{bought ? 'Done' : 'Skip the shop'}: on to level {run.level}</button>
        <button type="button" className="quiet" disabled={run.coins < rerollPrice(run)} onClick={() => { const next = reroll(run, meta); if (next) onRun(next); }}>New wares, {rerollPrice(run)} {rerollPrice(run) === 1 ? 'coin' : 'coins'}</button>
        <button type="button" className="quiet" onClick={onQuit}>Save and quit</button>
      </div>
      <Army kinds={run.army} label="Your army" />
    </section>
  );
}

function Victory({ run, onEnd, onContinue }: { run: Run; onEnd: () => void; onContinue: () => void }) {
  useEffect(() => play('win'), []);
  return (
    <section className="run-end victory">
      <h1>The King is <em>down</em></h1>
      <p>You beat all fifty levels on {DIFFICULTIES[run.difficulty].name.toLowerCase()} with {run.army.length} pieces still standing.</p>
      <div className="row">
        <button type="button" className="go" onClick={onEnd}>End the run and take the stars</button>
        <button type="button" className="quiet" onClick={onContinue}>Keep going</button>
      </div>
    </section>
  );
}
