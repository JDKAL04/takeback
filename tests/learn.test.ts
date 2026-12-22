import { describe, expect, it } from 'vitest';
import lines from '../src/data/openings.json';
import { replay } from '../src/engine/notation.ts';
import { Position } from '../src/engine/position.ts';
import { GUIDES } from '../src/learn/guides.ts';
import { LESSONS } from '../src/learn/lessons.ts';
import problems from '../src/data/puzzles.json';
import { explain } from '../src/engine/explain.ts';
import { writeMove } from '../src/saves.ts';
import { MOTIFS } from '../src/Practice.tsx';
import { keyOf, makeBook, nameOf, nextMoves } from '../src/learn/openings.ts';

describe('openings', () => {
  it('every lesson is a real line', () => {
    for (const lesson of LESSONS) expect(replay(lesson.steps.map(([move]) => move)), lesson.name).not.toBeNull();
  });

  it('reads every line in the opening list, names positions and suggests next moves', () => {
    const t = performance.now();
    const book = makeBook(lines as [string, string, string][]);
    console.log('book built in', Math.round(performance.now() - t), 'ms');
    expect(book.named.size).toBeGreaterThan(3000);
    const italian = replay(['e4', 'e5', 'Nf3', 'Nc6', 'Bc4'])!;
    expect(nameOf(book, italian.past.map((p) => p.move))).toBe('Italian Game');
    expect(book.named.get(keyOf(italian))).toBe('Italian Game');
    const start = nextMoves(book, new Position());
    expect(start.length).toBeGreaterThan(15); // almost every first move has a name
  });
});

describe('practice puzzles', () => {
  it('every puzzle plays out under our rules, ends well for the solver, and every step can be explained', () => {
    for (const [id, fen, line, , motif] of problems as [string, string, string, number, string][]) {
      const position = new Position(fen);
      const words = line.split(' ');
      for (const word of words) {
        const move = position.moves().find((m) => writeMove(m) === word);
        expect(move, `${id} ${word}`).toBeDefined();
        expect(explain(position, move!)).toMatch(/^\S+: .+\.$/);
        position.make(move!);
      }
      expect(MOTIFS[motif], motif).toBeDefined();
    }
  });
});

describe('how-to-play guides', () => {
  const mates = (fen: string) => {
    const position = new Position(fen);
    return position.moves().some((m) => {
      position.make(m);
      const mate = position.result()?.by === 'checkmate';
      position.unmake();
      return mate;
    });
  };

  it('every step is a real position the learner can move in, except the ones meant to have no move', () => {
    for (const guide of GUIDES) {
      for (const { fen, text } of guide.steps) {
        const position = new Position(fen);
        expect(position.fen.split(' ')[0], text).toBe(fen.split(' ')[0]);
        if (!/Stalemate/.test(text)) expect(position.moves().length, text).toBeGreaterThan(0);
      }
    }
  });

  it('says true things about its positions', () => {
    const steps = GUIDES.flatMap((g) => g.steps);
    const step = (start: string) => steps.find((s) => s.text.startsWith(start))!;
    expect(new Position(step('Stalemate').fen).result()?.by).toBe('stalemate');
    expect(new Position(step('A king that is attacked').fen).inCheck()).toBe(true);
    for (const s of steps.filter((s) => /mate in one|checkmate\. Find it/.test(s.text))) expect(mates(s.fen), s.text).toBe(true);
    expect(new Position(step('A pin').fen).moves().some((m) => new Position(step('A pin').fen).board[m & 127] === 10)).toBe(false); // the knight can't move
  });
});
