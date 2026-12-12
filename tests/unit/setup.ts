import '@testing-library/jest-dom/vitest';
import { afterEach, beforeEach } from 'vitest';
import { setLang } from '../../src/i18n';
import { cleanup } from '@testing-library/react';

// Arabic is the site default; most component tests check the English text.
beforeEach(() => setLang('en'));
afterEach(() => cleanup());
window.scrollTo = () => {};
