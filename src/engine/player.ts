/** The strengths a person can pick. Weaker ones look less far ahead and sometimes settle for a move that is only nearly best. */
import { NO_MOVE, type Position } from './position.ts';
import { isMateScore, search, type SearchLimits, type SearchResult } from './search.ts';

export const LEVELS = {
  beginner: { name: 'Beginner', depth: 1, slack: 160 },
  casual: { name: 'Casual', depth: 2, slack: 90 },
  club: { name: 'Club player', depth: 4, slack: 35 },
  strong: { name: 'Strong', depth: 7, slack: 0 },
  best: { name: 'Best', time: 2000, slack: 0 },
} as const;
export type Level = keyof typeof LEVELS;

export function think(position: Position, how: Level | SearchLimits | string, random: () => number = Math.random): SearchResult {
  if (typeof how !== 'string') return search(position, how);
  const { slack, name: _, ...limits } = LEVELS[how as Level] as { name: string; slack: number; depth?: number; time?: number };
  const best = search(position, limits);
  if (!slack || best.move === NO_MOVE || isMateScore(best.score)) return best;
  // Give every move a score, and pick one that is at most `slack` worse than the best.
  const rated = position.moves().map((move) => search(position, limits, [move]));
  const good = rated.filter((r) => r.score >= best.score - slack);
  return good.length ? good[Math.floor(random() * good.length)] : best;
}
