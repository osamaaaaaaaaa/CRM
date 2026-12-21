import { Navigate, Route, Routes } from 'react-router-dom';
import { LoadingState } from '../src/components/ui/StateView';
import { useAuth } from '../src/features/auth/useAuth';
import { LoginPage } from '../src/routes/login/LoginPage';
import { PlatformLayout } from '../src/routes/platform/PlatformLayout';
import { PlatformOverviewPage } from '../src/routes/platform/PlatformOverviewPage';
import { PlatformTenantsPage } from '../src/routes/platform/PlatformTenantsPage';
import { PlatformTenantDetailPage } from '../src/routes/platform/PlatformTenantDetailPage';
import { PlatformPlansPage } from '../src/routes/platform/PlatformPlansPage';
import { PlatformReportsPage } from '../src/routes/platform/PlatformReportsPage';

/**
 * كونسول المنصة: the owner's console as its own app, on its own host.
 *
 * This entry ships only the platform screens. A tenant cannot reach them here because the code
 * that renders a tenant workspace is not in this bundle at all, and the data behind every screen
 * is refused by the database to anyone without a row in `platform_admins`.
 */
export function AdminApp() {
  const { session, isLoading } = useAuth();

  if (isLoading) {
    return (
      <main className="mx-auto max-w-5xl p-6">
        <LoadingState />
      </main>
    );
  }

  if (!session) return <LoginPage />;

  return (
    <Routes>
      <Route path="/platform" element={<PlatformLayout />}>
        <Route index element={<PlatformOverviewPage />} />
        <Route path="tenants" element={<PlatformTenantsPage />} />
        <Route path="tenants/:tenantId" element={<PlatformTenantDetailPage />} />
        <Route path="plans" element={<PlatformPlansPage />} />
        <Route path="reports" element={<PlatformReportsPage />} />
      </Route>
      <Route path="*" element={<Navigate to="/platform" replace />} />
    </Routes>
  );
}
