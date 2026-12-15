import type { ReactNode } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { useAuth } from './features/auth/useAuth';
import { LoginPage } from './routes/login/LoginPage';
import { OnboardingPage } from './routes/onboarding/OnboardingPage';
import { OverviewPage } from './routes/overview/OverviewPage';
import { LeadsPage } from './routes/leads/LeadsPage';
import { LeadFormPage } from './routes/leads/LeadFormPage';
import { LeadDetailPage } from './routes/leads/LeadDetailPage';
import { DealsPage } from './routes/deals/DealsPage';
import { DealFormPage } from './routes/deals/DealFormPage';
import { DealDetailPage } from './routes/deals/DealDetailPage';
import { StagesPage } from './routes/deals/StagesPage';
import { ContactsPage } from './routes/contacts/ContactsPage';
import { ContactFormPage } from './routes/contacts/ContactFormPage';
import { ContactDetailPage } from './routes/contacts/ContactDetailPage';
import { CompaniesPage } from './routes/companies/CompaniesPage';
import { CompanyFormPage } from './routes/companies/CompanyFormPage';
import { CompanyDetailPage } from './routes/companies/CompanyDetailPage';
import { ActivitiesPage } from './routes/activities/ActivitiesPage';
import { ActivityFormPage } from './routes/activities/ActivityFormPage';
import { TeamPage } from './routes/team/TeamPage';
import { TeamInvitePage } from './routes/team/TeamInvitePage';
import { SettingsPage } from './routes/settings/SettingsPage';
import { LoadingState } from './components/ui/StateView';
import { AppShell } from './components/layout/AppShell';

export function App() {
  const { session, tenantId, tenantRole, isLoading } = useAuth();

  if (isLoading) {
    return (
      <main className="mx-auto max-w-5xl p-6">
        <LoadingState />
      </main>
    );
  }

  function guard(page: ReactNode) {
    if (!session) return <Navigate to="/login" replace />;
    if (!tenantId) return <Navigate to="/onboarding" replace />;
    return (
      <AppShell userEmail={session.user.email ?? null} tenantRole={tenantRole}>
        {page}
      </AppShell>
    );
  }

  return (
    <Routes>
      <Route
        path="/login"
        element={
          session ? <Navigate to={tenantId ? '/overview' : '/onboarding'} replace /> : <LoginPage />
        }
      />
      <Route
        path="/onboarding"
        element={
          !session ? (
            <Navigate to="/login" replace />
          ) : tenantId ? (
            <Navigate to="/overview" replace />
          ) : (
            <OnboardingPage />
          )
        }
      />

      <Route path="/overview" element={guard(<OverviewPage />)} />

      <Route path="/leads" element={guard(<LeadsPage />)} />
      <Route path="/leads/new" element={guard(<LeadFormPage />)} />
      <Route path="/leads/:id" element={guard(<LeadDetailPage />)} />
      <Route path="/leads/:id/edit" element={guard(<LeadFormPage />)} />

      <Route path="/deals" element={guard(<DealsPage />)} />
      <Route path="/deals/new" element={guard(<DealFormPage />)} />
      <Route path="/deals/stages" element={guard(<StagesPage />)} />
      <Route path="/deals/:id" element={guard(<DealDetailPage />)} />
      <Route path="/deals/:id/edit" element={guard(<DealFormPage />)} />

      <Route path="/contacts" element={guard(<ContactsPage />)} />
      <Route path="/contacts/new" element={guard(<ContactFormPage />)} />
      <Route path="/contacts/:id" element={guard(<ContactDetailPage />)} />
      <Route path="/contacts/:id/edit" element={guard(<ContactFormPage />)} />

      <Route path="/companies" element={guard(<CompaniesPage />)} />
      <Route path="/companies/new" element={guard(<CompanyFormPage tenantId={tenantId ?? ''} />)} />
      <Route path="/companies/:id" element={guard(<CompanyDetailPage />)} />
      <Route
        path="/companies/:id/edit"
        element={guard(<CompanyFormPage tenantId={tenantId ?? ''} />)}
      />

      <Route path="/activities" element={guard(<ActivitiesPage />)} />
      <Route path="/activities/new" element={guard(<ActivityFormPage />)} />
      <Route path="/activities/:id/edit" element={guard(<ActivityFormPage />)} />

      <Route
        path="/team"
        element={guard(
          <TeamPage currentUserId={session?.user.id ?? null} tenantRole={tenantRole} />
        )}
      />
      <Route path="/team/invite" element={guard(<TeamInvitePage />)} />

      <Route
        path="/settings"
        element={guard(<SettingsPage tenantId={tenantId ?? ''} tenantRole={tenantRole} />)}
      />

      <Route
        path="*"
        element={
          <Navigate to={!session ? '/login' : tenantId ? '/overview' : '/onboarding'} replace />
        }
      />
    </Routes>
  );
}
