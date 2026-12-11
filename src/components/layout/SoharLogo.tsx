import { BASE_PATH } from '../../lib/paths';
import { cx } from '../ui/primitives';

const SITE = 'https://www.su.edu.om/';

/** Sohar University logo (bilingual), linking to su.edu.om. "dark" is the white version for dark backgrounds. */
export function SoharLogo({ tone = 'light', className }: { tone?: 'light' | 'dark'; className?: string }) {
  const file = tone === 'dark' ? 'sohar-university-logo-white.png' : 'sohar-university-logo.png';
  return (
    <a href={SITE} target="_blank" rel="noopener noreferrer" className={cx('inline-flex shrink-0', className)}>
      <img src={`${BASE_PATH}${file}`} alt="Sohar University · جامعة صحار" width={341} height={291} className="h-full w-auto" />
    </a>
  );
}
