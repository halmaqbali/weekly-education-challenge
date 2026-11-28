import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import { Container } from './Layout';
import { EmptyState, LoadingBlock } from '../ui/primitives';
import { translate } from '../../i18n';

export function RequireAuth({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) return <LoadingBlock />;
  if (!user) {
    const next = encodeURIComponent(location.pathname + location.search);
    return <Navigate to={`/sign-in?next=${next}`} replace />;
  }
  return <>{children}</>;
}

/**
 * Hides admin screens from non-administrators. This is a convenience only:
 * every admin database function re-checks the role on the server.
 */
export function RequireAdmin({ children }: { children: ReactNode }) {
  const { user, isAdmin, loading } = useAuth();
  const location = useLocation();
  if (loading) return <LoadingBlock />;
  if (!user) return <Navigate to={`/sign-in?next=${encodeURIComponent(location.pathname)}`} replace />;
  if (!isAdmin) {
    return (
      <Container>
        <EmptyState icon="shield" title={translate('Administrator access required')}>
          {translate('Your account does not have permission to view this page.')}
        </EmptyState>
      </Container>
    );
  }
  return <>{children}</>;
}
