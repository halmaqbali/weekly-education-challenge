import { supabase } from '../lib/supabase';
import { toAppError } from '../lib/errors';

/** Calls a database function and returns its JSON result, throwing AppError on failure. */
export async function rpc<T>(fn: string, args: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await supabase.rpc(fn, args);
  if (error) throw toAppError(error);
  return data as T;
}
