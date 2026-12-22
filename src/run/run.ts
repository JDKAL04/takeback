/**
 * The run mode: fifty fights in six chapters, each named after a piece and ending in a boss. Pieces you lose stay lost,
 * wins pay coins for pieces and powers, and every run earns stars for upgrades that last. After level 50 it goes on.
 *
 * Everything here is plain data and rules, so the same code drives the page and the difficulty simulation.
 */
import type { Strength, Style } from '../engine/player.ts';
import { BISHOP, BLACK, KING, KNIGHT, PAWN, Position, QUEEN, ROOK, WHITE, square } from '../engine/position.ts';

export const NAMES = ['', 'pawn', 'knight', 'bishop', 'rook', 'queen', 'king'];
const LETTER = ' pnbrqk';

export interface Chapter { kind: number; name: string; first: number; last: number; size: number }
export const CHAPTERS: Chapter[] = [
  { kind: PAWN, name: 'Pawns', first: 1, last: 10, size: 5 },
  { kind: KNIGHT, name: 'Knights', first: 11, last: 20, size: 6 },
  { kind: BISHOP, name: 'Bishops', first: 21, last: 30, size: 6 },
  { kind: ROOK, name: 'Rooks', first: 31, last: 40, size: 7 },
  { kind: QUEEN, name: 'Queens', first: 41, last: 49, size: 8 },
  { kind: KING, name: 'The King', first: 50, last: 50, size: 8 },
];
export const FINAL = 50;

/** Past level 50 the chapters come round again on the full board, a little harder each time. */
export function chapterOf(level: number): Chapter {
  if (level <= FINAL) return CHAPTERS.find((c) => level <= c.last)!;
  const lap = Math.floor((level - FINAL - 1) / 10);
  const base = CHAPTERS[lap % 5];
  const first = FINAL + 1 + lap * 10;
  return { ...base, first, last: first + 9, size: 8 };
}
export const isBoss = (level: number) => level <= FINAL ? CHAPTERS.some((c) => c.last === level) : (level - FINAL) % 10 === 0;

export interface Boss { id: string; name: string; style: Style; powers: number; about: string; army: number[] }
/** One boss per chapter. Each has a personality and a power for one kind of its pieces. */
export const BOSSES: Record<number, Boss> = {
  [PAWN]: { id: 'rank', name: 'Rank and File', style: 'storm', powers: 1 << PAWN, about: 'Its pawns can also step sideways, and it pushes them without stopping.', army: [PAWN, PAWN, PAWN, PAWN, PAWN, PAWN, KNIGHT] },
  [KNIGHT]: { id: 'stable', name: 'The Stable Master', style: 'hunter', powers: 1 << KNIGHT, about: 'Its knights can also step like a king, and they all come for yours.', army: [KNIGHT, KNIGHT, KNIGHT, PAWN, PAWN, PAWN, PAWN, PAWN] },
  [BISHOP]: { id: 'fianchetto', name: 'Fianchetto', style: 'cautious', powers: 1 << BISHOP, about: 'Its bishops can also step one square straight. It hides its king first.', army: [BISHOP, BISHOP, BISHOP, KNIGHT, PAWN, PAWN, PAWN, PAWN, PAWN, PAWN] },
  [ROOK]: { id: 'castellan', name: 'The Castellan', style: 'stubborn', powers: 1 << ROOK, about: 'Its rooks can also step one square diagonally, and it never trades while behind.', army: [ROOK, ROOK, BISHOP, KNIGHT, PAWN, PAWN, PAWN, PAWN, PAWN, PAWN, PAWN] },
  [QUEEN]: { id: 'amazon', name: 'The Amazon', style: 'greedy', powers: 1 << QUEEN, about: 'Its queen can also jump like a knight, which chess calls an amazon. It takes everything it can.', army: [QUEEN, ROOK, ROOK, BISHOP, KNIGHT, PAWN, PAWN, PAWN, PAWN, PAWN, PAWN, PAWN, PAWN] },
  [KING]: { id: 'walking', name: 'The Walking King', style: 'walker', powers: (1 << KING) | (1 << QUEEN) | (1 << KNIGHT), about: 'Its king, queen and knights all have powers, and the king walks out to meet you.', army: [QUEEN, ROOK, ROOK, BISHOP, BISHOP, KNIGHT, KNIGHT, PAWN, PAWN, PAWN, PAWN, PAWN, PAWN, PAWN, PAWN] },
};
/** Ordinary fights get a personality too, so no two chapters feel the same. */
const CHAPTER_STYLES: Record<number, Style[]> = {
  [PAWN]: ['plain', 'storm', 'greedy'], [KNIGHT]: ['knights', 'hunter', 'plain'], [BISHOP]: ['cautious', 'plain', 'moody'],
  [ROOK]: ['stubborn', 'plain', 'hunter'], [QUEEN]: ['greedy', 'hunter', 'storm'], [KING]: ['walker'],
};

