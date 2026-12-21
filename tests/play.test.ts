import { describe, expect, it } from 'vitest';
import { moveFrom, pgn, replay, san } from '../src/engine/notation.ts';
import { LEVELS, think, type Level } from '../src/engine/player.ts';
import { Position, from, squareName, to, type Move } from '../src/engine/position.ts';
import { evaluate } from '../src/engine/evaluate.ts';
import { forget, isMateScore, MATE, search } from '../src/engine/search.ts';

const name = (move: Move) => squareName(from(move)) + squareName(to(move));

describe('written moves', () => {
  it.each([
    ['r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1', 'e1g1', 'O-O'],
    ['r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1', 'e1c1', 'O-O-O'],
    ['4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 2', 'e5d6', 'exd6'],
    ['4k3/8/8/8/8/8/8/R3K2R w - - 0 1', 'a1d1', 'Rd1'],
    ['4k3/8/8/8/8/8/4K3/R6R w - - 0 1', 'a1d1', 'Rad1'],
    ['4k3/R7/8/8/8/8/4K3/R7 w - - 0 1', 'a1a4', 'R1a4'],
    ['7k/8/8/Q7/8/8/8/Q3Q2K w - - 0 1', 'a1c3', 'Qa1c3+'],
    ['rnbqkbnr/pppp1ppp/8/4p3/6P1/5P2/PPPPP2P/RNBQKBNR b KQkq - 0 2', 'd8h4', 'Qh4#'],
  ])('%s %s', (fen, move, text) => {
    const position = new Position(fen);
    const found = position.moves().find((m) => name(m) === move)!;
    expect(san(position, found)).toBe(text);
    expect(moveFrom(position, text)).toBe(found);
    expect(position.fen).toBe(fen);
  });

  it('gives every move in a position its own text', () => {
    const position = new Position('r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1');
    const texts = position.moves().map((m) => san(position, m));
    expect(new Set(texts).size).toBe(texts.length);
  });

  it('replays a game, and refuses one with an impossible move', () => {
    expect(replay(['e4', 'e5', 'Bc4', 'Nc6', 'Qh5', 'Nf6', 'Qxf7#'])!.result()).toEqual({ winner: 0, by: 'checkmate' });
    expect(replay(['e4', 'Ke7'])).toBeNull();
  });

  it('writes PGN', () => {
    const text = pgn(['e4', 'e5', 'Nf3'], { white: 'A "B"', black: 'C', date: new Date(2026, 0, 5), result: '*' });
    expect(text).toContain('[Date "2026.01.05"]');
    expect(text).toContain('[White "A \\"B\\""]');
    expect(text).toContain('\n\n1. e4 e5 2. Nf3 *\n');
  });
});

/** The slow way: try everything, with no shortcuts. */
function mateIn(position: Position, halfMoves: number): boolean {
  if (halfMoves <= 0) return false;
  return position.moves().some((move) => {
    position.make(move);
    const replies = position.moves();
    const mates = replies.length ? replies.every((reply) => {
      position.make(reply);
      const still = mateIn(position, halfMoves - 2);
      position.unmake();
      return still;
    }) : position.inCheck();
    position.unmake();
    return mates;
  });
}

describe('the computer player', () => {
  it.each([
    ['kbK5/pp6/1P6/8/8/8/8/R7 w - - 0 1', 3],
    ['r5rk/5p1p/5R2/4B3/8/8/7P/7K w - - 0 1', 5],
    ['6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1', 1],
  ])('finds the shortest mate: %s', (fen, halfMoves) => {
    forget();
    const position = new Position(fen);
    expect(mateIn(position, halfMoves)).toBe(true);
    expect(halfMoves === 1 || !mateIn(position, halfMoves - 2)).toBe(true);
    const { score } = search(position, { depth: halfMoves + 3 });
    expect(MATE - score).toBe(halfMoves);
    expect(position.fen).toBe(fen);
  });

  it('judges a position the same from both sides of the board', () => {
    const flip = (fen: string) => {
      const [rows, turn] = fen.split(' ');
      const swapped = rows.split('/').reverse().join('/').replace(/[a-z]/gi, (c) => (c === c.toUpperCase() ? c.toLowerCase() : c.toUpperCase()));
      return `${swapped} ${turn === 'w' ? 'b' : 'w'} - - 0 1`;
    };
    for (const fen of ['r1bq1rk1/pp2bppp/2n1pn2/3p4/2PP4/2N2N2/PP2BPPP/R1BQ1RK1 w - - 0 1', '8/5k2/3p4/1P3K2/8/6P1/8/2R5 b - - 0 1']) {
      expect(evaluate(new Position(fen))).toBe(evaluate(new Position(flip(fen))));
    }
  });

  it('takes a draw by repetition when it is losing', () => {
    forget();
    // White is a queen down, but can check for ever on h5 and e8.
    const { score } = search(new Position('6k1/6p1/8/6Q1/8/8/1q4PP/r5BK w - - 0 1'), { depth: 9 });
    expect(score).toBeGreaterThan(-60);
  });

  it('leaves the board as it was when time runs out', () => {
    const position = new Position();
    search(position, { nodes: 5000 });
    expect([position.fen, position.past.length]).toEqual([new Position().fen, 0]);
  });

  it.each(Object.keys(LEVELS).filter((l) => l !== 'best') as Level[])('%s plays whole legal games', (level) => {
    const position = new Position();
    for (let i = 0; i < 60 && !position.result(); i++) {
      const { move } = think(position, level);
      expect(position.moves()).toContain(move);
      position.make(move);
    }
  });

  it('never throws away a mate, at any strength', () => {
    for (const level of ['beginner', 'casual', 'club'] as Level[]) {
      forget();
      expect(isMateScore(think(new Position('6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1'), level).score)).toBe(true);
    }
  });
});
