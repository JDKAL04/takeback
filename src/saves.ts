/** Saved games. They live in this browser, and are copied to the player's account when there is one (see cloud.ts). */
import { LEVELS, STYLES, type Level, type Style } from './engine/player.ts';
import { BLACK, Position, WHITE, from, promotionOf, squareName, to, type Move, type Side } from './engine/position.ts';

export interface SavedGame {
  id: string;
  /** The side the person plays. */
  side: Side;
  level: Level;
  /** Missing in games saved before there were personalities. */
  style?: Style;
  /** Moves such as e2e4 and e7e8q, with spaces between. */
  moves: string;
  /** 1-0, 0-1, 1/2-1/2, or * while it is being played. */
  result: string;
  updated: string;
  /** The computer thought as long as the person did. Missing in older games. */
  mirror?: boolean;
  /** How often the person took a move back. */
  takebacks?: number;
  /** Kept as a mark, so that a game deleted here is also deleted elsewhere. */
  deleted?: boolean;
}

const KEY = 'chess.games';

export const writeMove = (move: Move) => squareName(from(move)) + squareName(to(move)) + (promotionOf(move) ? ' nbrq'[promotionOf(move) - 1] : '');

/** The moves of a saved game, or null if they are not a real game. Saves can come from an older version or be damaged. */
export function readMoves(text: string): Move[] | null {
  const position = new Position();
  const moves: Move[] = [];
  for (const word of text.split(' ').filter(Boolean)) {
    const move = position.moves().find((m) => writeMove(m) === word);
    if (move === undefined) return null;
    position.make(move);
    moves.push(move);
  }
  return moves;
}

export function isSavedGame(value: unknown): value is SavedGame {
  const game = value as SavedGame;
  return typeof game === 'object' && game !== null && typeof game.id === 'string' && (game.side === WHITE || game.side === BLACK)
    && Object.hasOwn(LEVELS, game.level) && typeof game.moves === 'string' && ['1-0', '0-1', '1/2-1/2', '*'].includes(game.result)
    && !Number.isNaN(Date.parse(game.updated))
    && (game.style === undefined || Object.hasOwn(STYLES, game.style))
    && (game.mirror === undefined || typeof game.mirror === 'boolean')
    && (game.takebacks === undefined || (Number.isInteger(game.takebacks) && game.takebacks >= 0));
}

export function loadAll(): SavedGame[] {
  try {
    const found: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return Array.isArray(found) ? found.filter(isSavedGame).filter((game) => readMoves(game.moves)) : [];
  } catch {
    return [];
  }
}

/** False if the browser would not store it, for example because its storage is full or switched off. */
export function storeAll(games: SavedGame[]): boolean {
  try {
    localStorage.setItem(KEY, JSON.stringify(games));
    return true;
  } catch {
    return false;
  }
}

/** Two lists into one. When both have a game, the one that changed last wins. */
export function merge(mine: SavedGame[], theirs: SavedGame[]): SavedGame[] {
  const all = new Map(mine.map((game) => [game.id, game]));
  for (const game of theirs) {
    const known = all.get(game.id);
    if (!known || Date.parse(game.updated) > Date.parse(known.updated)) all.set(game.id, game);
  }
  return [...all.values()].sort((a, b) => Date.parse(b.updated) - Date.parse(a.updated));
}
