import { Position, squareName, from, to, promotionOf } from '../src/engine/position.ts';
import { forget, search } from '../src/engine/search.ts';
const uci = (m: number) => squareName(from(m)) + squareName(to(m)) + (promotionOf(m) ? ' nbrq'[promotionOf(m) - 1] : '');
const T: [string, string, string][] = [
  ['mate in 2', 'kbK5/pp6/1P6/8/8/8/8/R7 w - - 0 1', 'a1a6'],
  ['mate in 2', 'r1b1kb1r/pppp1ppp/5q2/4n3/3KP3/2N3PN/PPP4P/R1BQ1B1R b kq - 0 1', 'f8c5'],
  ['mate in 3', 'r5rk/5p1p/5R2/4B3/8/8/7P/7K w - - 0 1', 'f6a6'],
  ['wins a queen', '2rr3k/pp3pp1/1nnqbN1p/3pN3/2pP4/2P3Q1/PPB4P/R4RK1 w - - 0 1', 'g3g6'],
  ['tactic', '1k1r4/pp1b1R2/3q2pp/4p3/2B5/4Q3/PPP2B2/2K5 b - - 0 1', 'd6d1'],
  ['tactic', '3r1k2/4npp1/1ppr3p/p6P/P2PPPP1/1NR5/5K2/2R5 w - - 0 1', 'd4d5'],
  ['pawn end game', '8/k7/3p4/p2P1p2/P2P1P2/8/8/K7 w - - 0 1', 'a1b1'],
];
for (const [name, fen, wanted] of T) { forget(); const p = new Position(fen); const r = search(p, { time: 2000 }); console.log(uci(r.move) === wanted ? 'ok  ' : 'MISS', name, uci(r.move), wanted, 'score', r.score, 'depth', r.depth, Math.round(r.nodes / 2000) + 'k/s', p.fen === fen ? '' : 'BOARD CHANGED'); }
forget(); const p = new Position(); const r = search(p, { time: 3000 }); console.log('start', uci(r.move), r.score, 'depth', r.depth, r.nodes);
