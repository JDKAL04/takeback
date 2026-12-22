import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { BLACK, KNIGHT, PAWN, Position, QUEEN, WHITE } from '../src/engine/position.ts';
import {
  BOSSES, CHAPTERS, DIFFICULTIES, FINAL, afterFight, mergeMeta, buy, buyUpgrade, chapterOf, fightFor, fightOver, isBoss, newMeta, newRun,
  material, moveLimit, positionFor, trades, priceScale, stock, readMeta, rerollPrice, room, setUp, skillFor, starsFor, strengthAt, survivors,
} from '../src/run/run.ts';
import { songFor } from '../src/run/sound.ts';

describe('the run', () => {
  it('has fifty levels in six chapters, bosses at 10, 20, 30, 40, 49 and 50, and goes on after', () => {
    expect(CHAPTERS.map((c) => c.last)).toEqual([10, 20, 30, 40, 49, 50]);
    expect([...Array(FINAL)].map((_, i) => i + 1).filter(isBoss)).toEqual([10, 20, 30, 40, 49, 50]);
    expect(chapterOf(51).size).toBe(8);
    expect(isBoss(60)).toBe(true);
    expect(chapterOf(5).size).toBeLessThan(chapterOf(45).size);
  });

  it('sets up a fair, playable position for every level, with every army size', () => {
    const meta = newMeta();
    for (let level = 1; level <= 70; level++) {
      for (const armySize of [1, 3, 8, 20]) {
        const run = { ...newRun(2, meta, 12345), level, army: Array(armySize).fill(PAWN).fill(KNIGHT, 0, 2), powers: 1 << QUEEN };
        const fight = fightFor(run);
        const position = positionFor(fight, run.powers);
        expect(position.size, `level ${level}`).toBe(chapterOf(level).size);
        expect(position.kings[WHITE], `level ${level}`).toBeGreaterThanOrEqual(0);
        expect(position.kings[BLACK], `level ${level}`).toBeGreaterThanOrEqual(0);
        expect(position.inCheck(BLACK), `level ${level}: ${fight.fen}`).toBe(false);
        expect(position.moves().length, `level ${level}`).toBeGreaterThan(0);
        expect(survivors(position).length).toBe(Math.min(armySize, room(position.size)));
      }
    }
  });

  it('gets harder as it goes, and each difficulty is harder than the one before', () => {
    for (let d = 0; d < DIFFICULTIES.length; d++) {
      expect(skillFor(40, d)).toBeGreaterThan(skillFor(2, d));
      if (d) expect(skillFor(25, d)).toBeGreaterThan(skillFor(25, d - 1));
    }
    expect(strengthAt(0).slack).toBeGreaterThan(strengthAt(10).slack);
    expect(strengthAt(10).depth).toBeGreaterThan(strengthAt(0).depth);
  });

  it('a loss costs a heart and keeps the army from before; a win pays and opens the shop', () => {
    const meta = newMeta();
    const run = newRun(4, meta, 1);
    const lost = afterFight(run, 'lost', [], meta);
    expect(lost.hearts).toBe(run.hearts - 1);
    expect(lost.over).toBe(true); // Hardest has one heart
    expect(lost.army).toEqual(run.army);
    const won = afterFight(run, 'won', [PAWN], meta);
    expect(won.level).toBe(2);
    expect(won.army).toEqual([PAWN]);
    expect(won.coins).toBeGreaterThan(run.coins);
    expect(won.shop!.length).toBeGreaterThan(0);
  });

  it('the shop takes coins and gives what it sells, and refuses what you cannot afford', () => {
    const meta = newMeta();
    const run = { ...afterFight(newRun(2, meta, 7), 'won', [PAWN], meta), coins: 100 };
    const item = run.shop![0];
    const bought = buy(run, 0)!;
    expect(bought.coins).toBe(100 - item.price);
    expect(bought.shop).toHaveLength(run.shop!.length - 1);
    expect(buy({ ...run, coins: 0 }, 0)).toBeNull();
  });

  it('lasting upgrades cost stars and change the next run', () => {
    let meta = { ...newMeta(), stars: [0, 0, 100, 0, 0] };
    meta = buyUpgrade(meta, 'pawn', 2)!;
    meta = buyUpgrade(meta, 'heart', 2)!;
    meta = buyUpgrade(meta, 'piece', 2)!;
    expect(meta.stars).toEqual([0, 0, 100 - 3 - 8 - 8, 0, 0]);
    const run = newRun(2, meta, 1);
    expect(run.army.filter((k) => k === PAWN)).toHaveLength(3);
    expect(run.hearts).toBe(DIFFICULTIES[2].hearts + 1);
    // Upgrades bought on one difficulty do nothing on another, and its stars can't be spent there.
    const harder = newRun(3, meta, 1);
    expect(harder.army.filter((k) => k === PAWN)).toHaveLength(2);
    expect(harder.hearts).toBe(DIFFICULTIES[3].hearts);
    expect(buyUpgrade(meta, 'pawn', 3)).toBeNull();
    expect(buyUpgrade(newMeta(), 'pawn', 2)).toBeNull();
    expect(starsFor({ ...run, level: 11, bosses: 1 })).toBe(3 + 2);
  });

  it('every music file has a title, a composer and its page, for the now-playing line', async () => {
    const { readdirSync } = await import('node:fs');
    const { SONGS } = await import('../src/run/sound.ts');
    const files = [...readdirSync('public/music').filter((f) => f.includes('.')), ...readdirSync('public/music/lofi')];
    for (const f of files) expect(SONGS[f]?.page, f).toMatch(/^https:\/\/opengameart\.org\/content\//);
  });

  it('an old save with one pot of stars keeps them on the difficulty it was played on most', () => {
    const old = readMeta({ stars: 9, upgrades: { pawn: 1 }, stats: { ...newMeta().stats, runsBy: [1, 4, 0, 0, 0] } } as never);
    expect(old.stars).toEqual([0, 9, 0, 0, 0]);
    expect(old.upgrades[1]).toEqual({ pawn: 1 });
    expect(old.upgrades[0]).toEqual({});
  });

  it('shop prices rise with what fights pay, chapter by chapter', () => {
    expect([1, 10, 11, 21, 41, 49, 50, 80].map(priceScale)).toEqual([1, 1, 1.5, 2, 3, 3, 3, 3]);
    const meta = newMeta();
    const early = afterFight(newRun(2, meta, 7), 'won', [PAWN], meta);
    const late = { ...early, level: 45 };
    expect(rerollPrice(late)).toBe(3 * rerollPrice(early));
  });

  it('the Haggler discount grows with the prices', () => {
    const plain = newMeta();
    const haggler = { ...newMeta(), upgrades: [{}, {}, { discount: 1 }, {}, {}] as Record<string, number>[] };
    const at45 = { ...newRun(2, plain, 7), level: 45, army: [] };
    const full = stock(at45, plain);
    const cut = stock(at45, haggler);
    expect(cut.map((it) => it.kind + it.piece)).toEqual(full.map((it) => it.kind + it.piece)); // same wares, cheaper
    expect(cut.map((it, i) => full[i].price - it.price)).toEqual(full.map(() => 3));
    const early = { ...at45, level: 3 };
    expect(stock(early, haggler).map((it, i) => stock(early, plain)[i].price - it.price).every((d) => d === 1 || d === 0)).toBe(true);
  });

  it('a fight ends when the moves run out, won by whoever did better from trades', () => {
    const now = new Position('k4/1p3/5/1R3/K4 w - - 0 1'); // a rook 5 against a pawn 1, on 5 by 5
    expect(material(now)).toEqual([5, 1]);
    expect(moveLimit(5)).toBe(20);
    // Started rook against rook and pawn: white took the rook (+5), lost nothing.
    expect(fightOver(now, 39, [5, 6])).toBeNull(); // one move still to play
    expect(fightOver(now, 40, [5, 6])).toMatchObject({ outcome: 'won' });
    // A boss that started with far more and lost a little still loses on trades.
    expect(fightOver(now, 40, [5, 9])).toMatchObject({ outcome: 'won' });
    // White started with more but traded worse.
    expect(fightOver(now, 40, [9, 1])).toMatchObject({ outcome: 'lost' });
    expect(fightOver(now, 40, [5, 1])).toMatchObject({ outcome: 'drawn' });
    expect(trades(now, [6, 3])).toBe(1);
    expect(fightOver(now, 40)).toBeNull(); // without a start, only checkmate or a bare king ends it
    expect([5, 6, 7, 8].map(moveLimit)).toEqual([20, 25, 30, 35]);
  });

  it('a fight ends when a king is left alone, as well as by checkmate', () => {
    expect(fightOver(new Position('k4/5/5/1P3/K4 b - - 0 1'))?.outcome).toBe('won');
    expect(fightOver(new Position('k4/1p3/5/5/K4 w - - 0 1'))?.outcome).toBe('lost');
    expect(fightOver(new Position('k4/1p3/5/1P3/K4 w - - 0 1'))).toBeNull();
    expect(fightOver(new Position('1k3/5/1Q3/2K2/5 w - - 0 1'))?.outcome).toBe('won'); // only the white king's side has pieces left
  });

  it('merging two copies of progress keeps the most of everything and loses nothing', () => {
    const phone = { ...newMeta(), stars: [12, 0, 0, 0, 0], upgrades: [{ pawn: 2 }, {}, {}, {}, {}] as Record<string, number>[], runs: 5, stats: { ...newMeta().stats, fightsWon: 40, bestBy: [20, 0, 0, 0, 0] } };
    const laptop = { ...newMeta(), stars: [3, 4, 0, 0, 0], upgrades: [{ pawn: 1, heart: 1 }, { coins: 1 }, {}, {}, {}] as Record<string, number>[], runs: 2, stats: { ...newMeta().stats, fightsWon: 9, bestBy: [4, 7, 0, 0, 0] } };
    const both = mergeMeta(laptop, phone);
    expect(both.stars).toEqual([12, 4, 0, 0, 0]);
    expect(both.upgrades).toEqual([{ pawn: 2, heart: 1 }, { coins: 1 }, {}, {}, {}]);
    expect(both.runs).toBe(5);
    expect(both.stats.fightsWon).toBe(40);
    expect(both.stats.bestBy).toEqual([20, 7, 0, 0, 0]);
  });

  it('every boss has a personality, a power and an army that fits its board', () => {
    for (const chapter of CHAPTERS) {
      const boss = BOSSES[chapter.kind];
      expect(boss.powers).toBeGreaterThan(0);
      expect(setUp(chapter.size, [PAWN], boss.army, 0, boss.powers)).toMatch(/ w - - 0 1$/);
    }
  });
});

describe('music', () => {
  it('gives the nine fights of a chapter nine different songs, bosses a faster one, and every file is there', () => {
    for (const chapter of CHAPTERS) {
      const index = CHAPTERS.indexOf(chapter);
      const fights = [...Array(chapter.last - chapter.first)].map((_, i) => songFor(chapter.first + i, index, false));
      expect(new Set(fights).size).toBe(fights.length);
      const boss = songFor(chapter.last, index, true);
      expect(fights).not.toContain(boss);
      for (const song of [...fights, boss]) expect(existsSync(`public${song}`), song).toBe(true);
    }
  });
});
