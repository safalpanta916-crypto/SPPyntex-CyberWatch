import { Suspense, lazy, useEffect, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { auth, authFetch, logOut, signInWithGoogle } from './lib/firebase.ts';
import { useRouter } from './lib/router.ts';
import type { AuthUserProfile } from './types/api.ts';
import { Layout } from './components/Layout.tsx';
import { LoadingRows } from './components/StateViews.tsx';
import { OverviewPage } from './pages/OverviewPage.tsx';
import { ArchivePage } from './pages/ArchivePage.tsx';
import { CaseDetailPage } from './pages/CaseDetailPage.tsx';
import { AwarenessFeedPage } from './pages/AwarenessFeedPage.tsx';
import { SafetyGuidesPage } from './pages/SafetyGuidesPage.tsx';
import { SourcesMethodologyPage } from './pages/SourcesMethodologyPage.tsx';
import { AboutPage } from './pages/AboutPage.tsx';

// Code-split heavier chart, map, and admin routes for faster mobile initial load
const NepalPage = lazy(() => import('./pages/NepalPage.tsx').then((m) => ({ default: m.NepalPage })));
const GlobalMapPage = lazy(() =>
  import('./pages/GlobalMapPage.tsx').then((m) => ({ default: m.GlobalMapPage })),
);
const StatisticsPage = lazy(() =>
  import('./pages/StatisticsPage.tsx').then((m) => ({ default: m.StatisticsPage })),
);
const AdminPage = lazy(() => import('./pages/AdminPage.tsx').then((m) => ({ default: m.AdminPage })));

function getPageTitle(pathname: string): string {
  if (pathname === '/') return 'Overview';
  if (pathname === '/archive') return 'Global Case Archive';
  if (pathname.startsWith('/cases/')) return 'Record Detail';
  if (pathname === '/nepal') return 'Nepal';
  if (pathname === '/feed') return 'Awareness Feed';
  if (pathname === '/map') return 'Global Fraud Map';
  if (pathname === '/statistics') return 'Statistics & Trends';
  if (pathname === '/guides') return 'Safety Guides';
  if (pathname === '/sources') return 'Sources & Methodology';
  if (pathname === '/about') return 'About SPPyntex CyberWatch';
  if (pathname === '/admin') return 'Admin Workspace';
  return 'Page Not Found';
}

function NotFoundView({ navigate }: { navigate: (to: string) => void }) {
  return (
    <div className="max-w-lg mx-auto my-12 rounded-lg border border-slate-800 bg-[#0d1526] p-8 text-center space-y-4">
      <div className="font-mono text-xs text-cyan-300">404</div>
      <h1 className="font-display text-2xl font-semibold text-slate-50">Page Not Found</h1>
      <p className="text-sm text-slate-400">
        The address you opened does not match any section in SPPyntex CyberWatch.
      </p>
      <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
        <button
          type="button"
          onClick={() => navigate('/')}
          className="px-4 py-2 text-xs font-semibold rounded-md bg-cyan-400 text-[#080d18] hover:bg-cyan-300"
        >
          Go to Overview
        </button>
        <button
          type="button"
          onClick={() => navigate('/archive')}
          className="px-4 py-2 text-xs font-medium rounded-md border border-slate-700 text-slate-200 hover:border-cyan-500/40"
        >
          Browse Archive
        </button>
      </div>
    </div>
  );
}

export default function App() {
  const { route, navigate } = useRouter();
  const [user, setUser] = useState<AuthUserProfile | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      if (!fbUser) {
        setUser(null);
        setAuthLoading(false);
        return;
      }
      try {
        const resp = await authFetch('/api/auth/me');
        if (resp.ok) {
          const profile = (await resp.json()) as AuthUserProfile;
          setUser(profile);
        } else {
          setUser({
            uid: fbUser.uid,
            email: fbUser.email,
            displayName: fbUser.displayName,
            role: 'visitor',
          });
        }
      } catch {
        setUser({
          uid: fbUser.uid,
          email: fbUser.email,
          displayName: fbUser.displayName,
          role: 'visitor',
        });
      } finally {
        setAuthLoading(false);
      }
    });
    return () => unsub();
  }, []);

  const handleSignIn = async () => {
    setAuthError(null);
    try {
      await signInWithGoogle();
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Sign-in was cancelled or failed.');
    }
  };

  const handleSignOut = async () => {
    await logOut();
    setUser(null);
    if (route.pathname === '/admin') {
      navigate('/');
    }
  };

  const renderPage = () => {
    const p = route.pathname;
    if (p === '/') return <OverviewPage navigate={navigate} />;
    if (p === '/archive') return <ArchivePage params={route.params} navigate={navigate} />;
    if (p.startsWith('/cases/')) {
      const recordId = decodeURIComponent(p.slice('/cases/'.length));
      if (!recordId) return <NotFoundView navigate={navigate} />;
      return <CaseDetailPage recordId={recordId} navigate={navigate} />;
    }
    if (p === '/nepal') return <NepalPage navigate={navigate} />;
    if (p === '/feed') return <AwarenessFeedPage navigate={navigate} />;
    if (p === '/map') return <GlobalMapPage navigate={navigate} />;
    if (p === '/statistics') return <StatisticsPage />;
    if (p === '/guides') return <SafetyGuidesPage />;
    if (p === '/sources') return <SourcesMethodologyPage />;
    if (p === '/about') return <AboutPage navigate={navigate} />;
    if (p === '/admin') return <AdminPage user={user} onSignIn={handleSignIn} />;
    return <NotFoundView navigate={navigate} />;
  };

  return (
    <Layout
      pathname={route.pathname}
      pageTitle={getPageTitle(route.pathname)}
      navigate={navigate}
      user={user}
      authLoading={authLoading}
      onSignIn={handleSignIn}
      onSignOut={handleSignOut}
    >
      {authError && (
        <div
          role="alert"
          className="mb-4 rounded-md border border-rose-500/30 bg-rose-950/30 px-4 py-2.5 text-xs text-rose-100 flex items-center justify-between"
        >
          <span>{authError}</span>
          <button
            type="button"
            onClick={() => setAuthError(null)}
            className="text-rose-200 hover:underline ml-4"
          >
            Dismiss
          </button>
        </div>
      )}
      <Suspense fallback={<LoadingRows count={4} />}>{renderPage()}</Suspense>
    </Layout>
  );
}
