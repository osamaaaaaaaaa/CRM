import { NavLink, Outlet } from 'react-router-dom';
import { ar } from '../../i18n/ar';
import { isPermissionError, mapErrorToArabic } from '../../lib/errors';
import { usePlatformAdminQuery } from '../../features/subscription/queries';
import { ErrorState, LoadingState, NoPermissionState } from '../../components/ui/StateView';

const TABS = [
  { to: '/platform', label: ar.platform.tabOverview, end: true },
  { to: '/platform/tenants', label: ar.platform.tabTenants, end: false },
  { to: '/platform/plans', label: ar.platform.tabPlans, end: false },
  { to: '/platform/reports', label: ar.platform.reportMail.tabReports, end: false },
];

/**
 * The owner console's frame: the platform-admin check happens once here, so every screen
 * below it can read every tenant without asking again. A tenant member never sees a tab.
 */
export function PlatformLayout() {
  const adminQuery = usePlatformAdminQuery();

  if (adminQuery.isLoading) return <LoadingState />;
  if (adminQuery.isError) {
    if (isPermissionError(adminQuery.error)) return <NoPermissionState />;
    return (
      <ErrorState
        message={mapErrorToArabic(adminQuery.error)}
        onRetry={() => void adminQuery.refetch()}
      />
    );
  }
  if (adminQuery.data !== true) return <NoPermissionState />;

  return (
    <section className="mx-auto max-w-7xl space-y-6">
      <div>
        <h2 className="text-lg font-bold text-slate-900">{ar.platform.dashboardTitle}</h2>
        <p className="text-xs text-slate-500">{ar.platform.dashboardSubtitle}</p>
      </div>

      <nav
        aria-label={ar.platform.dashboardTitle}
        className="flex gap-1 overflow-x-auto rounded-xl border border-slate-200 bg-white p-1"
      >
        {TABS.map((tab) => (
          <NavLink
            key={tab.to}
            to={tab.to}
            end={tab.end}
            className={({ isActive }) =>
              `inline-flex h-9 shrink-0 items-center rounded-lg px-4 text-xs font-semibold transition-colors ${
                isActive
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
              }`
            }
          >
            {tab.label}
          </NavLink>
        ))}
      </nav>

      <Outlet />
    </section>
  );
}
