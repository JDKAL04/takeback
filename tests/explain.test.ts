import { describe, expect, it } from 'vitest';
import { explain } from '../src/engine/explain.ts';
import { moveFrom } from '../src/engine/notation.ts';
import { Position } from '../src/engine/position.ts';

const say = (fen: string, move: string) => {
  const position = new Position(fen);
  const text = explain(position, moveFrom(position, move)!);
  expect(position.fen).toBe(new Position(fen).fen);
  return text;
};

describe('explaining a move', () => {
  it('names forks', () => {
    expect(say('3qk2r/8/8/4N3/8/8/8/4K3 w - - 0 1', 'Nf7')).toBe('Nf7: attacks two pieces at once, the rook on h8 and the queen on d8 (a fork).');
    expect(say('3q3k/8/8/4N3/8/8/8/4K3 w - - 0 1', 'Nf7+')).toBe('Nf7+: check and attacks the queen on d8 at the same time (a fork).');
  });
  it('names skewers and pins', () => {
    expect(say('8/4R3/p4kpp/3B4/5q2/8/5P1P/6K1 w - - 0 1', 'Rf7+')).toBe('Rf7+: check and the queen on f4 behind the king is next in line (a skewer).');
    expect(say('4k3/3n4/8/8/B7/8/8/4K3 w - - 0 1', 'Bb5')).toMatch(/pins the knight on d7: it can't move without exposing the king/);
  });

  it('names captures, mate and castling', () => {
    expect(say('6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1', 'Ra8#')).toBe('Ra8#: checkmate.');
    expect(say('4k3/8/8/3p4/4P3/8/8/4K3 w - - 0 1', 'exd5')).toMatch(/^exd5: takes the pawn on d5/);
    expect(say('4k3/8/8/8/8/8/8/4K2R w K - 0 1', 'O-O')).toMatch(/^O-O: castles/);
  });
  it('sees a discovered attack and a mate threat', () => {
    expect(say('3qk3/8/8/8/8/8/3N4/3RK3 w - - 0 1', 'Nf3')).toMatch(/opens a line for the rook on d1 to hit the queen on d8/);
    expect(say('6k1/5ppp/8/8/8/8/R7/6K1 w - - 0 1', 'Rb2')).toMatch(/threatens checkmate/);
  });
});
