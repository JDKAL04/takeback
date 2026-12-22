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
  plain: { name: 'Plain', about: 'Plays the way its level says.' },
  knights: { name: 'Knight lover', about: 'Rates knights above bishops, so it swaps its bishops off and keeps its knights.' },
  stubborn: { name: 'Stubborn', about: 'Won\'t trade pieces while it is behind. You have to break through.' },
  uncastled: { name: 'Never castles', about: 'Leaves its king where it started.' },
  moody: { name: 'Moody', about: 'Plays at once when it is winning, and takes much longer when it is losing.' },
} as const;
export type Style = keyof typeof STYLES;

export interface Options {
  style?: Style;
  /** Think this many milliseconds instead of to the level's depth. The level still decides how often it settles for less. */
  time?: number;
}

let tilted = '';
/** Set the scoring for this personality. The memory of searched positions was scored the old way, so it goes. */
function lean(style: Style, side: number) {
  const key = `${style}${side}`;
  if (key === tilted) return;
  tilted = key;
  tilt.knight = style === 'knights' ? 45 : 0;
  tilt.bishop = style === 'knights' ? -40 : 0;
  tilt.keeper = style === 'stubborn' ? side : -1;
  forget();
}

export function think(position: Position, how: Level | SearchLimits | string, random: () => number = Math.random, options: Options = {}): SearchResult {
  const style = options.style ?? 'plain';
  lean(style, position.turn);
  if (typeof how !== 'string') return search(position, how);
  const { slack, name: _, rating: __, ...levelLimits } = LEVELS[how as Level] as { name: string; rating: string; slack: number; depth?: number; time?: number };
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
