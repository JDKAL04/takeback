/** The player's account and the copy of their games there. Without the two settings, the game works the same but has no login. */
import type { SupabaseClient } from '@supabase/supabase-js';
import { isSavedGame, readMoves, type SavedGame } from './saves.ts';

const env = import.meta.env;
const url = (env.VITE_SUPABASE_URL || env.NEXT_PUBLIC_SUPABASE_URL) as string | undefined;
const key = (env.VITE_SUPABASE_KEY || env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY) as string | undefined;
export const hasAccounts = Boolean(url && key);

let client: Promise<SupabaseClient> | undefined;
/** Loaded only when it is needed, because most visitors just play. */
const connect = () => (client ??= import('@supabase/supabase-js').then(({ createClient }) => createClient(url!, key!)));

/** Also in api/signup.ts, which makes the account with it. */
export const emailFor = (username: string) => `${username}@players.takeback-chess.vercel.app`;
export const normalName = (name: string) => name.trim().toLowerCase();

/** Tells the username when someone logs in or out. */
export async function watchAccount(tell: (username: string | null) => void): Promise<() => void> {
  const { auth } = await connect();
  const { data } = auth.onAuthStateChange((event, session) => {
    const user = session?.user;
    tell(user ? String(user.user_metadata.username ?? user.email?.split('@')[0] ?? '') : null);
    // A login kept in the browser may belong to an account that no longer exists. Ask the server once per visit,
    // and sign out only on a clear answer, so a lost connection never logs anyone out.
    if (event === 'INITIAL_SESSION' && session) {
      setTimeout(() => void auth.getUser().then(({ error }) => {
        if (error && GONE.has(error.code ?? '')) void auth.signOut({ scope: 'local' });
      }), 0);
    }
  });
  return () => data.subscription.unsubscribe();
}

/** What the login server says when the account or its session has been removed. */
const GONE = new Set(['user_not_found', 'session_not_found', 'bad_jwt']);

const OFFLINE = 'The login service did not answer. Your games are still saved in this browser.';
const EXPLAIN: Record<string, string> = {
  invalid_credentials: 'That username and password don\'t match an account.',
  weak_password: 'Use at least 8 characters for the password.',
  over_request_rate_limit: 'Too many tries. Wait a minute and try again.',
};

/** Returns what went wrong, or null. A new account is made by api/signup.ts, then logged in to like any other. */
export async function logIn(name: string, password: string, isNew: boolean): Promise<string | null> {
  const username = normalName(name);
  if (!/^[a-z0-9_]{3,20}$/.test(username)) return 'Usernames are 3 to 20 letters, numbers or _.';
  if (isNew) {
    const made = await post('/api/signup', { username, password });
    if (made.error) return made.error;
  }
  const { error } = await (await connect()).auth.signInWithPassword({ email: emailFor(username), password });
  return error ? EXPLAIN[error.code ?? ''] ?? OFFLINE : null;
}

const post = async (path: string, body: unknown) => fetch(path, {
  method: 'POST', body: JSON.stringify(body), headers: { 'content-type': 'application/json' },
}).then((r) => r.json() as Promise<{ error?: string }>).catch((): { error?: string } => ({ error: OFFLINE }));

export async function logOut() {
  await (await connect()).auth.signOut({ scope: 'local' });
}

/** All games in the account. */
export async function pull(): Promise<SavedGame[]> {
  const { data, error } = await (await connect()).from('games').select('id, side, level, style, mirror, moves, result, updated, takebacks, deleted');
  if (error) throw error;
  return (data as unknown[]).filter(isSavedGame).filter((game) => readMoves(game.moves));
}

export async function push(games: SavedGame[]) {
  if (!games.length) return;
  const rows = games.map(({ id, side, level, style, mirror, moves, result, updated, takebacks, deleted }) =>
    ({ id, side, level, style: style ?? 'plain', mirror: mirror ?? false, moves, result, updated, takebacks: takebacks ?? 0, deleted: deleted ?? false }));
  const { error } = await (await connect()).from('games').upsert(rows, { onConflict: 'user_id,id' });
  if (error) throw error;
}

/** Run-mode progress in the account, or null if there is none yet. */
export async function pullProgress<T>(): Promise<T | null> {
  const { data, error } = await (await connect()).from('progress').select('data').maybeSingle();
  if (error) throw error;
  return (data?.data as T | undefined) ?? null;
}

export async function pushProgress(data: { updated: string; [more: string]: unknown }) {
  const { error } = await (await connect()).from('progress').upsert({ data, updated: data.updated }, { onConflict: 'user_id' });
  if (error) throw error;
}
