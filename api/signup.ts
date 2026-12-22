/**
 * Makes an account from a username and a password. Supabase accounts need an email, so each gets a placeholder that
 * nobody reads, already marked confirmed: no email is sent. The username is kept in the profiles table.
 */
import { createClient } from '@supabase/supabase-js';

export const USERNAME = /^[a-z0-9_]{3,20}$/;
/** Also in src/cloud.ts, which logs in with it. */
export const emailFor = (username: string) => `${username}@players.takeback-chess.vercel.app`;
const PER_HOUR = 5;

const answer = (status: number, error?: string) => Response.json(error ? { error } : { ok: true }, { status });

export async function POST(request: Request) {
  const body = await request.json().catch(() => null) as { username?: unknown; password?: unknown } | null;
  const username = typeof body?.username === 'string' ? body.username.trim().toLowerCase() : '';
  const password = typeof body?.password === 'string' ? body.password : '';
  if (!USERNAME.test(username)) return answer(400, 'Use 3 to 20 letters, numbers or _ for the username.');
  if (password.length < 8 || password.length > 72) return answer(400, 'Use 8 to 72 characters for the password.');

  const admin = createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } });
  const ip = request.headers.get('x-forwarded-for')?.split(',')[0].trim() || 'unknown';
  const since = new Date(Date.now() - 3_600_000).toISOString();
  const { count } = await admin.from('attempts').select('*', { count: 'exact', head: true }).eq('kind', 'signup').eq('ip', ip).gte('at', since);
  if ((count ?? 0) >= PER_HOUR) return answer(429, 'Too many new accounts from here. Try again in an hour.');
  await admin.from('attempts').insert({ kind: 'signup', ip });

  const { data: taken } = await admin.from('profiles').select('user_id').eq('username', username).maybeSingle();
  if (taken) return answer(409, 'That username is taken.');
  const { data, error } = await admin.auth.admin.createUser({ email: emailFor(username), password, email_confirm: true, user_metadata: { username } });
  if (error || !data.user) return answer(error?.code === 'email_exists' ? 409 : 500, error?.code === 'email_exists' ? 'That username is taken.' : 'Could not make the account. Try again.');
  const { error: profileError } = await admin.from('profiles').insert({ user_id: data.user.id, username });
  if (profileError) {
    await admin.auth.admin.deleteUser(data.user.id); // two people picked the same name at once
    return answer(409, 'That username is taken.');
  }
  return answer(200);
}
