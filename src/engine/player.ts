/**
 * The strengths a person can pick. Weaker ones look less far ahead and sometimes settle for a move that is only nearly best.
 * `rating` is roughly where each one plays on Lichess's scale, from matches against Maia and Stockfish (see README).
 */
import { tilt } from './evaluate.ts';
import { NO_MOVE, isCastle, type Move, type Position } from './position.ts';
import { forget, isMateScore, search, type SearchLimits, type SearchResult } from './search.ts';

export const LEVELS = {
  beginner: { name: 'Beginner', rating: 'about 900 on Lichess', depth: 1, slack: 160 },
  casual: { name: 'Casual', rating: 'about 1300 on Lichess', depth: 2, slack: 90 },
  club: { name: 'Club', rating: 'about 1800 on Lichess', depth: 4, slack: 35 },
  strong: { name: 'Strong', rating: '2100 or more on Lichess', depth: 7, slack: 0 },
  best: { name: 'Best', rating: '2400 or more on Lichess', time: 2000, slack: 0 },
} as const;
export type Level = keyof typeof LEVELS;

/** How the computer plays, on top of how strong it is. */
export const STYLES = {
  plain: { name: 'Plain', about: 'Plays the way its level says, with no habits of its own.', tip: 'Just play good chess.' },
  knights: { name: 'Knight lover', about: 'Rates knights above bishops, so it swaps its bishops off and keeps its knights.', tip: 'Knights are weak in open positions. Trade pawns off to open the board, and keep your bishops.' },
  stubborn: { name: 'Stubborn', about: 'Won\'t trade pieces while it is behind. It keeps everything on the board and makes you break through.', tip: 'Being ahead is not enough: make threats, and win more pieces until it has no defence left.' },
  uncastled: { name: 'Never castles', about: 'Leaves its king in the middle where it started, instead of tucking it away in a corner.', tip: 'A king in the middle is easy to attack. Open the centre and go for it early.' },
  moody: { name: 'Moody', about: 'Plays at once when it is winning, and thinks much longer, and better, when it is losing.', tip: 'Get ahead early, while it is still playing fast.' },
  storm: { name: 'Pawn storm', about: 'A pawn storm is a wave of pawns pushed forward together. This computer keeps pushing its pawns towards you, row after row, to crowd your pieces and make a new queen.', tip: 'Pawns can\'t move backwards. Block the front pawns with your pieces, and take the ones that run ahead of the others.' },
  hunter: { name: 'Hunter', about: 'Brings its pieces as close to your king as it can and keeps them there, looking for a mate.', tip: 'Keep pieces next to your king to guard it, and trade off its attackers when you can.' },
  greedy: { name: 'Greedy', about: 'Takes whatever it can, and hates giving anything back.', tip: 'Offer it a pawn that is poisoned: one that, once taken, lets you win something bigger.' },
  cautious: { name: 'Cautious', about: 'Keeps its king wrapped in pawns before it does anything else, so it is slow to attack.', tip: 'Use the time it spends hiding: bring all your pieces out and take the middle of the board.' },
  walker: { name: 'King walker', about: 'Marches its own king up the board and uses it as a fighting piece.', tip: 'A king out in the open can be checkmated. Keep your queen and rooks ready to trap it.' },
} as const;
export type Style = keyof typeof STYLES;

/** A strength that is not one of the five levels, for the run mode. */
export interface Strength {
  depth: number;
  slack: number;
}

export interface Options {
  style?: Style;
  /** Think this many milliseconds instead of to the level's depth. The level still decides how often it settles for less. */
  time?: number;
}

let tilted = '';
/**
 * Set the scoring for this personality. The memory of searched positions was scored the old way, so it goes. Board
 * size and powers change scores and moves too, so they are part of the key.
 */
function lean(style: Style, position: Position) {
  const side = position.turn;
  const key = `${style}${side}${position.size}${position.powers}`;
  if (key === tilted) return;
  tilted = key;
  tilt.knight = style === 'knights' ? 45 : 0;
  tilt.bishop = style === 'knights' ? -40 : 0;
  tilt.keeper = style === 'stubborn' ? side : -1;
  tilt.side = side;
  tilt.push = style === 'storm' ? 14 : 0;
  tilt.hunt = style === 'hunter' ? 12 : 0;
  tilt.walk = style === 'walker' ? 18 : 0;
  tilt.caution = style === 'cautious' ? 1.5 : 0;
  tilt.greed = style === 'greedy' ? 3 : 0;
  forget();
}

export function think(position: Position, how: Level | Strength | SearchLimits | string, random: () => number = Math.random, options: Options = {}): SearchResult {
  const style = options.style ?? 'plain';
  lean(style, position);
  if (typeof how !== 'string' && !('slack' in how)) return search(position, how);
  const { slack, name: _, rating: __, ...levelLimits } = (typeof how === 'string' ? LEVELS[how as Level] : how) as { name?: string; rating?: string; slack: number; depth?: number; time?: number };
  let limits: SearchLimits = options.time ? { time: options.time } : levelLimits;
  const all = position.moves();
  const allowed: Move[] = style === 'uncastled' && all.some((m) => !isCastle(m)) ? all.filter((m) => !isCastle(m)) : all;

  if (style === 'moody') {
    const glance = search(position, { depth: 2 }, allowed).score;
    if (glance > 150) limits = { depth: 2 };
    else if (glance < -100) limits = limits.time ? { time: limits.time * 3 } : { depth: (limits.depth ?? 4) + 2 };
  }

  const best = search(position, limits, allowed);
  if (!slack || best.move === NO_MOVE || isMateScore(best.score)) return best;
  // Give every move a score, and pick one that is at most `slack` worse than the best.
  const rateWith = limits.time ? { depth: Math.min(best.depth, 4) } : limits;
  const rated = allowed.map((move) => search(position, rateWith, [move]));
  const top = Math.max(...rated.map((r) => r.score));
  const good = rated.filter((r) => r.score >= top - slack);
  return good.length ? good[Math.floor(random() * good.length)] : best;
}