export interface Difficulty { name: string; hearts: number; from: number; to: number; about: string }
/** `from` and `to` are the computer's skill at level 1 and level 50, on the 0 to 10 scale of strengthAt. */
export const DIFFICULTIES: Difficulty[] = [
  { name: 'Easiest', hearts: 5, from: 0, to: 2.5, about: 'For new players. Five hearts, and the computer stays gentle: below a beginner (about 900 on Lichess) all the way.' },
  { name: 'Easy', hearts: 4, from: 0.6, to: 4.5, about: 'Four hearts. Ends about as strong as a casual player (about 1300 on Lichess).' },
  { name: 'Normal', hearts: 3, from: 1.5, to: 6.4, about: 'Three hearts. The last bosses play close to a club player (about 1800 on Lichess).' },
  { name: 'Hard', hearts: 2, from: 2.0, to: 6.2, about: 'Two hearts, so two losses end the run. The computer is stronger than on Normal for most of the run and ends about as strong.' },
  { name: 'Hardest', hearts: 1, from: 2.5, to: 6.8, about: 'One heart: a single loss ends the run. The computer starts stronger than on any other difficulty and ends a little above a club player (about 1800 on Lichess).' },
];

/** How strong the computer plays at a skill from 0 to 10. 2 is about the Beginner level, 4 Casual, 7 Club. */
export function strengthAt(skill: number): Strength {
  const points: [number, number, number][] = [[0, 1, 320], [2, 1, 160], [4, 2, 90], [6, 3, 50], [7, 4, 35], [8.5, 5, 15], [10, 6, 0]];
  const s = Math.max(0, Math.min(10, skill));
  const i = Math.max(0, points.findIndex(([at]) => at >= s) - 1);
  const [a, depthA, slackA] = points[i];
  const [b, depthB, slackB] = points[Math.min(i + 1, points.length - 1)];
  const t = b === a ? 0 : (s - a) / (b - a);
  return { depth: Math.round(depthA + (depthB - depthA) * t), slack: Math.round(slackA + (slackB - slackA) * t) };
}

/** How much stronger a boss plays than the fights around it. Flat: the harder settings are harder through hearts and the curve. */
export const BOSS_BONUS = { base: 0.3, perDifficulty: 0 };

export function skillFor(level: number, difficulty: number) {
  const { from, to } = DIFFICULTIES[difficulty];
  const base = level <= FINAL ? from + ((to - from) * (level - 1)) / (FINAL - 1) : to + (level - FINAL) / 15;
  return base + (isBoss(level) ? BOSS_BONUS.base + difficulty * BOSS_BONUS.perDifficulty : 0);
}

// --- Lasting upgrades ---------------------------------------------------------------------------------------------

export interface Upgrade { id: string; name: string; about: string; costs: number[] }
export const UPGRADES: Upgrade[] = [
  { id: 'pawn', name: 'Spare pawn', about: 'Start every run with one more pawn.', costs: [3, 6, 10] },
  { id: 'coins', name: 'Purse', about: 'Start every run with 4 more coins.', costs: [3, 6, 9] },
  { id: 'heart', name: 'Second wind', about: 'One more heart in every run.', costs: [8, 16] },
  { id: 'piece', name: 'Better start', about: 'Your starting knight becomes a bishop, then a rook.', costs: [8, 18] },
  { id: 'discount', name: 'Haggler', about: 'Everything in the shop costs less: a coin off early in a run, rising with the prices to three coins off late. Level 2 doubles it.', costs: [6, 14] },
  { id: 'sidestep', name: 'Light feet', about: 'Your pawns can always step sideways.', costs: [12] },
];

