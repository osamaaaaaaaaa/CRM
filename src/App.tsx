import type { ReactNode } from 'react';
import { Link, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { ar } from './i18n/ar';
import { useAuth } from './features/auth/useAuth';
import { signOut } from './features/auth/api';
import { LoginPage } from './routes/login/LoginPage';
import { OnboardingPage } from './routes/onboarding/OnboardingPage';
import { LeadsPage } from './routes/leads/LeadsPage';
import { TeamPage } from './routes/team/TeamPage';
import { LoadingState } from './components/ui/StateView';
import { Button } from './components/ui/Button';

function AppShell({ children }: { children: ReactNode }) {
  const location = useLocation();

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100">
      <header className="border-b border-zinc-800 bg-zinc-900">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3">
          <div className="flex items-center gap-6">
            <span className="text-base font-semibold text-zinc-100">{ar.app.title}</span>
            <nav className="flex items-center gap-4 text-sm">
              <Link
                to="/leads"
                className={
                  location.pathname.startsWith('/leads')
                    ? 'font-medium text-zinc-100'
                    : 'text-zinc-400 hover:text-zinc-200'
                }
              >
                {ar.app.navLeads}
              </Link>
              <Link
                to="/team"
                className={
                  location.pathname.startsWith('/team')
                    ? 'font-medium text-zinc-100'
                    : 'text-zinc-400 hover:text-zinc-200'
                }
              >
                {ar.app.navTeam}
              </Link>
            </nav>
          </div>
          <Button variant="ghost" onClick={() => void signOut()}>
            {ar.app.signOut}
          </Button>
        </div>
      </header>
      <main className="mx-auto max-w-5xl p-4 sm:p-6">{children}</main>
    </div>
  );
}

export function App() {
  const { session, tenantId, isLoading } = useAuth();

  if (isLoading) {
    return (
      <main className="mx-auto max-w-5xl p-6">
        <LoadingState />
      </main>
    );
  }

  return (
    <Routes>
      <Route
        path="/login"
        element={
          session ? <Navigate to={tenantId ? '/leads' : '/onboarding'} replace /> : <LoginPage />
        }
      />
      <Route
        path="/onboarding"
        element={
          !session ? (
            <Navigate to="/login" replace />
          ) : tenantId ? (
            <Navigate to="/leads" replace />
          ) : (
            <OnboardingPage />
          )
        }
      />
      <Route
        path="/leads"
        element={
          !session ? (
            <Navigate to="/login" replace />
          ) : !tenantId ? (
            <Navigate to="/onboarding" replace />
          ) : (
            <AppShell>
              <LeadsPage />
            </AppShell>
          )
        }
      />
      <Route
        path="/leads/:id"
        element={
          !session ? (
            <Navigate to="/login" replace />
          ) : !tenantId ? (
            <Navigate to="/onboarding" replace />
          ) : (
            <AppShell>
              <LeadsPage />
            </AppShell>
          )
        }
      />
      <Route
        path="/team"
        element={
          !session ? (
            <Navigate to="/login" replace />
          ) : !tenantId ? (
            <Navigate to="/onboarding" replace />
          ) : (
            <AppShell>
              <TeamPage />
            </AppShell>
          )
        }
      />
      <Route
        path="*"
        element={
          <Navigate to={!session ? '/login' : tenantId ? '/leads' : '/onboarding'} replace />
        }
      />
    </Routes>
  );
}
