import { Container } from '../components/layout/Layout';
import { ButtonLink, EmptyState } from '../components/ui/primitives';
import { useI18n } from '../i18n';

export function NotFoundPage() {
  const { t } = useI18n();
  return (
    <Container className="max-w-xl">
      <EmptyState icon="globe" title={t('Page not found')}>
        {t("The page you're looking for doesn't exist.")}
        <div className="mt-4"><ButtonLink to="/">{t('Back to home')}</ButtonLink></div>
      </EmptyState>
    </Container>
  );
}
