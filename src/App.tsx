import type { ReactNode } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { useAuth } from './features/auth/useAuth';
import { LoginPage } from './routes/login/LoginPage';
import { OnboardingPage } from './routes/onboarding/OnboardingPage';
import { OverviewPage } from './routes/overview/OverviewPage';
import { ReportsPage } from './routes/reports/ReportsPage';
import { ForecastPage } from './routes/forecast/ForecastPage';
import { LeadsPage } from './routes/leads/LeadsPage';
import { LeadFormPage } from './routes/leads/LeadFormPage';
import { LeadDetailPage } from './routes/leads/LeadDetailPage';
import { LeadsImportPage } from './routes/leads/LeadsImportPage';
import { DealsPage } from './routes/deals/DealsPage';
import { DealFormPage } from './routes/deals/DealFormPage';
import { DealDetailPage } from './routes/deals/DealDetailPage';
import { StagesPage } from './routes/deals/StagesPage';
import { PaymentPlanPage } from './routes/deals/PaymentPlanPage';
import { QuotationsPage } from './routes/quotations/QuotationsPage';
import { QuotationFormPage } from './routes/quotations/QuotationFormPage';
import { QuotationDetailPage } from './routes/quotations/QuotationDetailPage';
import { QuotationPrintPage } from './routes/quotations/QuotationPrintPage';
import { InvoicesPage } from './routes/invoices/InvoicesPage';
import { InvoiceFormPage } from './routes/invoices/InvoiceFormPage';
import { InvoiceDetailPage } from './routes/invoices/InvoiceDetailPage';
import { InvoicePrintPage } from './routes/invoices/InvoicePrintPage';
import { CollectionsPage } from './routes/collections/CollectionsPage';
import { AutomationPage } from './routes/automation/AutomationPage';
import { RuleFormPage } from './routes/automation/RuleFormPage';
import { ContactsPage } from './routes/contacts/ContactsPage';
import { ContactFormPage } from './routes/contacts/ContactFormPage';
import { ContactDetailPage } from './routes/contacts/ContactDetailPage';
import { CompaniesPage } from './routes/companies/CompaniesPage';
import { ProjectsPage } from './routes/projects/ProjectsPage';
import { ProjectFormPage } from './routes/projects/ProjectFormPage';
import { ProjectDetailPage } from './routes/projects/ProjectDetailPage';
import { UnitsPage } from './routes/units/UnitsPage';
import { UnitFormPage } from './routes/units/UnitFormPage';
import { UnitDetailPage } from './routes/units/UnitDetailPage';
import { CompanyFormPage } from './routes/companies/CompanyFormPage';
import { CompanyDetailPage } from './routes/companies/CompanyDetailPage';
import { ActivitiesPage } from './routes/activities/ActivitiesPage';
import { ReservationsPage } from './routes/reservations/ReservationsPage';
import { BrokersPage } from './routes/brokers/BrokersPage';
import { VisitsPage } from './routes/visits/VisitsPage';
import { RemindersPage } from './routes/reminders/RemindersPage';
import { ActivityFormPage } from './routes/activities/ActivityFormPage';
import { TeamPage } from './routes/team/TeamPage';
import { TeamInvitePage } from './routes/team/TeamInvitePage';
import { SettingsPage } from './routes/settings/SettingsPage';
import { CustomFieldsPage } from './routes/settings/CustomFieldsPage';
import { DistributionPage } from './routes/settings/DistributionPage';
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

  function bareGuard(page: ReactNode) {
    if (!session) return <Navigate to="/login" replace />;
    if (!tenantId) return <Navigate to="/onboarding" replace />;
    return page;
  }

  function guard(page: ReactNode) {
    if (!session) return <Navigate to="/login" replace />;
    if (!tenantId) return <Navigate to="/onboarding" replace />;
    return (
      <AppShell
        userEmail={session.user.email ?? null}
        userId={session.user.id}
        tenantRole={tenantRole}
      >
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

      <Route path="/reports" element={guard(<ReportsPage />)} />
      <Route path="/forecast" element={guard(<ForecastPage tenantRole={tenantRole} />)} />

      <Route path="/leads" element={guard(<LeadsPage />)} />
      <Route path="/leads/new" element={guard(<LeadFormPage />)} />
      <Route path="/leads/import" element={guard(<LeadsImportPage />)} />
      <Route path="/leads/:id" element={guard(<LeadDetailPage tenantRole={tenantRole} />)} />
      <Route path="/leads/:id/edit" element={guard(<LeadFormPage />)} />

      <Route path="/deals" element={guard(<DealsPage />)} />
      <Route path="/deals/new" element={guard(<DealFormPage />)} />
      <Route path="/deals/stages" element={guard(<StagesPage />)} />
      <Route path="/deals/:id" element={guard(<DealDetailPage />)} />
      <Route path="/deals/:id/edit" element={guard(<DealFormPage />)} />
      <Route path="/deals/:id/payment-plan" element={guard(<PaymentPlanPage />)} />

      <Route path="/quotations" element={guard(<QuotationsPage />)} />
      <Route path="/quotations/new" element={guard(<QuotationFormPage />)} />
      <Route path="/quotations/:id" element={guard(<QuotationDetailPage />)} />
      <Route path="/quotations/:id/edit" element={guard(<QuotationFormPage />)} />
      <Route path="/quotations/:id/print" element={bareGuard(<QuotationPrintPage />)} />

      <Route path="/invoices" element={guard(<InvoicesPage />)} />
      <Route path="/invoices/new" element={guard(<InvoiceFormPage />)} />
      <Route path="/invoices/:id" element={guard(<InvoiceDetailPage />)} />
      <Route path="/invoices/:id/edit" element={guard(<InvoiceFormPage />)} />
      <Route path="/invoices/:id/print" element={bareGuard(<InvoicePrintPage />)} />

      <Route path="/collections" element={guard(<CollectionsPage />)} />

      <Route path="/automation" element={guard(<AutomationPage />)} />
      <Route path="/automation/new" element={guard(<RuleFormPage />)} />
      <Route path="/automation/:id/edit" element={guard(<RuleFormPage />)} />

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

      <Route path="/projects" element={guard(<ProjectsPage />)} />
      <Route path="/projects/new" element={guard(<ProjectFormPage tenantId={tenantId ?? ''} />)} />
      <Route path="/projects/:id" element={guard(<ProjectDetailPage />)} />
      <Route
        path="/projects/:id/edit"
        element={guard(<ProjectFormPage tenantId={tenantId ?? ''} />)}
      />

      <Route path="/units" element={guard(<UnitsPage />)} />
      <Route path="/units/new" element={guard(<UnitFormPage tenantId={tenantId ?? ''} />)} />
      <Route path="/units/:id" element={guard(<UnitDetailPage />)} />
      <Route path="/units/:id/edit" element={guard(<UnitFormPage tenantId={tenantId ?? ''} />)} />

      <Route path="/reminders" element={guard(<RemindersPage />)} />

      <Route path="/reservations" element={guard(<ReservationsPage />)} />
      <Route path="/brokers" element={guard(<BrokersPage />)} />
      <Route path="/visits" element={guard(<VisitsPage />)} />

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
        path="/settings/fields"
        element={guard(<CustomFieldsPage tenantRole={tenantRole} />)}
      />
      <Route
        path="/settings/distribution"
        element={guard(<DistributionPage tenantRole={tenantRole} />)}
      />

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
