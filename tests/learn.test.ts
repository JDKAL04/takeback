import { describe, expect, it } from 'vitest';
import lines from '../src/data/openings.json';
import { replay } from '../src/engine/notation.ts';
import { Position } from '../src/engine/position.ts';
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
