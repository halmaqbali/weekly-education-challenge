import { rpc } from './rpc';
import { supabase } from '../lib/supabase';
import { toAppError } from '../lib/errors';
import type { Dashboard } from '../types/domain';
import { PRIVACY_POLICY_VERSION } from './auth';

export const getDashboard = () => rpc<Dashboard>('get_my_dashboard');

export const updateProfile = (changes: { fullName?: string; notificationsOptIn?: boolean; acceptPrivacy?: boolean }) =>
  rpc<unknown>('update_my_profile', {
    p_full_name: changes.fullName ?? null,
    p_notifications_opt_in: changes.notificationsOptIn ?? null,
    p_accept_privacy: changes.acceptPrivacy ?? false,
    p_privacy_version: PRIVACY_POLICY_VERSION,
  });

export const exportMyData = () => rpc<Record<string, unknown>>('export_my_data');

/** Permanently deletes the caller's account through the delete-account Edge Function. */
export async function deleteMyAccount(confirmation: string): Promise<void> {
  const { error } = await supabase.functions.invoke('delete-account', { body: { confirmation } });
  if (error) throw toAppError(error);
  await supabase.auth.signOut();
}
