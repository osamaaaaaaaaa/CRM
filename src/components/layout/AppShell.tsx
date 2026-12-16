import { useEffect, useRef, useState, type ComponentType, type ReactNode } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ar } from '../../i18n/ar';
import { fillTemplate } from '../../lib/template';
import { signOut } from '../../features/auth/api';
import { useTenantModules } from '../../features/modules/api';
import type { ModuleKey } from '../../features/modules/types';
import { useTenantImageUrlQuery } from '../../features/storage/api';
import { useMySubscriptionQuery, usePlatformAdminQuery } from '../../features/subscription/queries';
import { isReadOnly, isTrialEndingSoon } from '../../features/subscription/types';
import { useLeadsQuery } from '../../features/leads/queries';
import { useDealsQuery } from '../../features/deals/queries';
import { useActivitiesQuery } from '../../features/activities/queries';
import { useRemindersQuery } from '../../features/reminders/queries';
import { useNow } from '../../features/reminders/useNow';
import { countBuckets } from '../../features/reminders/schedule';
import { useAutomationRunner } from '../../features/automation/useAutomation';
import { NotificationBell } from './NotificationBell';
import { RoleBadge } from '../ui/Badge';
import { Button } from '../ui/Button';
import {
  AccountingIcon,
  ActivityLogIcon,
  ActivitiesIcon,
  BrokerIcon,
  HoldIcon,
  VisitIcon,
  AutomationIcon,
  BellIcon,
  ChevronToggleIcon,
  CollectionsIcon,
  CompaniesIcon,
  ContactsIcon,
  DealsIcon,
  ForecastIcon,
  FieldsIcon,
  InventoryIcon,
  InvoicesIcon,
  LeadsIcon,
  LogOutIcon,
  MenuIcon,
  OverviewIcon,
  PhoneIcon,
  PlusIcon,
  ProjectsIcon,
  PurchaseOrderIcon,
  QuotationsIcon,
  ReportsIcon,
  SettingsIcon,
  ShuffleIcon,
  SubscriptionIcon,
  TeamIcon,
  UnitsIcon,
} from '../ui/Icons';

interface NavItem {
  to: string;
  label: string;
  icon: ComponentType<{ className?: string }>;
  count: number | null;
  /** The module that owns the screen, or null for a screen every tenant has. */
  module?: ModuleKey | null;
}

interface NavGroup {
  label: string;
  items: NavItem[];
}

interface AppShellProps {
  userEmail: string | null;
  userId: string | null;
  tenantRole: string | null;
  children: ReactNode;
}

