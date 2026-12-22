import { describe, expect, it } from 'vitest';
import { evaluate, tilt } from '../src/engine/evaluate.ts';
import { replay } from '../src/engine/notation.ts';
import { think } from '../src/engine/player.ts';
import { findPuzzles } from '../src/engine/puzzles.ts';
import { Position, WHITE, isCastle, type Move } from '../src/engine/position.ts';

const movesOf = (texts: string[]): Move[] => {
  const position = replay(texts)!;
  return position.past.map((p) => p.move);
};

describe('personalities', () => {
  it('the knight lover rates a knight above a bishop, and plain goes back to normal', () => {
    const knight = new Position('4k3/8/8/8/8/8/8/2N1K3 w - - 0 1');
    const bishop = new Position('4k3/8/8/8/8/8/8/2B1K3 w - - 0 1');
    think(new Position(), { depth: 1 }, Math.random, { style: 'knights' });
    expect(evaluate(knight)).toBeGreaterThan(evaluate(bishop));
    think(new Position(), { depth: 1 });
    expect(tilt).toMatchObject({ knight: 0, bishop: 0, keeper: -1, push: 0, hunt: 0, walk: 0, caution: 0, greed: 0 });
  });

  it('the stubborn one values keeping pieces when it is behind, and only then', () => {
    const behind = new Position('r3k3/8/8/8/8/8/8/1N2K2R b - - 0 1'); // black, to move, is a knight down
    const plain = evaluate(behind);
    think(new Position('4k3/8/8/8/8/8/8/4K3 b - - 0 1'), { depth: 1 }, Math.random, { style: 'stubborn' });
    expect(evaluate(behind)).toBeGreaterThan(plain);
    think(new Position(), { depth: 1 });
  });

  it('never castles, even when castling is the only sensible move', () => {
    const position = new Position('r3k2r/pppq1ppp/2npbn2/2b1p3/2B1P3/2NPBN2/PPPQ1PPP/R3K2R w KQkq - 0 1');
    for (let i = 0; i < 5; i++) expect(isCastle(think(position, 'club', Math.random, { style: 'uncastled' }).move)).toBe(false);
  });

  it('the moody one answers fast when winning', () => {
    const winning = new Position('4k3/8/8/8/8/8/8/QQQQK3 w - - 0 1');
    const t = performance.now();
    expect(think(winning, 'best', Math.random, { style: 'moody' }).depth).toBeLessThanOrEqual(2);
    expect(performance.now() - t).toBeLessThan(1000);
  });

  it('thinks about as long as it is told to', () => {
    const t = performance.now();
    think(new Position(), 'strong', Math.random, { time: 300 });
    expect(performance.now() - t).toBeLessThan(1500);
  });
});

describe('puzzles from a game', () => {
  it('finds a missed mate, and accepts only the mate', () => {
    const game = movesOf(['e4', 'e5', 'Qh5', 'Nc6', 'Bc4', 'Nf6', 'Qf3', 'Nd4']);
    const found = findPuzzles(game, WHITE);
    const missed = found.find((f) => f.ply === 6)!;
    expect(missed.played).toBe('Qf3');
    expect(missed.answers).toEqual(['Qxf7#']);
    expect(missed.gain).toBeGreaterThan(900);
  });

  it('finds nothing in a short game without mistakes', () => {
    expect(findPuzzles(movesOf(['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6']), WHITE)).toEqual([]);
  });
});
