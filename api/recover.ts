/**
 * Sends a link for a new password to the email a player linked to their username. It always says the same thing,
 * so nobody can use it to find out which usernames exist or have an email.
 *
 * Sending needs an email service: set BREVO_API_KEY and MAIL_FROM (a sender address verified in Brevo) on Vercel.
 */
import { createClient } from '@supabase/supabase-js';

const USERNAME = /^[a-z0-9_]{3,20}$/;
const emailFor = (username: string) => `${username}@players.takeback-chess.vercel.app`;
const PER_HOUR = 5;
const DONE = 'If that account has a linked email, a link for a new password is on its way. It works for one hour.';

export async function POST(request: Request) {
  if (!process.env.BREVO_API_KEY || !process.env.MAIL_FROM) {
    return Response.json({ error: 'Password emails are not set up yet.' }, { status: 503 });
  }
  const body = await request.json().catch(() => null) as { username?: unknown } | null;
  const username = typeof body?.username === 'string' ? body.username.trim().toLowerCase() : '';
  if (!USERNAME.test(username)) return Response.json({ ok: true, message: DONE });

  const admin = createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } });
  const ip = request.headers.get('x-forwarded-for')?.split(',')[0].trim() || 'unknown';
  const since = new Date(Date.now() - 3_600_000).toISOString();
  const { count } = await admin.from('attempts').select('*', { count: 'exact', head: true }).eq('kind', 'recover').eq('ip', ip).gte('at', since);
  if ((count ?? 0) >= PER_HOUR) return Response.json({ error: 'Too many requests from here. Try again in an hour.' }, { status: 429 });
  await admin.from('attempts').insert({ kind: 'recover', ip });

  const { data: profile } = await admin.from('profiles').select('recovery_email').eq('username', username).maybeSingle();
  if (!profile?.recovery_email) return Response.json({ ok: true, message: DONE });
  const { data, error } = await admin.auth.admin.generateLink({ type: 'recovery', email: emailFor(username) });
  if (error || !data.properties) return Response.json({ ok: true, message: DONE });
  // Our own link, read by the game itself, so no redirect address has to be set up in Supabase.
  const link = `${new URL(request.url).origin}/?recover=${encodeURIComponent(data.properties.hashed_token)}`;
  await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: { 'api-key': process.env.BREVO_API_KEY, 'content-type': 'application/json' },
    body: JSON.stringify({
      sender: { name: 'Takeback', email: process.env.MAIL_FROM },
      to: [{ email: profile.recovery_email }],
      subject: 'A new password for Takeback',
      textContent: `Someone asked for a new password for the Takeback account "${username}".\n\nTo choose one, open this link within an hour:\n${link}\n\nIf it wasn't you, ignore this email and nothing changes.`,
    }),
  });
  return Response.json({ ok: true, message: DONE });
}
