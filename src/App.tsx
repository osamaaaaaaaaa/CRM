import type { ReactNode } from 'react';
import { Navigate, Route, Routes, useSearchParams } from 'react-router-dom';
import { useAuth } from './features/auth/useAuth';
import { LoginPage } from './routes/login/LoginPage';
import { JoinPage } from './routes/join/JoinPage';
import { LandingPage } from './routes/landing/LandingPage';
import { OnboardingPage } from './routes/onboarding/OnboardingPage';
import { OverviewPage } from './routes/overview/OverviewPage';
import { TodayPage } from './routes/today/TodayPage';
import { ReportsPage } from './routes/reports/ReportsPage';
import { DeveloperReportPage } from './routes/reports/DeveloperReportPage';
import { PortalsPage } from './routes/settings/PortalsPage';
import { ReportEmailSettingsPage } from './routes/settings/ReportEmailSettingsPage';
import { UnitListingPage } from './routes/units/UnitListingPage';
import { CallsPage } from './routes/calls/CallsPage';
import { CallDetailPage } from './routes/calls/CallDetailPage';
import { RepPerformancePage } from './routes/calls/RepPerformancePage';
import { ForecastPage } from './routes/forecast/ForecastPage';
import { LeadsPage } from './routes/leads/LeadsPage';
import { DormantLeadsPage } from './routes/leads/DormantLeadsPage';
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
import { CommissionsPage } from './routes/commissions/CommissionsPage';
import { ApprovalsPage } from './routes/approvals/ApprovalsPage';
import { AlertsPage } from './routes/alerts/AlertsPage';
import { ProjectReportPage } from './routes/report/ProjectReportPage';
import { ActivityLogPage } from './routes/activity-log/ActivityLogPage';
import { InventoryPage } from './routes/inventory/InventoryPage';
import { ItemFormPage } from './routes/inventory/ItemFormPage';
import { ItemDetailPage } from './routes/inventory/ItemDetailPage';
import { PurchaseOrdersPage } from './routes/purchaseOrders/PurchaseOrdersPage';
import { PurchaseOrderFormPage } from './routes/purchaseOrders/PurchaseOrderFormPage';
import { PurchaseOrderDetailPage } from './routes/purchaseOrders/PurchaseOrderDetailPage';
import { AccountingExportPage } from './routes/accounting/AccountingExportPage';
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
import { TeamPerformancePage } from './routes/team/TeamPerformancePage';
import { MemberPerformancePage } from './routes/team/MemberPerformancePage';
import { TeamPerformanceReportPage } from './routes/team/TeamPerformanceReportPage';
import { TeamWeeklyReportPage } from './routes/team/TeamWeeklyReportPage';
import { TeamInvitePage } from './routes/team/TeamInvitePage';
import { SettingsPage } from './routes/settings/SettingsPage';
import { PersonalMailPage } from './routes/settings/PersonalMailPage';
import { SubscriptionPage } from './routes/settings/SubscriptionPage';
import { PlatformLayout } from './routes/platform/PlatformLayout';
import { PlatformOverviewPage } from './routes/platform/PlatformOverviewPage';
import { PlatformTenantsPage } from './routes/platform/PlatformTenantsPage';
import { PlatformTenantDetailPage } from './routes/platform/PlatformTenantDetailPage';
import { PlatformPlansPage } from './routes/platform/PlatformPlansPage';
import { PlatformReportsPage } from './routes/platform/PlatformReportsPage';
import { CustomFieldsPage } from './routes/settings/CustomFieldsPage';
import { DistributionPage } from './routes/settings/DistributionPage';
import { IntegrationsPage } from './routes/settings/IntegrationsPage';
import { LoadingState } from './components/ui/StateView';
import { safeNextPath } from './lib/navigation';
import { AppShell } from './components/layout/AppShell';
import { ModuleGate } from './components/layout/ModuleGate';

/**
 * Signing in from a link: an invitation carries `next`, and the person must land back on it
 * rather than on the dashboard, or the link would be spent by the act of signing in. The value
 * comes from the link, so it is read as a path here and nothing else.
 */
