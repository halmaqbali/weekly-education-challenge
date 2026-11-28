import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';
import { isConfigured } from '../lib/env';

interface AuthState {
  session: Session | null;
  user: User | null;
  /** UI hint only. The database enforces administrator access on every call. */
  isAdmin: boolean;
  loading: boolean;
}

const AuthContext = createContext<AuthState>({ session: null, user: null, isAdmin: false, loading: true });

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [loading, setLoading] = useState(isConfigured);

  useEffect(() => {
    if (!isConfigured) return;
    let active = true;
    supabase.auth.getSession().then(({ data }) => {
      if (!active) return;
      setSession(data.session);
      if (!data.session) setLoading(false);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_event, next) => {
      setSession(next);
      if (!next) { setIsAdmin(false); setLoading(false); }
    });
    return () => { active = false; sub.subscription.unsubscribe(); };
  }, []);

  const userId = session?.user.id;
  useEffect(() => {
    if (!userId) return;
    let active = true;
    // Defer so we don't call Supabase from inside its auth callback.
    const t = setTimeout(async () => {
      const { data } = await supabase.rpc('is_admin');
      if (active) { setIsAdmin(data === true); setLoading(false); }
    }, 0);
    return () => { active = false; clearTimeout(t); };
  }, [userId]);

  const value = useMemo<AuthState>(
    () => ({ session, user: session?.user ?? null, isAdmin, loading }),
    [session, isAdmin, loading],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
  return useContext(AuthContext);
}
