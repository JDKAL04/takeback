/**
 * Turns the lines printed by campaign-sim.ts into what the roguelite shows players under "What to expect".
 *
 *   node --experimental-strip-types bench/summarize-campaigns.ts <folder of .jsonl files> > src/run/expect.json
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

interface Line { difficulty: number; player: string; who: string; run: number; level: number; won: boolean; upgrades: number }

const folder = process.argv[2];
const lines: Line[] = readdirSync(folder).filter((f) => f.endsWith('.jsonl'))
  .flatMap((f) => readFileSync(join(folder, f), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l) as Line));

const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  return s.length ? s[Math.floor(s.length / 2)] : 0;
};
const percent = (part: number, whole: number) => (whole ? Math.round((part / whole) * 100) : 0);

const out = [0, 1, 2, 3, 4].map((difficulty) => {
  const mine = lines.filter((l) => l.difficulty === difficulty);
  const players = [...new Set(mine.map((l) => l.who))];
  // Only players whose runs all finished count, so every number is out of the same people.
  const runs = Math.max(0, ...mine.map((l) => l.run));
  const full = players.filter((who) => mine.filter((l) => l.who === who).length === runs);
  const of = (who: string) => mine.filter((l) => l.who === who).sort((a, b) => a.run - b.run);
  const wonBy = (n: number) => percent(full.filter((who) => of(who).slice(0, n).some((l) => l.won)).length, full.length);
  const runN = (n: number) => full.map((who) => of(who)[n - 1]);
  return {
    difficulty,
    player: mine[0]?.player ?? '',
    players: full.length,
    runs,
    firstRunWins: wonBy(1),
    wonBy5: wonBy(Math.min(5, runs)),
    wonBy10: wonBy(Math.min(10, runs)),
    firstRunLevel: median(runN(1).map((l) => l.level)),
    lastRunLevel: median(runN(runs).map((l) => l.level)),
    upgradesBeforeLastRun: median(full.map((who) => of(who)[runs - 2]?.upgrades ?? 0)),
  };
});
console.log(JSON.stringify(out, null, 2));
