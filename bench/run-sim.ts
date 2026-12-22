/**
 * Plays whole runs with a computer standing in for the player, to set how hard each difficulty is.
 *
 *   node --experimental-strip-types bench/run-sim.ts <difficulty 0-4> <runs> <seed> [player level, default beginner]
 *
 * Prints one line per run: the level reached and whether it beat the King.
 */
import { think, type Level } from '../src/engine/player.ts';
import { WHITE } from '../src/engine/position.ts';
import { afterFight, buy, fightFor, fightOver, material, newMeta, newRun, positionFor, survivors, type Outcome, type Run } from '../src/run/run.ts';

const [difficulty, runs, seed, player = 'beginner'] = process.argv.slice(2);
const meta = newMeta();

function fight(run: Run): { outcome: Outcome; left: number[] } {
  const setup = fightFor(run);
  const position = positionFor(setup, run.powers);
  const start = material(position);
  for (let ply = 0; ply < 200; ply++) {
    const end = fightOver(position, ply, start);
    if (end) return { outcome: end.outcome, left: survivors(position) };
    const move = position.turn === WHITE
      ? think(position, player as Level).move
      : think(position, setup.strength, Math.random, { style: setup.style }).move;
    position.make(move);
  }
  return { outcome: 'drawn', left: survivors(position) };
}

/** A simple shopper: the dearest thing it can afford, again and again. */
function shop(run: Run): Run {
  for (;;) {
    const options = (run.shop ?? []).map((item, i) => ({ item, i })).filter(({ item }) => item.price <= run.coins)
      .sort((a, b) => b.item.price - a.item.price);
    const bought = options.length ? buy(run, options[0].i) : null;
    if (!bought) return { ...run, shop: null };
    run = bought;
  }
}

for (let r = 0; r < Number(runs); r++) {
  let run = newRun(Number(difficulty), meta, Number(seed) * 1000 + r);
  let fights = 0;
  while (!run.over && !run.won && fights < 120) {
    const { outcome, left } = fight(run);
    fights++;
    run = afterFight(run, outcome, left, meta);
    if (run.shop) run = shop(run);
  }
  console.log(JSON.stringify({ difficulty: Number(difficulty), level: run.level, won: run.won, fights }));
}
