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

/** Tells the username when someone logs in or out, and when they arrive from a new-password link. */
export async function watchAccount(tell: (username: string | null) => void): Promise<() => void> {
  const { auth } = await connect();
  const { data } = auth.onAuthStateChange((_, session) => {
    const user = session?.user;
    tell(user ? String(user.user_metadata.username ?? user.email?.split('@')[0] ?? '') : null);
  });
  return () => data.subscription.unsubscribe();
}

const OFFLINE = 'The login service did not answer. Your games are still saved in this browser.';
const EXPLAIN: Record<string, string> = {
  invalid_credentials: 'That username and password don\'t match an account.',
  weak_password: 'Use at least 8 characters for the password.',
  over_request_rate_limit: 'Too many tries. Wait a minute and try again.',
  same_password: 'That is already your password.',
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

/** The linked email, and one waiting to be confirmed. */
export async function recoveryEmail(): Promise<{ linked: string | null; waiting: string | null }> {
  const { data } = await (await connect()).from('profiles').select('recovery_email, pending_email').maybeSingle();
  return { linked: (data?.recovery_email as string | null) ?? null, waiting: (data?.pending_email as string | null) ?? null };
}

const post = async (path: string, body: unknown, token?: string) => fetch(path, {
  method: 'POST', body: JSON.stringify(body),
  headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
}).then((r) => r.json() as Promise<{ error?: string; message?: string }>).catch((): { error?: string; message?: string } => ({ error: OFFLINE }));

/** Send a confirmation link to an email, or unlink with null. Returns the message to show and whether it went wrong. */
export async function linkEmail(email: string | null): Promise<{ text: string; failed: boolean }> {
  const { data } = await (await connect()).auth.getSession();
  if (!data.session) return { text: 'Log in first.', failed: true };
  const answer = await post('/api/link-email', { email }, data.session.access_token);
  return { text: answer.error ?? answer.message ?? '', failed: Boolean(answer.error) };
}

/** Finish linking from the confirmation link. Returns the message to show. */
export async function confirmEmail(code: string): Promise<string> {
  const answer = await post('/api/confirm-email', { code });
  return answer.error ?? answer.message ?? '';
}

/** Ask for a new-password link. Returns what to tell the player. */
export async function askForNewPassword(name: string): Promise<string> {
  const answer = await post('/api/recover', { username: normalName(name) });
  return answer.error ?? answer.message ?? '';
}

/** Use the code from a new-password link to log in, then set the new password. Returns what went wrong, or null. */
export async function setNewPassword(code: string, password: string): Promise<string | null> {
  const { auth } = await connect();
  const { error } = await auth.verifyOtp({ token_hash: code, type: 'recovery' });
  if (error) return 'That link has expired or was used already. Ask for a new one.';
  const { error: changed } = await auth.updateUser({ password });
  return changed ? EXPLAIN[changed.code ?? ''] ?? OFFLINE : null;
}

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

export async function pushProgress(data: { updated: string }) {
  const { error } = await (await connect()).from('progress').upsert({ data, updated: data.updated }, { onConflict: 'user_id' });
  if (error) throw error;
}