/** Everything counted across runs, for the stats table. */
export interface Stats {
  fightsWon: number;
  fightsLost: number;
  bosses: number;
  movesPlayed: number;
  piecesLost: number;
  piecesTaken: number;
  coinsEarned: number;
  starsEarned: number;
  /** Most levels cleared in one run, per difficulty. */
  bestBy: number[];
  runsBy: number[];
}
const newStats = (): Stats => ({
  fightsWon: 0, fightsLost: 0, bosses: 0, movesPlayed: 0, piecesLost: 0, piecesTaken: 0, coinsEarned: 0, starsEarned: 0,
  bestBy: [0, 0, 0, 0, 0], runsBy: [0, 0, 0, 0, 0],
});

export interface Meta {
  /** Stars and upgrades belong to one difficulty each: what you build up on Easiest does not help on Hard. */
  stars: number[];
  upgrades: Record<string, number>[];
  best: number;
  runs: number;
  wins: number;
  stats: Stats;
  updated: string;
}
const PER_DIFFICULTY = 5;
export const newMeta = (): Meta => ({ stars: Array(PER_DIFFICULTY).fill(0), upgrades: Array.from({ length: PER_DIFFICULTY }, () => ({})), best: 0, runs: 0, wins: 0, stats: newStats(), updated: new Date(0).toISOString() });
/**
 * Two copies of the same player's progress, from this browser and from the account, into one. Each copy may hold
 * runs the other never saw, and both hold the runs they share, so every number takes the larger of the two rather
 * than the sum; upgrades keep the higher level of each.
 */
export function mergeMeta(a: Meta, b: Meta): Meta {
  const max = (x: number, y: number) => Math.max(x ?? 0, y ?? 0);
  const upgrades = a.upgrades.map((mine, d) => {
    const both = { ...mine };
    for (const [id, level] of Object.entries(b.upgrades[d] ?? {})) both[id] = max(both[id], level);
    return both;
  });
  const stats = { ...a.stats };
  for (const key of Object.keys(b.stats) as (keyof Stats)[]) {
    const mine = a.stats[key];
    const theirs = b.stats[key];
    if (Array.isArray(mine) && Array.isArray(theirs)) (stats[key] as number[]) = mine.map((v, i) => max(v, theirs[i]));
    else (stats[key] as number) = max(mine as number, theirs as number);
  }
  return {
    stars: a.stars.map((s, d) => max(s, b.stars[d])), upgrades, best: max(a.best, b.best), runs: max(a.runs, b.runs), wins: max(a.wins, b.wins), stats,
    updated: new Date().toISOString(),
  };
}

/**
 * A saved copy from before there were stats gets them filled in. One from before stars were kept per difficulty puts
 * its stars and upgrades on the difficulty it was played on most.
 */
export function readMeta(saved: (Omit<Partial<Meta>, 'stars' | 'upgrades'> & { stars?: number | number[]; upgrades?: Record<string, number> | Record<string, number>[] }) | null): Meta {
  const fresh = newMeta();
  const stats = { ...newStats(), ...saved?.stats };
  let { stars, upgrades } = fresh;
  if (Array.isArray(saved?.stars)) stars = fresh.stars.map((s, d) => (saved.stars as number[])[d] ?? s);
  if (Array.isArray(saved?.upgrades)) upgrades = fresh.upgrades.map((u, d) => (saved.upgrades as Record<string, number>[])[d] ?? u);
  if (typeof saved?.stars === 'number' || (saved?.upgrades && !Array.isArray(saved.upgrades))) {
    const most = stats.runsBy.indexOf(Math.max(...stats.runsBy));
    if (typeof saved.stars === 'number') stars[most] = saved.stars;
    if (saved.upgrades && !Array.isArray(saved.upgrades)) upgrades[most] = saved.upgrades;
  }
  return { ...fresh, ...saved, stars, upgrades, stats };
}

