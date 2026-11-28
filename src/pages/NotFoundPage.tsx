import { Container } from '../components/layout/Layout';
import { ButtonLink, EmptyState } from '../components/ui/primitives';

export function NotFoundPage() {
  return (
    <Container className="max-w-xl">
      <EmptyState icon="globe" title="Page not found">
        The page you're looking for doesn't exist.
        <div className="mt-4"><ButtonLink to="/">Back to home</ButtonLink></div>
      </EmptyState>
    </Container>
  );
}
