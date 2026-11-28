import { createClient } from '@supabase/supabase-js';
import { env } from './env';

/**
 * Browser Supabase client. Uses only the publishable key; every privileged
 * operation is enforced by Row Level Security and SECURITY DEFINER functions.
 */
export const supabase = createClient(env.supabaseUrl || 'http://localhost:54321', env.supabaseKey || 'missing-key', {
  auth: {
    flowType: 'pkce',
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
  },
});
