/**
 * How fights end at a given level and difficulty: plays the same fight many times with a stand-in player.
 *   node --experimental-strip-types bench/fight-outcomes.ts <difficulty> <level> <games>
 */
import { think, type Level } from '../src/engine/player.ts';
import { WHITE } from '../src/engine/position.ts';
import { fightFor, fightOver, material, newMeta, newRun, positionFor } from '../src/run/run.ts';

const [d, level, games] = process.argv.slice(2).map(Number);
const player: Level[] = ['beginner', 'casual', 'club', 'strong', 'strong'];
const how = player[d] === 'strong' ? { depth: 7, nodes: 20000 } : player[d];
const tally: Record<string, number> = {};
for (let g = 0; g < games; g++) {
  const run = { ...newRun(d, newMeta(), 1000 + g), level };
  const setup = fightFor(run);
  const position = positionFor(setup, run.powers);
  const start = material(position);
  let end = null;
  for (let ply = 0; ply < 200 && !end; ply++) {
    end = fightOver(position, ply, start);
    if (end) break;
    position.make(position.turn === WHITE ? think(position, how).move : think(position, setup.strength, Math.random, { style: setup.style }).move);
  }
  const key = `${end?.outcome}: ${end?.by.replace(/\(.*\)/, '').trim()}`;
  tally[key] = (tally[key] ?? 0) + 1;
}
console.log(JSON.stringify({ difficulty: d, level, tally }));
