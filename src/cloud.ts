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

export async function watchAccount(tell: (email: string | null) => void): Promise<() => void> {
  const { auth } = await connect();
  const { data } = auth.onAuthStateChange((_, session) => tell(session?.user.email ?? null));
  return () => data.subscription.unsubscribe();
}

const EXPLAIN: Record<string, string> = {
  invalid_credentials: 'That email and password don\'t match an account.',
  user_already_exists: 'There is already an account with that email. Log in instead.',
  weak_password: 'Use at least 8 characters for the password.',
  validation_failed: 'Check the email address.',
  email_address_invalid: 'Check the email address.',
  over_request_rate_limit: 'Too many tries. Wait a minute and try again.',
};

/** Returns what went wrong, or null. */
export async function logIn(email: string, password: string, isNew: boolean): Promise<string | null> {
  const { auth } = await connect();
  const { data, error } = isNew ? await auth.signUp({ email, password }) : await auth.signInWithPassword({ email, password });
  if (error) return EXPLAIN[error.code ?? ''] ?? 'The login service did not answer. Your games are still saved in this browser.';
  if (!data.session) return 'Open the link in the email we sent you, then log in.';
  return null;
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