export interface FightRecord { outcome: Outcome; moves: number; lost: number; taken: number; coins: number; boss: boolean }

/** Count one finished fight. */
export function countFight(meta: Meta, record: FightRecord): Meta {
  const s = meta.stats;
  const won = record.outcome === 'won';
  return {
    ...meta, updated: new Date().toISOString(),
    stats: {
      ...s, fightsWon: s.fightsWon + (won ? 1 : 0), fightsLost: s.fightsLost + (won ? 0 : 1), bosses: s.bosses + (won && record.boss ? 1 : 0),
      movesPlayed: s.movesPlayed + record.moves, piecesLost: s.piecesLost + record.lost, piecesTaken: s.piecesTaken + record.taken,
      coinsEarned: s.coinsEarned + (won ? record.coins : 0),
    },
  };
}

/** Count a finished run and pay its stars. */
export function countRun(meta: Meta, run: Run): Meta {
  const stars = starsFor(run);
  const cleared = run.level - 1;
  const at = (list: number[], value: (old: number) => number) => list.map((v, i) => (i === run.difficulty ? value(v) : v));
  return {
    ...meta, stars: meta.stars.map((s, d) => (d === run.difficulty ? s + stars : s)), runs: meta.runs + 1, wins: meta.wins + (run.won ? 1 : 0), best: Math.max(meta.best, cleared),
    updated: new Date().toISOString(),
    stats: { ...meta.stats, starsEarned: meta.stats.starsEarned + stars, bestBy: at(meta.stats.bestBy, (v) => Math.max(v, cleared)), runsBy: at(meta.stats.runsBy, (v) => v + 1) },
  };
}
export const owned = (meta: Meta, id: string, difficulty: number) => meta.upgrades[difficulty]?.[id] ?? 0;

export function buyUpgrade(meta: Meta, id: string, difficulty: number): Meta | null {
  const upgrade = UPGRADES.find((u) => u.id === id);
  const have = owned(meta, id, difficulty);
  const price = upgrade?.costs[have];
  if (price === undefined || meta.stars[difficulty] < price) return null;
  return {
    ...meta, updated: new Date().toISOString(),
    stars: meta.stars.map((s, d) => (d === difficulty ? s - price : s)),
    upgrades: meta.upgrades.map((u, d) => (d === difficulty ? { ...u, [id]: have + 1 } : u)),
  };
}

/** Stars for a finished run: one for every three levels cleared, two per boss, ten more for beating the King. */
export function starsFor(run: Run) {
  const cleared = run.level - 1 + (run.won ? 1 : 0);
  return Math.floor(cleared / 3) + run.bosses * 2 + (run.won ? 10 : 0);
}

// --- A run --------------------------------------------------------------------------------------------------------

export interface Item { kind: 'piece' | 'power' | 'heart'; piece?: number; price: number }

export interface Run {
  difficulty: number;
  level: number;
  hearts: number;
  coins: number;
  /** Your pieces apart from the king. */
  army: number[];
  /** Kinds of your pieces that have their power (bit 1 << kind). */
  powers: number;
  bosses: number;
  /** What the shop offers now, or null between a fight and the next visit. */
  shop: Item[] | null;
  rerolls: number;
  seed: number;
  over: boolean;
  won: boolean;
  /** The win over the King has been celebrated, and the run goes on. */
  cheered?: boolean;
}

export function newRun(difficulty: number, meta: Meta, seed = Date.now() % 2147483647): Run {
  const has = (id: string) => owned(meta, id, difficulty);
  const better = has('piece');
  return {
    difficulty, level: 1, seed, rerolls: 0, shop: null, over: false, won: false, bosses: 0,
    hearts: DIFFICULTIES[difficulty].hearts + has('heart'),
    coins: 4 * has('coins'),
    army: [PAWN, PAWN, better === 2 ? ROOK : better === 1 ? BISHOP : KNIGHT, ...Array(has('pawn')).fill(PAWN)],
    powers: has('sidestep') ? 1 << PAWN : 0,
  };
}

