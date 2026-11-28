import { lazy, Suspense, useEffect } from 'react';
import { BrowserRouter, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { AuthProvider } from './hooks/useAuth';
import { ROUTER_BASENAME } from './lib/paths';
import { Layout } from './components/layout/Layout';
import { RequireAdmin, RequireAuth } from './components/layout/guards';
import { LoadingBlock } from './components/ui/primitives';
import { HomePage } from './pages/HomePage';
import { RegisterPage } from './pages/RegisterPage';
import { SignInPage } from './pages/SignInPage';
import { AuthConfirmPage } from './pages/AuthConfirmPage';
import { QuizPage } from './pages/QuizPage';
import { DashboardPage } from './pages/DashboardPage';
import { AccountPage } from './pages/AccountPage';
import { PrivacyPage } from './pages/PrivacyPage';
import { NotFoundPage } from './pages/NotFoundPage';
import { useI18n } from './i18n';

// The admin area is loaded on demand so participants never download it.
const AdminApp = lazy(() => import('./pages/admin/AdminApp'));

/** Sends any emailed link that lands on another route to the confirm page. */
function AuthLinkRedirect() {
  const location = useLocation();
  const navigate = useNavigate();
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    if (location.pathname !== '/auth/confirm' && (params.has('token_hash') || params.has('error_code'))) {
      navigate(`/auth/confirm${location.search}${location.hash}`, { replace: true });
    }
  }, [location, navigate]);
  return null;
}

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => { window.scrollTo(0, 0); }, [pathname]);
  return null;
}

export function AppRoutes() {
  // Re-render the whole tree when the language changes.
  useI18n();
  return (
    <>
      <AuthLinkRedirect />
      <ScrollToTop />
      <Routes>
        <Route element={<Layout />}>
          <Route index element={<HomePage />} />
          <Route path="register" element={<RegisterPage />} />
          <Route path="sign-in" element={<SignInPage />} />
          <Route path="auth/confirm" element={<AuthConfirmPage />} />
          <Route path="privacy" element={<PrivacyPage />} />
          <Route path="quiz" element={<RequireAuth><QuizPage /></RequireAuth>} />
          <Route path="quiz/:quizId" element={<RequireAuth><QuizPage /></RequireAuth>} />
          <Route path="dashboard" element={<RequireAuth><DashboardPage /></RequireAuth>} />
          <Route path="account" element={<RequireAuth><AccountPage /></RequireAuth>} />
          <Route path="admin/*" element={<RequireAdmin><Suspense fallback={<LoadingBlock />}><AdminApp /></Suspense></RequireAdmin>} />
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Routes>
    </>
  );
}

export function App() {
  return (
    <AuthProvider>
      <BrowserRouter basename={ROUTER_BASENAME}>
        <AppRoutes />
      </BrowserRouter>
    </AuthProvider>
  );
}
