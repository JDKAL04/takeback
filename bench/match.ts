/**
 * Play the computer player against Stockfish at a set strength, to put a number on it.
 *
 *   npm install stockfish --prefix some/folder/outside/this/project
 *   node --experimental-strip-types bench/match.ts <path to stockfish-*-lite-single.js> <Elo, 1320 or more> <games> <ms per move> [level]
 *
 * Or against Maia (github.com/CSSLab/maia-chess), which plays like people of one Lichess rating, using lc0:
 *   LC0=path/to/lc0.exe node --experimental-strip-types bench/match.ts <path to maia-1500.pb.gz> 1500 <games> <ms per move> [level]
 */
import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';
import { think } from '../src/engine/player.ts';
import { Position, from, promotionOf, squareName, to } from '../src/engine/position.ts';
import { forget } from '../src/engine/search.ts';

const [path, elo, games, time, level = 'full'] = process.argv.slice(2);
const uci = (m: number) => squareName(from(m)) + squareName(to(m)) + (promotionOf(m) ? ' nbrq'[promotionOf(m) - 1] : '');

const OPENINGS = ['e2e4 e7e5', 'd2d4 d7d5', 'c2c4 e7e5', 'g1f3 d7d5', 'e2e4 c7c5', 'd2d4 g8f6', 'e2e4 e7e6', 'e2e4 c7c6', 'd2d4 g8f6 c2c4 g7g6',
  'e2e4 d7d6', 'c2c4 c7c5', 'e2e4 e7e5 g1f3 b8c6', 'd2d4 d7d5 c2c4 e7e6', 'e2e4 g7g6', 'f2f4 d7d5', 'b2b3 e7e5'];

const maia = path.endsWith('.pb.gz');
const engine = maia
  ? spawn(process.env.LC0!, [`--weights=${path}`], { stdio: ['pipe', 'pipe', 'ignore'] })
  : spawn(process.execPath, [path], { stdio: ['pipe', 'pipe', 'ignore'] });
const lines = createInterface({ input: engine.stdout })[Symbol.asyncIterator]();
const say = (text: string) => engine.stdin.write(text + '\n');
async function until(start: string) {
  for (;;) {
    const { value } = await lines.next();
    if (String(value).startsWith(start)) return String(value);
  }
}
say('uci');
await until('uciok');
if (!maia) {
  say('setoption name UCI_LimitStrength value true');
  say(`setoption name UCI_Elo value ${elo}`);
}

let points = 0;
const tally = { won: 0, drawn: 0, lost: 0 };
for (let game = 0; game < Number(games); game++) {
  const position = new Position();
  const played = OPENINGS[(game >> 1) % OPENINGS.length].split(' ');
  for (const text of played) position.make(position.moves().find((m) => uci(m) === text)!);
  const mine = game % 2;
  forget();
  say('ucinewgame');
  let end = position.result();
  while (!end && played.length < 400) {
    let move: number;
    if (position.turn === mine) move = think(position, level === 'full' ? { time: Number(time) } : level).move;
    else {
      say(`position startpos moves ${played.join(' ')}`);
      say(maia ? 'go nodes 1' : `go movetime ${time}`); // Maia plays its first instinct, as its authors intend
      const reply = (await until('bestmove')).split(' ')[1];
      move = position.moves().find((m) => uci(m) === reply)!;
    }
    played.push(uci(move));
    if (!position.make(move)) throw new Error(`Illegal move ${played.at(-1)} in ${position.fen}`);
    end = position.result();
  }
  const score = !end || end.winner === null ? 0.5 : end.winner === mine ? 1 : 0;
  points += score;
  tally[score === 1 ? 'won' : score ? 'drawn' : 'lost']++;
}
engine.kill();
const share = Math.min(Math.max(points / Number(games), 0.01), 0.99);
console.log(JSON.stringify({ against: Number(elo), ...tally, estimate: Math.round(Number(elo) - 400 * Math.log10(1 / share - 1)) }));
