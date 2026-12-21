import { describe, expect, it } from 'vitest';
import { perft, Position, squareName, from, to, START } from '../src/engine/position.ts';

/** Totals published at https://www.chessprogramming.org/Perft_Results */
const KNOWN: [string, string, number[]][] = [
  ['the start', START, [20, 400, 8902, 197281, 4865609]],
  ['castling, pins and en passant', 'r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1', [48, 2039, 97862, 4085603]],
  ['en passant that uncovers a check', '8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1', [14, 191, 2812, 43238, 674624]],
  ['promotions', 'r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq - 0 1', [6, 264, 9467, 422333]],
  ['promotions while in trouble', 'rnbq1k1r/pp1Pbppp/2p5/8/2B5/8/PPP1NnPP/RNBQK2R w KQ - 1 8', [44, 1486, 62379, 2103487]],
  ['a normal middle game', 'r4rk1/1pp1qppp/p1np1n2/2b1p1B1/2B1P1b1/P1NP1N2/1PP1QPPP/R4RK1 w - - 0 10', [46, 2079, 89890, 3894594]],
];

const play = (position: Position, line: string) => {
  for (const text of line.split(' ')) {
    const move = position.moves().find((m) => squareName(from(m)) + squareName(to(m)) === text.slice(0, 4));
    if (!move) throw new Error(`${text} is not possible in ${position.fen}`);
    position.make(move);
  }
  return position;
};

describe('every possible move, counted', () => {
  it.each(KNOWN)('%s', (_, fen, totals) => {
    const position = new Position(fen);
    totals.forEach((total, i) => expect(perft(position, i + 1)).toBe(total));
    expect(position.fen).toBe(fen); // everything was put back
  });
});

describe('positions', () => {
  it('reads and writes FEN', () => {
    for (const [, fen] of KNOWN) expect(new Position(fen).fen).toBe(fen);
  });

  it('identifies a position by what is on the board, not by how it got there', () => {
    const one = play(new Position(), 'g1f3 g8f6 b1c3 b8c6');
    const other = play(new Position(), 'b1c3 b8c6 g1f3 g8f6');
    expect([one.low, one.high]).toEqual([other.low, other.high]);
    const fresh = new Position(one.fen);
    expect([fresh.low, fresh.high]).toEqual([one.low, one.high]);
  });
});

describe('how a game ends', () => {
  it.each([
    ['rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR w KQkq - 1 3', { winner: 1, by: 'checkmate' }],
    ['7k/5Q2/6K1/8/8/8/8/8 b - - 0 1', { winner: null, by: 'stalemate' }],
    ['8/8/4k3/8/8/3NK3/8/8 w - - 0 1', { winner: null, by: 'not enough pieces' }],
    ['8/8/4k1b1/8/8/3BK3/8/8 w - - 0 1', { winner: null, by: 'not enough pieces' }],
    ['8/8/4k3/8/7b/3BK3/8/8 w - - 0 1', null], // bishops on different colours can still give mate
    ['8/8/4k3/7p/8/4K3/8/7R w - - 100 90', { winner: null, by: 'the fifty-move rule' }],
    ['8/8/4k3/7p/8/4K3/8/7R w - - 99 90', null],
    ['8/8/4k3/8/8/2NNK3/8/8 w - - 0 1', null],
  ])('%s', (fen, result) => expect(new Position(fen).result()).toEqual(result));

  it('sees threefold repetition', () => {
    const position = play(new Position(), 'g1f3 g8f6 f3g1 f6g8 g1f3 g8f6 f3g1');
    expect(position.result()).toBeNull();
    expect(play(position, 'f6g8').result()).toEqual({ winner: null, by: 'threefold repetition' });
  });
});
