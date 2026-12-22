import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { beforeAll, describe, expect, it } from 'vitest';
import { isSavedGame, merge, readMoves, writeMove, type SavedGame } from '../src/saves.ts';

const game = (id: string, updated: string, more: Partial<SavedGame> = {}): SavedGame =>
  ({ id, side: 0, level: 'casual', moves: 'e2e4 e7e5', result: '*', updated, ...more });

describe('saved games', () => {
  it('reads back what it wrote, and refuses impossible games', () => {
    const text = 'a2a4 b7b5 a4b5 a7a6 b5a6 c8b7 a6b7 h7h6 b7a8n';
    expect(readMoves(text)!.map(writeMove).join(' ')).toBe(text);
    expect(readMoves('e2e5')).toBeNull();
    expect(readMoves('hello')).toBeNull();
    expect(readMoves('')).toEqual([]);
  });

  it('recognises damaged saves', () => {
    expect(isSavedGame(game('a', '2026-01-01'))).toBe(true);
    for (const bad of [null, 1, {}, { ...game('a', '2026-01-01'), level: 'god' }, { ...game('a', 'never') }, { ...game('a', '2026-01-01'), side: 2 },
      { ...game('a', '2026-01-01'), style: 'toString' }, { ...game('a', '2026-01-01'), takebacks: -1 }, { ...game('a', '2026-01-01'), mirror: 'yes' }]) expect(isSavedGame(bad)).toBe(false);
    expect(isSavedGame(game('a', '2026-01-01', { style: 'moody', takebacks: 3, mirror: true }))).toBe(true);
  });

  it('keeps the newest copy of each game, and a deletion counts as a change', () => {
    const merged = merge(
      [game('a', '2026-01-02', { moves: 'd2d4' }), game('b', '2026-01-01'), game('mine', '2026-01-05')],
      [game('a', '2026-01-01'), game('b', '2026-01-03', { deleted: true }), game('theirs', '2026-01-04')]);
    expect(merged.map((g) => g.id)).toEqual(['mine', 'theirs', 'b', 'a']);
    expect(merged.find((g) => g.id === 'a')!.moves).toBe('d2d4');
    expect(merged.find((g) => g.id === 'b')!.deleted).toBe(true);
  });
});

