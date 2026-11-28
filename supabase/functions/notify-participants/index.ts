// Emails participants who opted in when a weekly challenge opens.
//
// Invoke as an administrator (Authorization: Bearer <user JWT>) or from a
// scheduler with the header `x-cron-secret: <NOTIFY_CRON_SECRET>`.
// Body (optional): { quiz_id?: string, force?: boolean }
//
// Required secrets (supabase secrets set ...):
//   RESEND_API_KEY, NOTIFY_FROM_EMAIL, SITE_URL, NOTIFY_CRON_SECRET
import { createClient } from 'npm:@supabase/supabase-js@2.49.4';
import { corsHeaders, json, requireEnv } from '../_shared/http.ts';

interface Recipient { user_id: string; full_name: string; email: string }

const escapeHtml = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

function emailHtml(siteUrl: string, quiz: { week_number: number; title: string; topic: string; closes_at: string }) {
  const closes = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Muscat', dateStyle: 'full', timeStyle: 'short' }).format(new Date(quiz.closes_at));
  return `<!doctype html><html><body style="margin:0;background:#f5f9fc;font-family:Arial,Helvetica,sans-serif;color:#0b2540">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:24px">
  <table role="presentation" width="560" cellpadding="0" cellspacing="0" style="max-width:560px;background:#fff;border-radius:16px;overflow:hidden">
  <tr><td style="background:linear-gradient(135deg,#0e3a63,#1f66c4);padding:28px;color:#fff">
    <p style="margin:0;font-size:13px;color:#c8f2ea">Weekly Education Knowledge Challenge</p>
    <h1 style="margin:8px 0 0;font-size:22px">Week ${quiz.week_number} is open!</h1></td></tr>
  <tr><td style="padding:28px">
    <p style="margin:0 0 8px;font-size:16px"><strong>${escapeHtml(quiz.topic)}</strong></p>
    <p style="margin:0 0 20px;color:#475569">Five new questions are waiting for you. The quiz closes on ${escapeHtml(closes)} (Muscat time).</p>
    <a href="${siteUrl}/quiz" style="display:inline-block;background:#14a998;color:#fff;text-decoration:none;font-weight:bold;padding:12px 22px;border-radius:10px">Start the challenge</a>
    <p style="margin:28px 0 0;font-size:12px;color:#64748b">You receive this because you opted in to weekly reminders.
    <a href="${siteUrl}/account" style="color:#1f66c4">Manage email preferences</a>.</p>
    <p style="margin:8px 0 0;font-size:11px;color:#94a3b8">An independent educational initiative, not affiliated with UNESCO.</p>
  </td></tr></table></td></tr></table></body></html>`;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders(req) });
  if (req.method !== 'POST') return json(req, { error: 'Method not allowed' }, 405);

  try {
    const url = requireEnv('SUPABASE_URL');
    const anonKey = requireEnv('SUPABASE_ANON_KEY');
    const serviceKey = requireEnv('SUPABASE_SERVICE_ROLE_KEY');
    const resendKey = requireEnv('RESEND_API_KEY');
    const from = requireEnv('NOTIFY_FROM_EMAIL');
    const siteUrl = requireEnv('SITE_URL').replace(/\/+$/, '');
    const cronSecret = Deno.env.get('NOTIFY_CRON_SECRET');

    // Authorise: scheduler secret, or a signed-in administrator.
    let actorId: string | null = null;
    const providedSecret = req.headers.get('x-cron-secret');
    if (!(cronSecret && providedSecret && providedSecret === cronSecret)) {
      const authHeader = req.headers.get('Authorization') ?? '';
      const asCaller = createClient(url, anonKey, { global: { headers: { Authorization: authHeader } } });
      const { data: u } = await asCaller.auth.getUser();
      const { data: isAdmin } = await asCaller.rpc('is_admin');
      if (!u.user || isAdmin !== true) return json(req, { error: 'Administrator privileges required' }, 403);
      actorId = u.user.id;
    }

    const body = (await req.json().catch(() => ({}))) as { quiz_id?: string; force?: boolean };
    const admin = createClient(url, serviceKey, { auth: { persistSession: false } });

    let query = admin.from('weekly_quizzes').select('id, week_number, title, topic, opens_at, closes_at, status')
      .in('status', ['scheduled', 'published']).lte('opens_at', new Date().toISOString()).gt('closes_at', new Date().toISOString());
    if (body.quiz_id) query = query.eq('id', body.quiz_id);
    const { data: quizzes, error: qErr } = await query.order('opens_at', { ascending: false }).limit(1);
    if (qErr) throw qErr;
    const quiz = quizzes?.[0];
    if (!quiz) return json(req, { sent: 0, message: 'No open quiz.' });

    if (!body.force) {
      const { count } = await admin.from('audit_logs').select('*', { count: 'exact', head: true })
        .eq('action', 'notify.sent').eq('entity_id', quiz.id);
      if ((count ?? 0) > 0) return json(req, { sent: 0, message: 'Already notified for this quiz.' });
    }

    const { data: recipients, error: rErr } = await admin.rpc('notification_recipients');
    if (rErr) throw rErr;
    const list = (recipients ?? []) as Recipient[];
    const html = emailHtml(siteUrl, quiz);
    let sent = 0;

    // Resend batch API: up to 100 emails per request, one recipient each (no shared To lists).
    for (let i = 0; i < list.length; i += 100) {
      const batch = list.slice(i, i + 100).map((r) => ({
        from,
        to: [r.email],
        subject: `Week ${quiz.week_number} challenge is open: ${quiz.topic}`,
        html,
        headers: { 'List-Unsubscribe': `<${siteUrl}/account>` },
      }));
      const res = await fetch('https://api.resend.com/emails/batch', {
        method: 'POST',
        headers: { Authorization: `Bearer ${resendKey}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(batch),
      });
      if (!res.ok) throw new Error(`Resend responded ${res.status}: ${await res.text()}`);
      sent += batch.length;
    }

    await admin.from('audit_logs').insert({
      actor_id: actorId, action: 'notify.sent', entity_type: 'weekly_quiz', entity_id: quiz.id, details: { recipients: sent },
    });
    return json(req, { sent, quiz_id: quiz.id });
  } catch (err) {
    console.error('notify-participants failed', err);
    return json(req, { error: 'Sending notifications failed.' }, 500);
  }
});
