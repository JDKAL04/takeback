import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { BLACK, KNIGHT, PAWN, Position, QUEEN, WHITE } from '../src/engine/position.ts';
import {
  BOSSES, CHAPTERS, DIFFICULTIES, FINAL, afterFight, mergeMeta, buy, buyUpgrade, chapterOf, fightFor, fightOver, isBoss, newMeta, newRun,
  positionFor, room, setUp, skillFor, starsFor, strengthAt, survivors,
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
    let meta = { ...newMeta(), stars: 100 };
    meta = buyUpgrade(meta, 'pawn')!;
    meta = buyUpgrade(meta, 'heart')!;
    meta = buyUpgrade(meta, 'piece')!;
    expect(meta.stars).toBe(100 - 3 - 8 - 8);
    const run = newRun(2, meta, 1);
    expect(run.army.filter((k) => k === PAWN)).toHaveLength(3);
    expect(run.hearts).toBe(DIFFICULTIES[2].hearts + 1);
    expect(buyUpgrade({ ...newMeta(), stars: 0 }, 'pawn')).toBeNull();
    expect(starsFor({ ...run, level: 11, bosses: 1 })).toBe(3 + 2);
  });

  it('a fight ends when a king is left alone, as well as by checkmate', () => {
    expect(fightOver(new Position('k4/5/5/1P3/K4 b - - 0 1'))?.outcome).toBe('won');
    expect(fightOver(new Position('k4/1p3/5/5/K4 w - - 0 1'))?.outcome).toBe('lost');
    expect(fightOver(new Position('k4/1p3/5/1P3/K4 w - - 0 1'))).toBeNull();
    expect(fightOver(new Position('1k3/5/1Q3/2K2/5 w - - 0 1'))?.outcome).toBe('won'); // only the white king's side has pieces left
  });

  it('merging two copies of progress keeps the most of everything and loses nothing', () => {
    const phone = { ...newMeta(), stars: 12, upgrades: { pawn: 2 }, runs: 5, stats: { ...newMeta().stats, fightsWon: 40, bestBy: [20, 0, 0, 0, 0] } };
    const laptop = { ...newMeta(), stars: 3, upgrades: { pawn: 1, heart: 1 }, runs: 2, stats: { ...newMeta().stats, fightsWon: 9, bestBy: [4, 7, 0, 0, 0] } };
    const both = mergeMeta(laptop, phone);
    expect(both.stars).toBe(12);
    expect(both.upgrades).toEqual({ pawn: 2, heart: 1 });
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