export function AppShell({ userEmail, userId, tenantRole, children }: AppShellProps) {
  const location = useLocation();
  const navigate = useNavigate();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  // The modules this tenant has. The nav below is built from it, and the badge counts only
  // ask for what the tenant can open: a disabled module fires no query anywhere in the shell.
  const { tenant, isEnabled } = useTenantModules();
  const subscriptionQuery = useMySubscriptionQuery();
  const platformAdminQuery = usePlatformAdminQuery();
  const subscription = subscriptionQuery.data ?? null;
  const readOnly = isReadOnly(subscription?.effective_status);
  const platformAdmin = platformAdminQuery.data === true;
  // The owner console is not a tenant screen: it must not queue the tenant app's counts
  // behind its own access check, and it needs none of them. The nav and the read-only banner
  // stay, because they are the frame this page is drawn in.
  const inPlatformConsole =
    location.pathname === '/platform' || location.pathname.startsWith('/platform/');
  const leadsQuery = useLeadsQuery({ enabled: !inPlatformConsole && isEnabled('leads') });
  const dealsQuery = useDealsQuery({ enabled: !inPlatformConsole && isEnabled('deals') });
  const activitiesQuery = useActivitiesQuery({ enabled: !inPlatformConsole });
  const remindersQuery = useRemindersQuery({ enabled: !inPlatformConsole });
  const now = useNow(60_000);

  // The catch-up pass: rules are evaluated once when the app opens, because this project
  // has no server cron. The runner itself refuses to act twice on the same record event.
  const { run: runAutomations } = useAutomationRunner();
  const ranForTenant = useRef<string | null>(null);
  const automationOn = isEnabled('automation');

  useEffect(() => {
    if (inPlatformConsole || !automationOn || !tenant?.id) return;
    if (ranForTenant.current === tenant.id) return;
    ranForTenant.current = tenant.id;
    void runAutomations();
  }, [inPlatformConsole, automationOn, tenant?.id, runAutomations]);
  const logoUrlQuery = useTenantImageUrlQuery(tenant?.logo_path);
  const tenantLogoUrl = tenant?.logo_path ? (logoUrlQuery.data ?? null) : null;

  const leadsCount = leadsQuery.data?.length ?? 0;
  const dealsCount = dealsQuery.data?.length ?? 0;
  const pendingTasksCount = activitiesQuery.data?.filter((a) => !a.completed_at).length ?? 0;
  const reminderCounts = countBuckets(remindersQuery.data ?? [], now);
  const dueRemindersCount = reminderCounts.overdue + reminderCounts.today;

  const allNavGroups: NavGroup[] = [
    {
      label: ar.app.groupMain,
      items: [
        {
          to: '/overview',
          label: ar.app.navOverview,
          icon: OverviewIcon,
          count: null,
          module: null,
        },
        {
          to: '/reports',
          label: ar.app.navReports,
          icon: ReportsIcon,
          count: null,
          module: 'reports',
        },
        {
          to: '/forecast',
          label: ar.app.navForecast,
          icon: ForecastIcon,
          count: null,
          module: 'forecast',
        },
      ],
    },
    {
      label: ar.app.groupSales,
      items: [
        {
          to: '/leads',
          label: ar.app.navLeads,
          icon: LeadsIcon,
          count: leadsCount,
          module: 'leads',
        },
        {
          to: '/deals',
          label: ar.app.navDeals,
          icon: DealsIcon,
          count: dealsCount,
          module: 'deals',
        },
        {
          to: '/quotations',
          label: ar.app.navQuotations,
          icon: QuotationsIcon,
          count: null,
          module: 'quotations',
        },
        {
          to: '/invoices',
          label: ar.app.navInvoices,
          icon: InvoicesIcon,
          count: null,
          module: 'invoices',
        },
        {
          to: '/collections',
          label: ar.app.navCollections,
          icon: CollectionsIcon,
          count: null,
          module: 'collections',
        },
        {
          to: '/automation',
          label: ar.app.navAutomation,
          icon: AutomationIcon,
          count: null,
          module: 'automation',
        },
        {
          to: '/reminders',
          label: ar.app.navReminders,
          icon: BellIcon,
          count: dueRemindersCount,
          module: null,
        },
        {
          to: '/activities',
          label: ar.app.navActivities,
          icon: ActivitiesIcon,
          count: pendingTasksCount,
          module: null,
        },
        {
          to: '/calls',
          label: ar.app.navCalls,
          icon: PhoneIcon,
          count: null,
          module: null,
        },
      ],
    },
    {
      label: ar.app.groupInventory,
      items: [
        { to: '/inventory', label: ar.app.navInventory, icon: InventoryIcon, count: null },
        {
          to: '/purchase-orders',
          label: ar.app.navPurchaseOrders,
          icon: PurchaseOrderIcon,
          count: null,
        },
      ],
    },
    {
      label: ar.app.groupRelations,
      items: [
        {
          to: '/contacts',
          label: ar.app.navContacts,
          icon: ContactsIcon,
          count: null,
          module: null,
        },
        {
          to: '/companies',
          label: ar.app.navCompanies,
          icon: CompaniesIcon,
          count: null,
          module: null,
        },
      ],
    },
    {
      label: ar.app.groupRealEstate,
      items: [
        {
          to: '/projects',
          label: ar.app.navProjects,
          icon: ProjectsIcon,
          count: null,
          module: 'projects',
        },
        { to: '/units', label: ar.app.navUnits, icon: UnitsIcon, count: null, module: 'units' },
        {
          to: '/reservations',
          label: ar.realEstate.navReservations,
          icon: HoldIcon,
          count: null,
          module: 'reservations',
        },
        {
          to: '/brokers',
          label: ar.realEstate.navBrokers,
          icon: BrokerIcon,
          count: null,
          module: 'brokers',
        },
        {
          to: '/visits',
          label: ar.realEstate.navVisits,
          icon: VisitIcon,
          count: null,
          module: 'visits',
        },
      ],
    },
    {
      label: ar.app.groupAdmin,
      items: [
        { to: '/team', label: ar.app.navTeam, icon: TeamIcon, count: null, module: null },
        {
          to: '/settings/fields',
          label: ar.app.navCustomFields,
          icon: FieldsIcon,
          count: null,
          module: 'custom_fields',
        },
        {
          to: '/settings/distribution',
          label: ar.app.navDistribution,
          icon: ShuffleIcon,
          count: null,
          module: null,
        },
        {
          to: '/accounting',
          label: ar.app.navAccounting,
          icon: AccountingIcon,
          count: null,
        },
        {
          to: '/activity-log',
          label: ar.app.navActivityLog,
          icon: ActivityLogIcon,
          count: null,
        },
        {
          to: '/settings/subscription',
          label: ar.app.navSubscription,
          icon: SubscriptionIcon,
          count: null,
          module: null,
        },
        ...(platformAdmin
          ? [
              {
                to: '/platform',
                label: ar.app.navPlatform,
                icon: SettingsIcon,
                count: null,
                module: null,
              },
            ]
          : []),
        {
          to: '/settings',
          label: ar.app.navSettings,
          icon: SettingsIcon,
          count: null,
          module: null,
        },
      ],
    },
  ];

  const navGroups = allNavGroups
    .map((group) => ({
      ...group,
      items: group.items.filter((item) => !item.module || isEnabled(item.module)),
    }))
    // A group whose every module is off is not a heading with nothing under it.
    .filter((group) => group.items.length > 0);

  // The quick-add button follows the screen: a lead on leads, a deal on deals, none on reports.
  function resolveQuickAdds(): { to: string; label: string }[] {
    if (readOnly) return [];
    const p = location.pathname;
    if (p === '/overview' || p === '/') {
      const both: { to: string; label: string }[] = [];
      if (isEnabled('leads')) both.push({ to: '/leads/new', label: ar.overview.quickAddLead });
      if (isEnabled('deals')) both.push({ to: '/deals/new', label: ar.overview.quickAddDeal });
      return both;
    }
    if (p.startsWith('/leads') && isEnabled('leads')) {
      return [{ to: '/leads/new', label: ar.overview.quickAddLead }];
    }
    if (p.startsWith('/deals') && isEnabled('deals')) {
      return [{ to: '/deals/new', label: ar.overview.quickAddDeal }];
    }
    if (p.startsWith('/quotations')) {
      return [{ to: '/quotations/new', label: ar.overview.quickAddQuotation }];
    }
    if (p.startsWith('/invoices')) {
      return [{ to: '/invoices/new', label: ar.overview.quickAddInvoice }];
    }
    if (p.startsWith('/contacts')) {
      return [{ to: '/contacts/new', label: ar.overview.quickAddContact }];
    }
    if (p.startsWith('/companies')) {
      return [{ to: '/companies/new', label: ar.overview.quickAddCompany }];
    }
    if (p.startsWith('/projects') && isEnabled('projects')) {
      return [{ to: '/projects/new', label: ar.overview.quickAddProject }];
    }
    if (p.startsWith('/units') && isEnabled('units')) {
      return [{ to: '/units/new', label: ar.overview.quickAddUnit }];
    }
    if (p.startsWith('/inventory')) {
      return [{ to: '/inventory/new', label: ar.overview.quickAddItem }];
    }
    if (p.startsWith('/purchase-orders')) {
      return [{ to: '/purchase-orders/new', label: ar.overview.quickAddPurchaseOrder }];
    }
    return [];
  }

  const quickAdds = resolveQuickAdds();

  function resolvePageTitle(): string {
    const p = location.pathname;
    if (p.startsWith('/overview')) return ar.overview.title;
    if (p.startsWith('/reports')) return ar.reports.title;
    if (p.startsWith('/forecast')) return ar.forecast.title;
    if (p.startsWith('/leads')) return ar.leads.title;
    if (p.startsWith('/deals')) return ar.deals.title;
    if (p.startsWith('/quotations')) return ar.quotations.title;
    if (p.startsWith('/invoices')) return ar.invoices.title;
    if (p.startsWith('/collections')) return ar.collections.title;
    if (p.startsWith('/inventory')) return ar.inventory.title;
    if (p.startsWith('/purchase-orders')) return ar.purchaseOrders.title;
    if (p.startsWith('/accounting')) return ar.accounting.title;
    if (p.startsWith('/automation')) return ar.automation.title;
    if (p.startsWith('/contacts')) return ar.contacts.title;
    if (p.startsWith('/companies')) return ar.companies.title;
    if (p.startsWith('/activity-log')) return ar.activityLog.title;
    if (p.startsWith('/projects')) return ar.projects.title;
    if (p.startsWith('/units')) return ar.units.title;
    if (p.startsWith('/reminders')) return ar.reminders.title;
    if (p.startsWith('/activities')) return ar.activities.title;
    if (p.startsWith('/team')) return ar.team.title;
    if (p.startsWith('/settings/subscription')) return ar.subscription.title;
    if (p.startsWith('/platform')) return ar.platform.dashboardTitle;
    if (p.startsWith('/settings/fields')) return ar.customFields.title;
    if (p.startsWith('/settings/distribution')) return ar.distribution.title;
    if (p.startsWith('/settings')) return ar.settings.title;
    return ar.app.title;
  }

  return (
    <div className="min-h-screen bg-[#F6F8FB] text-slate-900 flex flex-col md:flex-row">
      {/* Crisp Daylight Collapsible Sidebar */}
      <aside
        className={`shrink-0 border-b md:border-b-0 md:border-e border-slate-200/90 bg-white flex flex-col transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] md:sticky md:top-0 md:h-screen ${
          collapsed ? 'md:w-16' : 'md:w-64'
        }`}
      >
        {/* Brand Row */}
        <div className="flex items-center justify-between px-3.5 h-15 border-b border-slate-100">
          <Link to="/overview" className="flex items-center gap-2.5 min-w-0 group">
            <img
              src={tenantLogoUrl ?? '/logo.png'}
              alt={ar.app.title}
              className="h-8 w-8 shrink-0 rounded-lg object-cover border border-slate-200 shadow-2xs transition-transform duration-200 group-hover:scale-105"
            />
            {!collapsed ? (
              <div className="min-w-0">
                <p className="text-sm font-bold leading-tight text-slate-900 truncate">
                  {tenant?.name ?? ar.app.title}
                </p>
                <p className="text-[11px] font-medium text-blue-600 truncate">{ar.app.subtitle}</p>
              </div>
            ) : null}
          </Link>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setMobileOpen((prev) => !prev)}
              aria-label={mobileOpen ? ar.app.closeMenu : ar.app.openMenu}
              className="inline-flex md:hidden h-8 w-8 items-center justify-center rounded-md border border-slate-200 text-slate-600 hover:bg-slate-100"
            >
              <MenuIcon />
            </button>
            <button
              type="button"
              onClick={() => setCollapsed((prev) => !prev)}
              title={ar.app.toggleSidebar}
              aria-label={ar.app.toggleSidebar}
              className="hidden md:inline-flex h-7 w-7 items-center justify-center rounded-md border border-slate-200 text-slate-400 transition-all hover:bg-slate-100 hover:text-slate-700 active:scale-95 cursor-pointer"
            >
              <ChevronToggleIcon
                className={`h-3.5 w-3.5 transition-transform duration-300 ${
                  collapsed ? 'rotate-180' : ''
                }`}
              />
            </button>
          </div>
        </div>

        {/* Navigation Links */}
        <nav
          className={`p-3 space-y-5 flex-1 overflow-y-auto ${
            mobileOpen ? 'block' : 'hidden md:block'
          }`}
        >
          {navGroups.map((group) => (
            <div key={group.label} className="space-y-1">
              {!collapsed ? (
                <p className="px-2.5 pb-1 text-[11px] font-semibold tracking-wide text-slate-400">
                  {group.label}
                </p>
              ) : null}
              {group.items.map((item) => {
                const Icon = item.icon;
                const active = location.pathname.startsWith(item.to);
                return (
                  <Link
                    key={item.to}
                    to={item.to}
                    onClick={() => setMobileOpen(false)}
                    title={collapsed ? item.label : undefined}
                    className={`group flex items-center justify-between gap-2 rounded-lg px-2.5 h-9 text-xs transition-all duration-200 ${
                      active
                        ? 'bg-blue-50 text-blue-700 font-semibold shadow-2xs border border-blue-100'
                        : 'text-slate-600 hover:bg-slate-100/80 hover:text-slate-900 border border-transparent'
                    }`}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <Icon
                        className={`h-4 w-4 shrink-0 transition-transform duration-200 group-hover:scale-110 ${
                          active ? 'text-blue-600' : 'text-slate-400 group-hover:text-slate-700'
                        }`}
                      />
                      {!collapsed ? <span className="truncate">{item.label}</span> : null}
                    </span>
                    {!collapsed && item.count !== null && item.count > 0 ? (
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-semibold tabular-nums ${
                          active ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        {item.count}
                      </span>
                    ) : null}
                  </Link>
                );
              })}
            </div>
          ))}
        </nav>

        {/* User Footer */}
        <div
          className={`p-3 border-t border-slate-100 bg-slate-50/50 space-y-2.5 ${
            mobileOpen ? 'block' : 'hidden md:block'
          }`}
        >
          {!collapsed ? (
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-medium text-slate-600 truncate" dir="ltr">
                {userEmail ?? ''}
              </p>
              {tenantRole ? <RoleBadge role={tenantRole} /> : null}
            </div>
          ) : null}
          <button
            type="button"
            onClick={() => void signOut()}
            title={ar.app.signOut}
            className="flex w-full h-8 items-center justify-center gap-2 rounded-md border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-600 shadow-2xs transition-all hover:bg-rose-50 hover:border-rose-200 hover:text-rose-700 active:scale-[0.98] cursor-pointer"
          >
            <LogOutIcon className="h-3.5 w-3.5 shrink-0" />
            {!collapsed ? <span>{ar.app.signOut}</span> : null}
          </button>
        </div>
      </aside>

      {/* Main Content Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 h-15 border-b border-slate-200/80 bg-white/85 backdrop-blur-md px-4 sm:px-6 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="h-2 w-2 rounded-full bg-emerald-500 shrink-0" />
            <h1 className="text-sm sm:text-base font-bold text-slate-900 truncate">
              {resolvePageTitle()}
            </h1>
          </div>

          <div className="flex items-center gap-2">
            <NotificationBell key={userId ?? 'anonymous'} userId={userId} />
            {quickAdds.map((action) => (
              <Button
                key={action.to}
                variant="secondary"
                size="sm"
                className="hidden sm:inline-flex"
                onClick={() => navigate(action.to)}
              >
                <PlusIcon />
                {action.label}
              </Button>
            ))}
          </div>
        </header>

        {readOnly ? (
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-rose-200 bg-rose-50 px-4 py-2 sm:px-6">
            <p className="text-xs font-medium text-rose-700">{ar.subscription.readOnlyBanner}</p>
            <Link
              to="/settings/subscription"
              className="text-xs font-semibold text-rose-700 underline underline-offset-2 hover:text-rose-800"
            >
              {ar.app.navSubscription}
            </Link>
          </div>
        ) : isTrialEndingSoon(subscription?.effective_status, subscription?.days_left) ? (
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-200 bg-amber-50 px-4 py-2 sm:px-6">
            <p className="text-xs font-medium text-amber-800">
              {fillTemplate(ar.subscription.trialLine, { days: subscription?.days_left ?? 0 })}
            </p>
            <Link
              to="/settings/subscription"
              className="text-xs font-semibold text-amber-800 underline underline-offset-2 hover:text-amber-900"
            >
              {ar.app.navSubscription}
            </Link>
          </div>
        ) : null}

        <main
          key={location.pathname}
          className="animate-page-enter flex-1 p-4 sm:p-6 max-w-7xl w-full mx-auto"
        >
          {children}
        </main>
      </div>
    </div>
  );
}
