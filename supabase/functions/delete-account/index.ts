// Permanently deletes a participant account and all associated data.
//
// * A participant can delete their own account: body { confirmation: "DELETE" }.
// * An administrator can delete another participant:
//   body { confirmation: "DELETE", user_id: "<uuid>" }.
//
// Deleting the auth user cascades to profiles, attempts, answers and badges
// (ON DELETE CASCADE). Audit logs keep the action with the actor set to NULL.
// The service-role key is provided by the Edge runtime and never leaves it.
import { createClient } from 'npm:@supabase/supabase-js@2.49.4';
import { corsHeaders, json, requireEnv } from '../_shared/http.ts';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders(req) });
  if (req.method !== 'POST') return json(req, { error: 'Method not allowed' }, 405);

  try {
    const url = requireEnv('SUPABASE_URL');
    const anonKey = requireEnv('SUPABASE_ANON_KEY');
    const serviceKey = requireEnv('SUPABASE_SERVICE_ROLE_KEY');
    const authHeader = req.headers.get('Authorization') ?? '';
    if (!authHeader.startsWith('Bearer ')) return json(req, { error: 'Sign in required' }, 401);

    // Client acting as the caller (RLS applies).
    const asCaller = createClient(url, anonKey, { global: { headers: { Authorization: authHeader } } });
    const { data: userData, error: userError } = await asCaller.auth.getUser();
    if (userError || !userData.user) return json(req, { error: 'Sign in required' }, 401);
    const caller = userData.user;

    const body = (await req.json().catch(() => ({}))) as { confirmation?: string; user_id?: string };
    if (body.confirmation !== 'DELETE') return json(req, { error: 'Please type DELETE to confirm.' }, 400);

    let target = caller.id;
    if (body.user_id && body.user_id !== caller.id) {
      if (!UUID.test(body.user_id)) return json(req, { error: 'Invalid user id' }, 400);
      const { data: isAdmin } = await asCaller.rpc('is_admin');
      if (isAdmin !== true) return json(req, { error: 'Administrator privileges required' }, 403);
      target = body.user_id;
    }

    const admin = createClient(url, serviceKey, { auth: { persistSession: false } });

    // Administrators cannot be deleted through this endpoint (remove the role first).
    const { data: roles } = await admin.from('user_roles').select('role').eq('user_id', target);
    if (roles && roles.length > 0 && target !== caller.id) {
      return json(req, { error: 'Remove administrator rights before deleting this account.' }, 409);
    }
    if (roles && roles.length > 0 && target === caller.id) {
      const { count } = await admin.from('user_roles').select('*', { count: 'exact', head: true }).eq('role', 'admin');
      if ((count ?? 0) <= 1) return json(req, { error: 'The last administrator cannot delete their account.' }, 409);
    }

    await admin.from('audit_logs').insert({
      actor_id: caller.id,
      action: target === caller.id ? 'account.self_delete' : 'account.admin_delete',
      entity_type: 'user',
      entity_id: target,
      details: {},
    });

    const { error: deleteError } = await admin.auth.admin.deleteUser(target);
    if (deleteError) throw deleteError;

    return json(req, { deleted: true });
  } catch (err) {
    console.error('delete-account failed', err);
    return json(req, { error: 'Account deletion failed. Please try again later.' }, 500);
  }
});