/** A small, repeatable random number source, so a run's shops and armies come out the same after a reload. */
export function randomFrom(seed: number) {
  let state = seed | 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Room for pieces on the two home rows, apart from the king. */
export const room = (size: number) => size * 2 - 1;

export interface Fight {
  level: number;
  size: number;
  boss: Boss | null;
  style: Style;
  enemyPowers: number;
  strength: Strength;
  enemy: number[];
  /** The starting position. You are white and move first. */
  fen: string;
}

/** The computer's army for an ordinary fight: more of the chapter's piece as the chapter goes on, and pawns. */
function enemyArmy(level: number, chapter: Chapter, random: () => number): number[] {
  const step = level - chapter.first; // 0 to 8
  const lap = level > FINAL ? Math.floor((level - FINAL - 1) / 10) + 1 : 0;
  const main = chapter.kind === PAWN ? 0 : 1 + Math.floor(step / 4) + lap;
  const pawns = Math.min(room(chapter.size) - main, 2 + Math.floor(step / 2) + (chapter.kind === PAWN ? Math.floor(step / 3) : 1) + lap);
  const army = [...Array(main).fill(chapter.kind === KING ? QUEEN : chapter.kind), ...Array(Math.max(0, pawns)).fill(PAWN)];
  // Later chapters bring the earlier pieces along.
  const earlier = CHAPTERS.slice(1, CHAPTERS.indexOf(CHAPTERS.find((c) => c.kind === chapter.kind)!)).map((c) => c.kind);
  for (const kind of earlier) if (random() < 0.5 + step / 20 && army.length < room(chapter.size)) army.unshift(kind);
  return army.slice(0, room(chapter.size));
}

export function fightFor(run: Run): Fight {
  const chapter = chapterOf(run.level);
  const random = randomFrom(run.seed * 31 + run.level);
  const boss = isBoss(run.level) ? BOSSES[chapter.kind] : null;
  const enemy = boss ? boss.army.slice(0, room(chapter.size)) : enemyArmy(run.level, chapter, random);
  const styles = CHAPTER_STYLES[chapter.kind];
  const style = boss ? boss.style : styles[Math.floor(random() * styles.length)];
  return {
    level: run.level, size: chapter.size, boss, style, enemy,
    enemyPowers: boss ? boss.powers : 0,
    strength: strengthAt(skillFor(run.level, run.difficulty)),
    fen: setUp(chapter.size, run.army, enemy, run.powers, boss ? boss.powers : 0),
  };
}

/** Lay out both armies on their home rows: pieces behind, pawns in front, kings in the middle where it is safe. */
export function setUp(size: number, mine: number[], theirs: number[], myPowers = 0, theirPowers = 0): string {
  const rows: string[][] = Array.from({ length: size }, () => Array(size).fill(''));
  const middle = Math.floor(size / 2);
  const byCentre = Array.from({ length: size }, (_, i) => i).sort((a, b) => Math.abs(a - middle) - Math.abs(b - middle));
  const fill = (army: number[], back: number, front: number, black: boolean) => {
    const put = (rank: number, file: number, kind: number) => { rows[rank][file] = black ? LETTER[kind] : LETTER[kind].toUpperCase(); };
    put(back, middle, KING);
    const backFree = byCentre.filter((f) => f !== middle);
    const frontFree = [...byCentre];
    for (const kind of army.filter((k) => k !== PAWN).sort((a, b) => b - a)) {
      if (backFree.length) put(back, backFree.shift()!, kind);
      else if (frontFree.length) put(front, frontFree.shift()!, kind);
    }
    for (const kind of army.filter((k) => k === PAWN)) {
      if (frontFree.length) put(front, frontFree.shift()!, kind);
      else if (backFree.length) put(back, backFree.shift()!, kind);
    }
  };
  fill(mine, 0, 1, false);
  fill(theirs, size - 1, size - 2, true);
  const toFen = () => rows.slice().reverse().map((row) => row.reduce((text, cell) => {
    if (cell) return text + cell;
    const last = text.at(-1);
    return last && /\d/.test(last) ? text.slice(0, -1) + (Number(last) + 1) : `${text}1`;
  }, '')).join('/') + ' w - - 0 1';
  const blackInCheck = () => {
    const position = new Position(toFen());
    position.powers[WHITE] = myPowers;
    position.powers[BLACK] = theirPowers;
    return position.inCheck(BLACK);
  };
  // White moves first, so black must not start in check. If it would, its king swaps places along the back row.
  const top = rows[size - 1];
  for (const file of byCentre) {
    if (!blackInCheck()) break;
    const at = top.indexOf('k');
    [top[at], top[file]] = [top[file], top[at]];
    if (blackInCheck()) [top[at], top[file]] = [top[file], top[at]];
  }
  return toFen();
}

/** A position for a fight, with both sides' powers set. */
export function positionFor(fight: Fight, myPowers: number) {
  const position = new Position(fight.fen);
  position.powers[WHITE] = myPowers;
  position.powers[BLACK] = fight.enemyPowers;
  return position;
}

/** Your pieces still on the board at the end, apart from the king. Pawns that became queens come back as queens. */
export function survivors(position: Position): number[] {
  const left: number[] = [];
  for (let file = 0; file < position.size; file++) {
    for (let rank = 0; rank < position.size; rank++) {
      const piece = position.board[square(file, rank)];
      if (piece && piece >> 3 === WHITE && (piece & 7) !== KING) left.push(piece & 7);
    }
  }
  return left.sort((a, b) => b - a);
}

export type Outcome = 'won' | 'drawn' | 'lost';

/**
 * Whether a fight is over. Besides checkmate, a side whose king is left alone loses, so that a weak player who has
 * taken everything does not have to find a mate with too few pieces on a small board.
 */
/** How many moves each side gets in a fight, by board size. Fights are short: get ahead, and stay ahead. */
export const MOVE_LIMIT: Record<number, number> = { 5: 20, 6: 25, 7: 30, 8: 35 };
export const moveLimit = (size: number) => MOVE_LIMIT[size] ?? 35;
/** Piece values for deciding a fight at the move limit: pawn 1, knight and bishop 3, rook 5, queen 9. */
const POINTS = [0, 1, 3, 3, 5, 9, 0];
/** Material on the board for each side, [white, black], in pawns. */
export function material(position: Position): [number, number] {
  const sum: [number, number] = [0, 0];
  for (let sq = 0; sq < 128; sq = (sq + 9) & ~8) {
    const piece = position.board[sq];
    if (piece && piece < 16) sum[piece >> 3] += POINTS[piece & 7];
  }
  return sum;
}

/**
 * What each side has gained from trades since the fight began, in pawns: material now minus material at the start,
 * so captures count for the taker and a promoted pawn counts for its owner. Bosses start with bigger armies, so the
 * score at the move limit compares trades, not totals.
 */
export function trades(position: Position, start: [number, number]): number {
  const [mine, theirs] = material(position);
  return (mine - start[0]) - (theirs - start[1]);
}

/**
 * Whether a fight is over, and how. `plies` is the number of moves both sides have made: once each side has made
 * its full share, whoever has done better from trades wins, and even trades are a draw. `start` is the material at
 * the start of the fight.
 */
export function fightOver(position: Position, plies = 0, start?: [number, number]): { outcome: Outcome; by: string } | null {
  const end = position.result();
  if (end) return { outcome: end.winner === WHITE ? 'won' : end.winner === null ? 'drawn' : 'lost', by: end.by };
  const count = [0, 0];
  for (let sq = 0; sq < 128; sq = (sq + 9) & ~8) {
    const piece = position.board[sq];
    if (piece && piece < 16 && (piece & 7) !== KING) count[piece >> 3]++;
  }
  if (!count[BLACK] && count[WHITE]) return { outcome: 'won', by: 'taking every piece but the king' };
  if (!count[WHITE] && count[BLACK]) return { outcome: 'lost', by: 'losing every piece but the king' };
  if (start && plies >= 2 * moveLimit(position.size)) {
    const score = trades(position, start);
    if (score > 0) return { outcome: 'won', by: `winning the trades when the moves ran out (+${score})` };
    if (score < 0) return { outcome: 'lost', by: `losing the trades when the moves ran out (${score})` };
    return { outcome: 'drawn', by: 'even trades when the moves ran out' };
  }
  return null;
}

/** What a fight pays: more later in the run, more for a boss. */
export const reward = (level: number) => 3 + Math.floor(level / 5) + (isBoss(level) ? 6 : 0);

/** Move on after a fight. Only checkmate wins: a loss or a draw costs a heart, and the fight is played again with the army from before it. */
export function afterFight(run: Run, outcome: Outcome, left: number[], meta: Meta): Run {
  if (outcome !== 'won') {
    const hearts = run.hearts - 1;
    return { ...run, hearts, over: hearts <= 0 };
  }
  const boss = isBoss(run.level);
  const next: Run = {
    ...run, army: left, level: run.level + 1, bosses: run.bosses + (boss ? 1 : 0),
    coins: run.coins + reward(run.level), rerolls: 0, won: run.won || run.level === FINAL,
  };
  return { ...next, shop: stock(next, meta) };
}

const PIECE_PRICE = [0, 2, 5, 5, 8, 13, 0];
const POWER_PRICE = [0, 6, 9, 9, 10, 14, 8];
/**
 * Fights pay more as the run goes on, so the shop charges more too: half as much again with each chapter, up to three
 * times the first chapter's prices. A purchase costs about the same number of wins all the way through.
 */
export const priceScale = (level: number) => Math.min(3, 1 + Math.floor((level - 1) / 10) * 0.5);

/** Four things to buy, picked for this point in the run. Pieces you have no room for are not offered. */
export function stock(run: Run, meta: Meta): Item[] {
  const random = randomFrom(run.seed * 7 + run.level * 101 + run.rerolls * 13);
  const off = owned(meta, 'discount', run.difficulty);
  const scale = priceScale(run.level);
  const chapter = chapterOf(run.level);
  const kinds = [PAWN, PAWN, KNIGHT, BISHOP, ...(chapter.kind >= ROOK ? [ROOK] : []), ...(chapter.kind >= QUEEN ? [QUEEN] : [])];
  const items: Item[] = [];
  const hasRoom = run.army.length < room(chapter.size);
  for (let i = 0; i < 40 && items.length < 4; i++) {
    const roll = random();
    let item: Item;
    if (roll < 0.55 && hasRoom) {
      const piece = kinds[Math.floor(random() * kinds.length)];
      item = { kind: 'piece', piece, price: PIECE_PRICE[piece] };
    } else if (roll < 0.9) {
      const piece = 1 + Math.floor(random() * 6);
      if (run.powers & (1 << piece)) continue;
      item = { kind: 'power', piece, price: POWER_PRICE[piece] };
    } else item = { kind: 'heart', price: 7 };
    if (items.some((it) => it.kind === item.kind && it.piece === item.piece)) continue;
    // The discount rises with the prices, so it is worth as much late in a run as early.
    items.push({ ...item, price: Math.max(1, Math.round(item.price * scale) - Math.round(off * scale)) });
  }
  return items;
}

export function buy(run: Run, index: number): Run | null {
  const item = run.shop?.[index];
  if (!item || run.coins < item.price) return null;
  const shop = run.shop!.filter((_, i) => i !== index);
  const coins = run.coins - item.price;
  if (item.kind === 'heart') return { ...run, coins, shop, hearts: run.hearts + 1 };
  if (item.kind === 'power') return { ...run, coins, shop, powers: run.powers | (1 << item.piece!) };
  if (run.army.length >= room(chapterOf(run.level).size)) return null;
  return { ...run, coins, shop, army: [...run.army, item.piece!].sort((a, b) => b - a) };
}

export const rerollPrice = (run: Run) => Math.round((1 + run.rerolls) * priceScale(run.level));
export function reroll(run: Run, meta: Meta): Run | null {
  if (run.coins < rerollPrice(run)) return null;
  const next = { ...run, coins: run.coins - rerollPrice(run), rerolls: run.rerolls + 1 };
  return { ...next, shop: stock(next, meta) };
}

export const POWER_TEXT = [
  '', 'Pawns can also step sideways.', 'Knights can also step like a king.', 'Bishops can also step one square straight.',
  'Rooks can also step one square diagonally.', 'Queens can also jump like a knight.', 'Your king can also jump like a knight.',
];