function LoginRoute({ session, tenantId }: { session: boolean; tenantId: string | null }) {
  const [params] = useSearchParams();
  const next = safeNextPath(params.get('next'));
  if (session) return <Navigate to={next ?? (tenantId ? '/overview' : '/onboarding')} replace />;
  return <LoginPage />;
}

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
      {/* The public front door. A signed-in user never sees it: the workspace is still the
          first thing after sign-in. */}
      <Route
        path="/"
        element={
          session ? (
            <Navigate to={tenantId ? '/overview' : '/onboarding'} replace />
          ) : (
            <LandingPage />
          )
        }
      />
      <Route
        path="/login"
        element={<LoginRoute session={Boolean(session)} tenantId={tenantId} />}
      />
      {/* The other end of an invitation: the owner sends the link, the person lands here. */}
      <Route path="/join/:token" element={<JoinPage />} />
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

      <Route
        path="/today"
        element={guard(
          <TodayPage tenantRole={tenantRole} currentUserId={session?.user.id ?? null} />
        )}
      />
      <Route path="/overview" element={guard(<OverviewPage />)} />

      <Route
        path="/reports"
        element={guard(
          <ModuleGate module="reports">
            <ReportsPage />
          </ModuleGate>
        )}
      />

      <Route
        path="/reports/developer"
        element={guard(
          <ModuleGate module="reports">
            <DeveloperReportPage />
          </ModuleGate>
        )}
      />
      <Route
        path="/forecast"
        element={guard(
          <ModuleGate module="forecast">
            <ForecastPage tenantRole={tenantRole} />
          </ModuleGate>
        )}
      />

      <Route
        path="/leads"
        element={guard(
          <ModuleGate module="leads">
            <LeadsPage tenantRole={tenantRole} />
          </ModuleGate>
        )}
      />
      <Route
        path="/leads/dormant"
        element={guard(
          <ModuleGate module="leads">
            <DormantLeadsPage tenantRole={tenantRole} currentUserId={session?.user.id ?? null} />
          </ModuleGate>
        )}
      />
      <Route
        path="/leads/new"
        element={guard(
          <ModuleGate module="leads">
            <LeadFormPage tenantRole={tenantRole} />
          </ModuleGate>
        )}
      />
      <Route
        path="/leads/import"
        element={guard(
          <ModuleGate module="leads">
            <LeadsImportPage />
          </ModuleGate>
        )}
      />
      <Route
        path="/leads/:id"
        element={guard(
          <ModuleGate module="leads">
            <LeadDetailPage tenantRole={tenantRole} currentUserId={session?.user.id ?? null} />
          </ModuleGate>
        )}
      />
      <Route
        path="/leads/:id/edit"
        element={guard(
          <ModuleGate module="leads">
            <LeadFormPage tenantRole={tenantRole} />
          </ModuleGate>
        )}
      />

      <Route
        path="/deals"
        element={guard(
          <ModuleGate module="deals">
            <DealsPage />
          </ModuleGate>
        )}
      />
      <Route
        path="/deals/new"
        element={guard(
          <ModuleGate module="deals">
            <DealFormPage currentUserId={session?.user.id ?? null} />
          </ModuleGate>
        )}
      />
      <Route
        path="/deals/stages"
        element={guard(
          <ModuleGate module="deals">
            <StagesPage />
          </ModuleGate>
        )}
      />
      <Route
        path="/deals/:id"
        element={guard(
          <ModuleGate module="deals">
            <DealDetailPage tenantRole={tenantRole} currentUserId={session?.user.id ?? null} />
          </ModuleGate>
        )}
      />
      <Route
        path="/deals/:id/edit"
        element={guard(
          <ModuleGate module="deals">
            <DealFormPage currentUserId={session?.user.id ?? null} />
          </ModuleGate>
        )}
      />
      <Route
        path="/deals/:id/payment-plan"
        element={guard(
          <ModuleGate module="deals">
            <PaymentPlanPage />
          </ModuleGate>
        )}
      />

      <Route
        path="/quotations"
        element={guard(
          <ModuleGate module="quotations">
            <QuotationsPage />
          </ModuleGate>
        )}
      />
      <Route
        path="/quotations/new"
        element={guard(
          <ModuleGate module="quotations">
            <QuotationFormPage />
          </ModuleGate>
        )}
      />
      <Route
        path="/quotations/:id"
        element={guard(
          <ModuleGate module="quotations">
            <QuotationDetailPage />
          </ModuleGate>
        )}
      />
      <Route
        path="/quotations/:id/edit"
        element={guard(
          <ModuleGate module="quotations">
            <QuotationFormPage />
          </ModuleGate>
        )}
      />
      <Route
        path="/quotations/:id/print"
        element={bareGuard(
          <ModuleGate module="quotations">
            <QuotationPrintPage />
          </ModuleGate>
        )}
      />

      <Route
        path="/invoices"
        element={guard(
          <ModuleGate module="invoices">
            <InvoicesPage />
          </ModuleGate>
        )}
      />
      <Route
        path="/invoices/new"
        element={guard(
          <ModuleGate module="invoices">
            <InvoiceFormPage />
          </ModuleGate>
        )}
      />
      <Route
        path="/invoices/:id"
        element={guard(
          <ModuleGate module="invoices">
            <InvoiceDetailPage />
          </ModuleGate>
        )}
      />
      <Route
        path="/invoices/:id/edit"
        element={guard(
          <ModuleGate module="invoices">
            <InvoiceFormPage />
          </ModuleGate>
        )}
      />
      <Route
        path="/invoices/:id/print"
        element={bareGuard(
          <ModuleGate module="invoices">
            <InvoicePrintPage />
          </ModuleGate>
        )}
      />

      <Route
        path="/collections"
        element={guard(
          <ModuleGate module="collections">
            <CollectionsPage />
          </ModuleGate>
        )}
      />

      <Route path="/commissions" element={guard(<CommissionsPage tenantRole={tenantRole} />)} />

      <Route path="/approvals" element={guard(<ApprovalsPage tenantRole={tenantRole} />)} />
      <Route path="/alerts" element={guard(<AlertsPage />)} />
      {/* The developer's read-only page: no shell, no session, the token is the credential. */}
      <Route path="/r/:token" element={<ProjectReportPage />} />

      <Route
        path="/automation"
        element={guard(
          <ModuleGate module="automation">
            <AutomationPage />
          </ModuleGate>
        )}
      />
      <Route
        path="/automation/new"
        element={guard(
          <ModuleGate module="automation">
            <RuleFormPage />
          </ModuleGate>
        )}
      />
      <Route
        path="/automation/:id/edit"
        element={guard(
          <ModuleGate module="automation">
            <RuleFormPage />
          </ModuleGate>
        )}
      />

      <Route path="/contacts" element={guard(<ContactsPage />)} />
      <Route path="/contacts/new" element={guard(<ContactFormPage />)} />
      <Route
        path="/contacts/:id"
        element={guard(
          <ContactDetailPage tenantRole={tenantRole} currentUserId={session?.user.id ?? null} />
        )}
      />
      <Route path="/contacts/:id/edit" element={guard(<ContactFormPage />)} />

      <Route path="/companies" element={guard(<CompaniesPage />)} />
      <Route path="/companies/new" element={guard(<CompanyFormPage tenantId={tenantId ?? ''} />)} />
      <Route path="/companies/:id" element={guard(<CompanyDetailPage />)} />
      <Route
        path="/companies/:id/edit"
        element={guard(<CompanyFormPage tenantId={tenantId ?? ''} />)}
      />

      <Route
        path="/projects"
        element={guard(
          <ModuleGate module="projects">
            <ProjectsPage />
          </ModuleGate>
        )}
      />
      <Route
        path="/projects/new"
        element={guard(
          <ModuleGate module="projects">
            <ProjectFormPage tenantId={tenantId ?? ''} />
          </ModuleGate>
        )}
      />
      <Route
        path="/projects/:id"
        element={guard(
          <ModuleGate module="projects">
            <ProjectDetailPage tenantRole={tenantRole} />
          </ModuleGate>
        )}
      />
      <Route
        path="/projects/:id/edit"
        element={guard(
          <ModuleGate module="projects">
            <ProjectFormPage tenantId={tenantId ?? ''} />
          </ModuleGate>
        )}
      />

      <Route
        path="/units"
        element={guard(
          <ModuleGate module="units">
            <UnitsPage />
          </ModuleGate>
        )}
      />
      <Route
        path="/units/new"
        element={guard(
          <ModuleGate module="units">
            <UnitFormPage tenantId={tenantId ?? ''} />
          </ModuleGate>
        )}
      />
      <Route
        path="/units/:id"
        element={guard(
          <ModuleGate module="units">
            <UnitDetailPage />
          </ModuleGate>
        )}
      />
      <Route
        path="/units/:id/edit"
        element={guard(
          <ModuleGate module="units">
            <UnitFormPage tenantId={tenantId ?? ''} />
          </ModuleGate>
        )}
      />

      <Route path="/reminders" element={guard(<RemindersPage />)} />

      <Route
        path="/reservations"
        element={guard(
          <ModuleGate module="reservations">
            <ReservationsPage />
          </ModuleGate>
        )}
      />
      <Route
        path="/brokers"
        element={guard(
          <ModuleGate module="brokers">
            <BrokersPage />
          </ModuleGate>
        )}
      />
      <Route
        path="/visits"
        element={guard(
          <ModuleGate module="visits">
            <VisitsPage tenantRole={tenantRole} />
          </ModuleGate>
        )}
      />

      <Route path="/calls" element={guard(<CallsPage />)} />
      <Route path="/calls/report" element={guard(<RepPerformancePage tenantRole={tenantRole} />)} />
      <Route path="/calls/:id" element={guard(<CallDetailPage />)} />

      <Route path="/activities" element={guard(<ActivitiesPage tenantRole={tenantRole} />)} />
      <Route path="/activities/new" element={guard(<ActivityFormPage tenantRole={tenantRole} />)} />
      <Route
        path="/activities/:id/edit"
        element={guard(<ActivityFormPage tenantRole={tenantRole} />)}
      />

      <Route
        path="/team"
        element={guard(
          <TeamPage currentUserId={session?.user.id ?? null} tenantRole={tenantRole} />
        )}
      />
      <Route path="/team/invite" element={guard(<TeamInvitePage />)} />
      {/* The people side of the product: who is working, who is idle, who is best. */}
      <Route path="/team/performance" element={guard(<TeamPerformancePage />)} />
      <Route path="/team/performance/report" element={guard(<TeamPerformanceReportPage />)} />
      <Route path="/team/performance/weekly" element={guard(<TeamWeeklyReportPage />)} />
      <Route path="/team/performance/:userId" element={guard(<MemberPerformancePage />)} />

      <Route
        path="/settings/fields"
        element={guard(
          <ModuleGate module="custom_fields">
            <CustomFieldsPage tenantRole={tenantRole} />
          </ModuleGate>
        )}
      />
      <Route
        path="/settings/distribution"
        element={guard(<DistributionPage tenantRole={tenantRole} />)}
      />

      <Route
        path="/settings/integrations"
        element={guard(<IntegrationsPage tenantRole={tenantRole} />)}
      />

      <Route path="/settings/mail" element={guard(<PersonalMailPage />)} />
      <Route
        path="/settings/reports"
        element={guard(<ReportEmailSettingsPage tenantId={tenantId ?? null} />)}
      />

      <Route
        path="/settings/subscription"
        element={guard(<SubscriptionPage tenantRole={tenantRole} />)}
      />

      <Route path="/settings/portals" element={guard(<PortalsPage tenantRole={tenantRole} />)} />

      <Route
        path="/units/:id/listing"
        element={guard(
          <ModuleGate module="units">
            <UnitListingPage />
          </ModuleGate>
        )}
      />

      <Route path="/platform" element={guard(<PlatformLayout />)}>
        <Route index element={<PlatformOverviewPage />} />
        <Route path="tenants" element={<PlatformTenantsPage />} />
        <Route path="tenants/:tenantId" element={<PlatformTenantDetailPage />} />
        <Route path="plans" element={<PlatformPlansPage />} />
        <Route path="reports" element={<PlatformReportsPage />} />
        <Route path="subscriptions" element={<Navigate to="/platform/tenants" replace />} />
      </Route>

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
      <Route path="/accounting" element={guard(<AccountingExportPage tenantRole={tenantRole} />)} />
      <Route path="/inventory" element={guard(<InventoryPage />)} />
      <Route path="/inventory/new" element={guard(<ItemFormPage />)} />
      <Route path="/inventory/:id" element={guard(<ItemDetailPage />)} />
      <Route path="/inventory/:id/edit" element={guard(<ItemFormPage />)} />
      <Route path="/purchase-orders" element={guard(<PurchaseOrdersPage />)} />
      <Route path="/purchase-orders/new" element={guard(<PurchaseOrderFormPage />)} />
      <Route path="/purchase-orders/:id" element={guard(<PurchaseOrderDetailPage />)} />
      <Route path="/purchase-orders/:id/edit" element={guard(<PurchaseOrderFormPage />)} />
      <Route path="/activity-log" element={guard(<ActivityLogPage tenantRole={tenantRole} />)} />
    </Routes>
  );
}