describe('the database', () => {
  const db = new PGlite();
  const ANN = '00000000-0000-4000-8000-00000000000a';
  const BEN = '00000000-0000-4000-8000-00000000000b';
  const ID = '11111111-1111-4111-8111-111111111111';

  /** Run something the way the browser of this player would. */
  const as = (user: string | null, sql: string, values: unknown[] = []) => db.transaction(async (tx) => {
    await tx.query(`select set_config('test.user', $1, true)`, [user ?? '']);
    await tx.exec(`set local role ${user ? 'authenticated' : 'anon'}`);
    return tx.query<Record<string, unknown>>(sql, values);
  });
  const save = (user: string, moves: string, updated: string, id = ID, owner?: string) => as(user,
    `insert into games (${owner ? 'user_id, ' : ''}id, side, level, moves, result, updated) values (${owner ? `'${owner}', ` : ''}$1, 0, 'casual', $2, '*', $3)
     on conflict (user_id, id) do update set moves = excluded.moves, updated = excluded.updated`, [id, moves, updated]);

  beforeAll(async () => {
    // What Supabase brings along.
    await db.exec(`create role anon; create role authenticated; create schema auth; create table auth.users (id uuid primary key);
      create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.user', true), '')::uuid $$;
      grant usage on schema auth to anon, authenticated; insert into auth.users values ('${ANN}'), ('${BEN}');`);
    await db.exec(readFileSync('supabase/schema.sql', 'utf8'));
    await save(ANN, 'e2e4', '2026-01-02');
  });

  it('shows players only their own games', async () => {
    expect((await as(ANN, 'select moves from games')).rows).toEqual([{ moves: 'e2e4' }]);
    expect((await as(BEN, 'select moves from games')).rows).toEqual([]);
    await expect(as(null, 'select * from games')).rejects.toThrow(/permission denied/);
  });

  it('does not let one player change or fake another player\'s games', async () => {
    expect((await as(BEN, `update games set moves = 'd2d4' returning id`)).rows).toEqual([]);
    expect((await as(BEN, 'delete from games returning id')).rows).toEqual([]);
    await expect(save(BEN, 'd2d4', '2026-01-03', ID, ANN)).rejects.toThrow(/row-level security/);
    expect((await as(ANN, 'select moves from games')).rows).toEqual([{ moves: 'e2e4' }]);
  });

  it('lets two players have a game with the same id', async () => {
    await save(BEN, 'c2c4', '2026-01-01');
    expect((await as(ANN, 'select moves from games')).rows).toEqual([{ moves: 'e2e4' }]);
  });

  it('never replaces a newer copy with an older one', async () => {
    await save(ANN, 'a2a3', '2026-01-01');
    expect((await as(ANN, 'select moves from games')).rows).toEqual([{ moves: 'e2e4' }]);
    await save(ANN, 'e2e4 e7e5', '2026-01-05');
    expect((await as(ANN, 'select moves from games')).rows).toEqual([{ moves: 'e2e4 e7e5' }]);
  });

  it('keeps the personality and the take-backs, with defaults for older copies', async () => {
    const id = '33333333-3333-4333-8333-333333333333';
    await as(ANN, `insert into games (id, side, level, style, moves, result, updated, takebacks) values ($1, 0, 'club', 'moody', '', '*', now(), 4)`, [id]);
    expect((await as(ANN, 'select style, takebacks, mirror from games where id = $1', [id])).rows).toEqual([{ style: 'moody', takebacks: 4, mirror: false }]);
    expect((await as(ANN, 'select style, takebacks, mirror from games where id = $1', [ID])).rows).toEqual([{ style: 'plain', takebacks: 0, mirror: false }]);
    await expect(as(ANN, `update games set takebacks = -1, updated = now() + interval '1 minute' where id = $1`, [id])).rejects.toThrow(/check constraint/);
  });

  it('refuses anything that is not a list of moves', async () => {
    await expect(save(ANN, '<script>', '2026-01-06')).rejects.toThrow(/check constraint/);
    await save(ANN, '', '2026-01-07'); // a deleted game
  });

  it('keeps run progress private to each player, and never older over newer', async () => {
    const put = (user: string, stars: number, updated: string) => as(user,
      `insert into progress (data, updated) values ($1, $2) on conflict (user_id) do update set data = excluded.data, updated = excluded.updated`,
      [JSON.stringify({ stars }), updated]);
    await put(ANN, 5, '2026-01-02');
    await put(ANN, 1, '2026-01-01');
    await put(BEN, 9, '2026-01-02');
    expect((await as(ANN, 'select data from progress')).rows).toEqual([{ data: { stars: 5 } }]);
    expect((await as(BEN, `update progress set data = '{"stars":99}', updated = now() where user_id = '${ANN}' returning user_id`)).rows).toEqual([]);
    await expect(as(ANN, `insert into progress (data, updated) values ('[]', now()) on conflict (user_id) do update set data = excluded.data, updated = excluded.updated`)).rejects.toThrow(/check constraint/);
    await expect(as(null, 'select * from progress')).rejects.toThrow(/permission denied/);
  });

  it('shows each player only their own username, and lets nobody but the server change it or the email', async () => {
    await db.exec(`insert into profiles (user_id, username, pending_code) values ('${ANN}', 'ann', 'secret'), ('${BEN}', 'ben', null)`);
    expect((await as(ANN, 'select username, recovery_email from profiles')).rows).toEqual([{ username: 'ann', recovery_email: null }]);
    await expect(as(ANN, 'select pending_code from profiles')).rejects.toThrow(/permission denied/);
    await expect(as(ANN, `update profiles set recovery_email = 'ann@example.com'`)).rejects.toThrow(/permission denied/);
    await expect(as(ANN, `update profiles set username = 'admin'`)).rejects.toThrow(/permission denied/);
    await expect(as(ANN, `insert into profiles (user_id, username) values ('${ANN}', 'two')`)).rejects.toThrow(/permission denied/);
    await expect(as(ANN, 'select * from attempts')).rejects.toThrow(/permission denied/);
    await expect(as(null, 'select username from profiles')).rejects.toThrow(/permission denied/);
  });

  it('limits how many games one player can keep', async () => {
    await as(BEN, `insert into games (id, side, level, moves, result, updated) select gen_random_uuid(), 0, 'casual', '', '*', now() from generate_series(1, 499)`);
    await expect(save(BEN, 'e2e4', '2026-01-01', '22222222-2222-4222-8222-222222222222')).rejects.toThrow(/too many/);
    await save(BEN, 'c2c4 c7c5', '2026-01-09'); // games they already have still save
  });
});
