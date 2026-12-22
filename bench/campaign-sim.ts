/**
 * Plays a player's first runs on one difficulty, one after another, the way a person would: stars from each run are
 * spent on lasting upgrades before the next. Shows how much the upgrades help from one run to the next.
 *
 *   node --experimental-strip-types bench/campaign-sim.ts <difficulty 0-4> <players> <runs each> <seed> [player level]
 *
 * The player level defaults to the one each difficulty is meant for. Prints one line per run.
 */
import { think, type Level } from '../src/engine/player.ts';
import { WHITE } from '../src/engine/position.ts';
import {
  BOSS_BONUS, DIFFICULTIES, UPGRADES, afterFight, buy, buyUpgrade, countRun, fightFor, fightOver, material, newMeta, newRun, owned, positionFor, survivors,
  type Meta, type Outcome, type Run,
} from '../src/run/run.ts';

/** Who each difficulty is for: Easiest a below-average player (about 900 on Lichess), up to Hard and Hardest for 2100+. */
export const PLAYER_FOR: Level[] = ['beginner', 'casual', 'club', 'strong', 'strong'];

const [difficultyArg, playersArg, runsArg, seedArg, levelArg] = process.argv.slice(2);
const difficulty = Number(difficultyArg);
const player = (levelArg ?? PLAYER_FOR[difficulty]) as Level;
/**
 * The 2100+ player looks 7 moves ahead on every move, which makes a run take about 15 minutes. As a stand-in it stops
 * after 20,000 positions a move (about 5 moves ahead, roughly a 2000 player), so a run takes a couple of minutes.
 */
const playerHow = player === 'strong' ? { depth: 7, nodes: 20000 } : player;

// For tuning: try a different end strength (and start strength) for this difficulty without changing the game.
if (process.env.TUNE_TO) DIFFICULTIES[difficulty].to = Number(process.env.TUNE_TO);
if (process.env.TUNE_BOSS_PER) BOSS_BONUS.perDifficulty = Number(process.env.TUNE_BOSS_PER);
if (process.env.TUNE_FROM) DIFFICULTIES[difficulty].from = Number(process.env.TUNE_FROM);

function fight(run: Run): { outcome: Outcome; left: number[] } {
  const setup = fightFor(run);
  const position = positionFor(setup, run.powers);
  const start = material(position);
  for (let ply = 0; ply < 200; ply++) {
    const end = fightOver(position, ply, start);
    if (end) return { outcome: end.outcome, left: survivors(position) };
    const move = position.turn === WHITE
      ? think(position, playerHow).move
      : think(position, setup.strength, Math.random, { style: setup.style }).move;
    position.make(move);
  }
  return { outcome: 'drawn', left: survivors(position) };
}

/** In the shop: the dearest thing it can afford, again and again. */
function shop(run: Run): Run {
  for (;;) {
    const options = (run.shop ?? []).map((item, i) => ({ item, i })).filter(({ item }) => item.price <= run.coins)
      .sort((a, b) => b.item.price - a.item.price);
    const bought = options.length ? buy(run, options[0].i) : null;
    if (!bought) return { ...run, shop: null };
    run = bought;
  }
}

/** Between runs: the cheapest next upgrade it can afford, again and again. */
function spendStars(meta: Meta): Meta {
  for (;;) {
    const next = UPGRADES.map((u) => ({ id: u.id, price: u.costs[owned(meta, u.id, difficulty)] }))
      .filter((u) => u.price !== undefined && u.price <= meta.stars[difficulty])
      .sort((a, b) => a.price! - b.price!)[0];
    const bought = next ? buyUpgrade(meta, next.id, difficulty) : null;
    if (!bought) return meta;
    meta = bought;
  }
}

for (let p = 0; p < Number(playersArg); p++) {
  let meta = newMeta();
  for (let r = 1; r <= Number(runsArg); r++) {
    let run = newRun(difficulty, meta, Number(seedArg) * 100000 + p * 100 + r);
    let fights = 0;
    while (!run.over && !run.won && fights < 150) {
      const { outcome, left } = fight(run);
      fights++;
      run = afterFight(run, outcome, left, meta);
      if (run.shop) run = shop(run);
    }
    meta = spendStars(countRun(meta, run));
    const upgrades = Object.values(meta.upgrades[difficulty]).reduce((a, b) => a + b, 0);
    console.log(JSON.stringify({ difficulty, player, who: `${seedArg}-${p}`, run: r, level: run.level, won: run.won, upgrades }));
  }
}
