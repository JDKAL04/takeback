/** The link from api/link-email.ts: makes the waiting address the recovery address. */
import { createClient } from '@supabase/supabase-js';
import { createHash } from 'node:crypto';

export async function POST(request: Request) {
  const body = await request.json().catch(() => null) as { code?: unknown } | null;
  const code = typeof body?.code === 'string' ? body.code : '';
  if (!code) return Response.json({ error: 'That link is not complete.' }, { status: 400 });
  const admin = createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } });
  const hash = createHash('sha256').update(code).digest('hex');
  const since = new Date(Date.now() - 86_400_000).toISOString();
  const { data } = await admin.from('profiles').select('user_id, pending_email').eq('pending_code', hash).gte('pending_at', since).maybeSingle();
  if (!data?.pending_email) return Response.json({ error: 'That link has expired or was used already. Link the email again.' }, { status: 410 });
  await admin.from('profiles').update({ recovery_email: data.pending_email, pending_email: null, pending_code: null, pending_at: null }).eq('user_id', data.user_id);
  return Response.json({ ok: true, message: `Linked. New-password links will go to ${data.pending_email}.` });
}
