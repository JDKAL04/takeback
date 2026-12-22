/**
 * Link an email for new-password links, or unlink it. Linking only sends a confirmation link to the address: it
 * becomes the recovery address in api/confirm-email.ts, once someone who can read that inbox opens it.
 */
import { createClient } from '@supabase/supabase-js';
import { createHash, randomBytes } from 'node:crypto';

const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const PER_HOUR = 5;
const answer = (status: number, body: Record<string, unknown>) => Response.json(body, { status });

export async function POST(request: Request) {
  const admin = createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } });
  const token = request.headers.get('authorization')?.replace(/^Bearer /, '') ?? '';
  const { data: who } = await admin.auth.getUser(token);
  if (!who.user) return answer(401, { error: 'Log in first.' });
  const body = await request.json().catch(() => null) as { email?: unknown } | null;
  const email = typeof body?.email === 'string' ? body.email.trim() : '';

  if (!email) {
    await admin.from('profiles').update({ recovery_email: null, pending_email: null, pending_code: null, pending_at: null }).eq('user_id', who.user.id);
    return answer(200, { ok: true, message: 'Unlinked.' });
  }
  if (email.length > 254 || !EMAIL.test(email)) return answer(400, { error: 'Check the email address.' });
  if (!process.env.BREVO_API_KEY || !process.env.MAIL_FROM) return answer(503, { error: 'Linking an email is not set up yet.' });

  const ip = request.headers.get('x-forwarded-for')?.split(',')[0].trim() || 'unknown';
  const since = new Date(Date.now() - 3_600_000).toISOString();
  const { count } = await admin.from('attempts').select('*', { count: 'exact', head: true }).eq('kind', 'link').eq('ip', ip).gte('at', since);
  if ((count ?? 0) >= PER_HOUR) return answer(429, { error: 'Too many emails from here. Try again in an hour.' });
  await admin.from('attempts').insert({ kind: 'link', ip });

  const code = randomBytes(24).toString('base64url');
  const hash = createHash('sha256').update(code).digest('hex'); // only the hash is kept, so the database alone can't confirm
  await admin.from('profiles').update({ pending_email: email, pending_code: hash, pending_at: new Date().toISOString() }).eq('user_id', who.user.id);
  const link = `${new URL(request.url).origin}/?confirm=${code}`;
  const sent = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: { 'api-key': process.env.BREVO_API_KEY, 'content-type': 'application/json' },
    body: JSON.stringify({
      sender: { name: 'Takeback', email: process.env.MAIL_FROM },
      to: [{ email }],
      subject: 'Confirm your email for Takeback',
      textContent: `To use this address for new-password links on your Takeback account, open this link within a day:\n${link}\n\nIf you didn't ask for this, ignore this email and nothing changes.`,
    }),
  });
  if (!sent.ok) return answer(502, { error: 'The email could not be sent. Try again later.' });
  return answer(200, { ok: true, message: `A link is on its way to ${email}. Open it to finish linking.` });
}
