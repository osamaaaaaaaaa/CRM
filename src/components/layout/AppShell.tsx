import { useEffect, useRef, useState, type ComponentType, type ReactNode } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { t } from '../../i18n';
import { LanguageSwitch } from '../ui/LanguageSwitch';
import { arIntegrations } from '../../features/integrations/strings';
import { fillTemplate } from '../../lib/template';
import { signOut } from '../../features/auth/api';
import { useTenantModules } from '../../features/modules/api';
import type { ModuleKey } from '../../features/modules/types';
import { useTenantImageUrlQuery } from '../../features/storage/api';
import { useMySubscriptionQuery } from '../../features/subscription/queries';
import { isReadOnly, isTrialEndingSoon } from '../../features/subscription/types';
import { useTeamQuery } from '../../features/team/queries';
import { emailLocalPart, personName } from '../../features/team/names';
import { useNavCountsQuery } from '../../features/nav/counts';
import { navRouteSetFor, type NavRoute } from '../../features/nav/roles';
import { attentionTotal, useAttentionCountsQuery } from '../../features/alerts/alerts';
import { useAutomationRunner } from '../../features/automation/useAutomation';
import { NotificationBell } from './NotificationBell';
import { RoleBadge } from '../ui/Badge';
import { IntegrationsIcon } from '../../features/integrations/components/IntegrationsIcon';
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
  CheckIcon,
  CollectionsIcon,
  CommissionsIcon,
  CompaniesIcon,
  ContactsIcon,
  DealsIcon,
  DormantIcon,
  BellIcon as AlertsIcon,
  ForecastIcon,
  FieldsIcon,
  InventoryIcon,
  InvoicesIcon,
  LeadsIcon,
  LogOutIcon,
  MailIcon,
  CloseIcon,
  MenuIcon,
  OverviewIcon,
  PerformanceIcon,
  PhoneIcon,
  PlusIcon,
  ProjectsIcon,
  PurchaseOrderIcon,
  QuotationsIcon,
  ReportsIcon,
  SendIcon,
  SettingsIcon,
  ShuffleIcon,
  SubscriptionIcon,
  TeamIcon,
  TodayIcon,
  UnitsIcon,
} from '../ui/Icons';

interface NavItem {
  to: NavRoute;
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

/**
 * A nav entry is on when the screen is its own or a child of it. `startsWith` alone lit
 * «الليدز» on `/leads/dormant` and «الإعدادات» on every settings page, so two entries claimed
 * the same screen.
 */
function isNavActive(pathname: string, to: string): boolean {
  return pathname === to || pathname.startsWith(`${to}/`);
}

/**
 * The one destination that is on: the most specific path that matches. «الفريق» and «أداء
 * الفريق» share a prefix, and only the longer one is the screen the person is actually on.
 */
function currentDestinationFor(pathname: string, destinations: readonly string[]): string | null {
  return (
    destinations.filter((to) => isNavActive(pathname, to)).sort((a, b) => b.length - a.length)[0] ??
    null
  );
}

interface AppShellProps {
  userEmail: string | null;
  userId: string | null;
  tenantRole: string | null;
  children: ReactNode;
}

/**
 * The same navigation on the desktop rail and in the phone drawer, so a module that is off is
 * off in both places and a new screen is added once.
 */
function NavList({
  groups,
  collapsed,
  onNavigate,
}: {
  groups: NavGroup[];
  collapsed: boolean;
  onNavigate: () => void;
}) {
  const location = useLocation();
  const destinations = groups.flatMap((group) => group.items.map((item) => item.to));
  const currentDestination = currentDestinationFor(location.pathname, destinations);
  return (
    <>
      {groups.map((group) => (
        <div key={group.label} className="space-y-1">
          {!collapsed ? (
            <p className="px-2.5 pb-1 text-[11px] font-semibold tracking-wide text-slate-400">
              {group.label}
            </p>
          ) : null}
          {group.items.map((item) => {
            const Icon = item.icon;
            const active = currentDestination === item.to;
            return (
              <Link
                key={item.to}
                to={item.to}
                onClick={onNavigate}
                title={collapsed ? item.label : undefined}
                className={`group flex h-11 items-center justify-between gap-2 rounded-lg px-2.5 text-xs transition-all duration-200 md:h-9 ${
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
    </>
  );
}

export function AppShell({ userEmail, userId, tenantRole, children }: AppShellProps) {
  // The person at the bottom of the rail is named the same way as everybody else in the
  // app: the name on their membership, then the one on their account, then the handle
  // from their address. The address itself is never printed.
  const teamQuery = useTeamQuery();
  const me = (teamQuery.data ?? []).find((member) => member.user_id === userId) ?? null;
  const myName = personName(me) || emailLocalPart(userEmail);
  const location = useLocation();
  const navigate = useNavigate();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  // The drawer is a phone surface: it locks the page behind it, closes on Escape, and closes
  // itself once a destination is chosen.
  useEffect(() => {
    if (!mobileOpen) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') setMobileOpen(false);
    }
    document.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('keydown', onKey);
    };
  }, [mobileOpen]);

  // The modules this tenant has. The nav below is built from it, and the badge counts only
  // ask for what the tenant can open: a disabled module fires no query anywhere in the shell.
  const { tenant, isEnabled } = useTenantModules();
  const subscriptionQuery = useMySubscriptionQuery();
  const subscription = subscriptionQuery.data ?? null;
  const readOnly = isReadOnly(subscription?.effective_status);
  // Counted by the database, not by loading lists to call `.length` on them: the rail needs
  // five numbers and none of them should cost a list request.
  const navCountsQuery = useNavCountsQuery({ enabled: true });
  const attentionQuery = useAttentionCountsQuery({ enabled: true });
  const attentionCount = attentionTotal(attentionQuery.data);

  // The catch-up pass: rules are evaluated once when the app opens, because this project
  // has no server cron. The runner itself refuses to act twice on the same record event.
  const { run: runAutomations } = useAutomationRunner();
  const ranForTenant = useRef<string | null>(null);
  const automationOn = isEnabled('automation');

  useEffect(() => {
    if (!automationOn || !tenant?.id) return;
    if (ranForTenant.current === tenant.id) return;
    ranForTenant.current = tenant.id;
    void runAutomations();
  }, [automationOn, tenant?.id, runAutomations]);
  const logoUrlQuery = useTenantImageUrlQuery(tenant?.logo_path);
  const tenantLogoUrl = tenant?.logo_path ? (logoUrlQuery.data ?? null) : null;

  const leadsCount = navCountsQuery.data?.leads ?? 0;
  const dealsCount = navCountsQuery.data?.deals ?? 0;
  const pendingTasksCount = navCountsQuery.data?.openTasks ?? 0;
  const dueRemindersCount = navCountsQuery.data?.dueReminders ?? 0;
  const quotationsCount = navCountsQuery.data?.quotations ?? 0;
  const invoicesCount = navCountsQuery.data?.invoices ?? 0;
  const collectionsCount = navCountsQuery.data?.collections ?? 0;

  const allNavGroups: NavGroup[] = [
    {
      label: t.app.groupMain,
      items: [
        {
          // The work of the day comes before the numbers of the month: a broker opens this
          // first, and the dashboard is what a manager reads after the calls are made.
          to: '/today',
          label: t.app.navToday,
          icon: TodayIcon,
          count: null,
          module: null,
        },
        {
          to: '/overview',
          label: t.app.navOverview,
          icon: OverviewIcon,
          count: null,
          module: null,
        },
        {
          to: '/reports',
          label: t.app.navReports,
          icon: ReportsIcon,
          count: null,
          module: 'reports',
        },
        {
          to: '/forecast',
          label: t.app.navForecast,
          icon: ForecastIcon,
          count: null,
          module: 'forecast',
        },
      ],
    },
    {
      label: t.app.groupSales,
      items: [
        {
          to: '/leads',
          label: t.app.navLeads,
          icon: LeadsIcon,
          count: leadsCount,
          module: 'leads',
        },
        {
          to: '/leads/dormant',
          label: t.app.navDormant,
          icon: DormantIcon,
          count: null,
          module: 'leads',
        },
        {
          to: '/deals',
          label: t.app.navDeals,
          icon: DealsIcon,
          count: dealsCount,
          module: 'deals',
        },
        {
          to: '/quotations',
          label: t.app.navQuotations,
          icon: QuotationsIcon,
          count: quotationsCount,
          module: 'quotations',
        },
        {
          to: '/invoices',
          label: t.app.navInvoices,
          icon: InvoicesIcon,
          count: invoicesCount,
          module: 'invoices',
        },
        {
          to: '/collections',
          label: t.app.navCollections,
          icon: CollectionsIcon,
          count: collectionsCount,
          module: 'collections',
        },
        {
          to: '/commissions',
          label: t.app.navCommissions,
          icon: CommissionsIcon,
          count: null,
        },
        {
          to: '/approvals',
          label: t.app.navApprovals,
          icon: CheckIcon,
          count: null,
        },
        {
          to: '/alerts',
          label: t.app.navAlerts,
          icon: AlertsIcon,
          count: attentionCount,
        },
        {
          to: '/automation',
          label: t.app.navAutomation,
          icon: AutomationIcon,
          count: null,
          module: 'automation',
        },
        {
          to: '/reminders',
          label: t.app.navReminders,
          icon: BellIcon,
          count: dueRemindersCount,
          module: null,
        },
        {
          to: '/activities',
          label: t.app.navActivities,
          icon: ActivitiesIcon,
          count: pendingTasksCount,
          module: null,
        },
        {
          to: '/calls',
          label: t.app.navCalls,
          icon: PhoneIcon,
          count: null,
          module: null,
        },
      ],
    },
    {
      label: t.app.groupInventory,
      items: [
        { to: '/inventory', label: t.app.navInventory, icon: InventoryIcon, count: null },
        {
          to: '/purchase-orders',
          label: t.app.navPurchaseOrders,
          icon: PurchaseOrderIcon,
          count: null,
        },
      ],
    },
    {
      label: t.app.groupRelations,
      items: [
        {
          to: '/contacts',
          label: t.app.navContacts,
          icon: ContactsIcon,
          count: null,
          module: null,
        },
        {
          to: '/companies',
          label: t.app.navCompanies,
          icon: CompaniesIcon,
          count: null,
          module: null,
        },
      ],
    },
    {
      label: t.app.groupRealEstate,
      items: [
        {
          to: '/projects',
          label: t.app.navProjects,
          icon: ProjectsIcon,
          count: null,
          module: 'projects',
        },
        { to: '/units', label: t.app.navUnits, icon: UnitsIcon, count: null, module: 'units' },
        {
          to: '/reservations',
          label: t.realEstate.navReservations,
          icon: HoldIcon,
          count: null,
          module: 'reservations',
        },
        {
          to: '/brokers',
          label: t.realEstate.navBrokers,
          icon: BrokerIcon,
          count: null,
          module: 'brokers',
        },
        {
          to: '/visits',
          label: t.realEstate.navVisits,
          icon: VisitIcon,
          count: null,
          module: 'visits',
        },
      ],
    },
    {
      label: t.app.groupAdmin,
      items: [
        { to: '/team', label: t.app.navTeam, icon: TeamIcon, count: null, module: null },
        {
          to: '/team/performance',
          label: t.performance.title,
          icon: PerformanceIcon,
          count: null,
          module: null,
        },
        {
          to: '/settings/fields',
          label: t.app.navCustomFields,
          icon: FieldsIcon,
          count: null,
          module: 'custom_fields',
        },
        {
          to: '/settings/distribution',
          label: t.app.navDistribution,
          icon: ShuffleIcon,
          count: null,
          module: null,
        },
        {
          to: '/settings/mail',
          label: t.mail.personal.title,
          icon: MailIcon,
          count: null,
          module: 'email',
        },
        {
          to: '/settings/reports',
          label: t.reportEmail.title,
          icon: MailIcon,
          count: null,
          module: null,
        },
        {
          to: '/settings/integrations',
          label: arIntegrations.navLabel,
          icon: IntegrationsIcon,
          count: null,
          module: null,
        },
        {
          to: '/settings/portals',
          label: t.portals.title,
          icon: SendIcon,
          count: null,
          module: null,
        },
        {
          to: '/accounting',
          label: t.app.navAccounting,
          icon: AccountingIcon,
          count: null,
        },
        {
          to: '/activity-log',
          label: t.app.navActivityLog,
          icon: ActivityLogIcon,
          count: null,
        },
        {
          to: '/settings/subscription',
          label: t.app.navSubscription,
          icon: SubscriptionIcon,
          count: null,
          module: null,
        },
        {
          to: '/settings',
          label: t.app.navSettings,
          icon: SettingsIcon,
          count: null,
          module: null,
        },
      ],
    },
  ];

  // Two filters, one list: the role's own set from `features/nav/roles.ts`, then the modules the
  // tenant bought. A screen that is not in the role's set is not drawn anywhere — rail, drawer
  // or tab bar — because all three read this one list.
  const visibleRoutes = navRouteSetFor(tenantRole);
  const navGroups = allNavGroups
    .map((group) => ({
      ...group,
      items: group.items.filter(
        (item) => visibleRoutes.has(item.to) && (!item.module || isEnabled(item.module))
      ),
    }))
    // A group whose every module is off, or whose every screen belongs to another desk, is not
    // a heading with nothing under it.
    .filter((group) => group.items.length > 0);

  // The quick-add button follows the screen: a lead on leads, a deal on deals, none on reports.
  function resolveQuickAdds(): { to: string; label: string }[] {
    if (readOnly) return [];
    const p = location.pathname;
    if (p === '/overview' || p === '/') {
      const both: { to: string; label: string }[] = [];
      if (isEnabled('leads')) both.push({ to: '/leads/new', label: t.overview.quickAddLead });
      if (isEnabled('deals')) both.push({ to: '/deals/new', label: t.overview.quickAddDeal });
      return both;
    }
    // The overview has no record list of its own, so the two adds live here. Every other
    // screen already carries its own add button in its header, and the rail used to print a
    // second one for the same action.
    return [];
  }

  const quickAdds = resolveQuickAdds();

  function resolvePageTitle(): string {
    const p = location.pathname;
    if (p.startsWith('/overview')) return t.overview.title;
    if (p.startsWith('/reports')) return t.reports.title;
    if (p.startsWith('/forecast')) return t.forecast.title;
    if (p.startsWith('/leads')) return t.leads.title;
    if (p.startsWith('/deals')) return t.deals.title;
    if (p.startsWith('/quotations')) return t.quotations.title;
    if (p.startsWith('/invoices')) return t.invoices.title;
    if (p.startsWith('/collections')) return t.collections.title;
    if (p.startsWith('/inventory')) return t.inventory.title;
    if (p.startsWith('/purchase-orders')) return t.purchaseOrders.title;
    if (p.startsWith('/accounting')) return t.accounting.title;
    if (p.startsWith('/automation')) return t.automation.title;
    if (p.startsWith('/contacts')) return t.contacts.title;
    if (p.startsWith('/companies')) return t.companies.title;
    if (p.startsWith('/activity-log')) return t.activityLog.title;
    if (p.startsWith('/projects')) return t.projects.title;
    if (p.startsWith('/units')) return t.units.title;
    if (p.startsWith('/reminders')) return t.reminders.title;
    if (p.startsWith('/activities')) return t.activities.title;
    if (p.startsWith('/team/performance')) return t.performance.title;
    if (p.startsWith('/team')) return t.team.title;
    if (p.startsWith('/settings/mail')) return t.mail.personal.title;
    if (p.startsWith('/settings/reports')) return t.reportEmail.title;
    if (p.startsWith('/settings/subscription')) return t.subscription.title;
    if (p.startsWith('/platform')) return t.platform.dashboardTitle;
    if (p.startsWith('/settings/fields')) return t.customFields.title;
    if (p.startsWith('/settings/distribution')) return t.distribution.title;
    if (p.startsWith('/settings')) return t.settings.title;
    if (p.startsWith('/calls')) return t.calls.sectionTitle;
    return t.app.title;
  }

  // The four screens a rep opens all day, in the order they open them; «المزيد» always closes
  // the row. A module the tenant does not have is skipped rather than shown dead.
  // «النهاردة» leads the row: it is the screen a broker opens before anything else, and a
  // screen that is only in the drawer is a screen that gets forgotten. The dashboard gives up
  // its thumb to it and stays one tap away in «المزيد».
  const phoneTabs = [
    '/today',
    '/leads',
    '/deals',
    '/invoices',
    '/overview',
    '/quotations',
    '/reports',
  ]
    .map((to) => navGroups.flatMap((group) => group.items).find((item) => item.to === to))
    .filter((item): item is NavItem => Boolean(item))
    .slice(0, 4)
    // A tab is a thumb wide, so the one screen with a sentence for a name gets a short one.
    .map((item) => ({
      ...item,
      tabLabel: item.to === '/deals' ? t.app.navDealsTab : item.label,
    }));

  return (
    <div className="flex min-h-dvh flex-col bg-[#F6F8FB] text-slate-900 md:flex-row">
      {/* The desktop rail. On a phone the drawer at the end of this file carries the same list. */}
      <aside
        className={`hidden shrink-0 flex-col border-slate-200/90 bg-white transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] md:sticky md:top-0 md:flex md:h-screen md:border-e ${
          collapsed ? 'md:w-16' : 'md:w-64'
        }`}
      >
        {/* Brand Row */}
        <div className="flex items-center justify-between px-3.5 h-15 border-b border-slate-100">
          <Link to="/overview" className="flex items-center gap-2.5 min-w-0 group">
            <img
              src={tenantLogoUrl ?? '/logo.png'}
              alt={t.app.title}
              className="h-8 w-8 shrink-0 rounded-lg object-cover border border-slate-200 shadow-2xs transition-transform duration-200 group-hover:scale-105"
            />
            {!collapsed ? (
              <div className="min-w-0">
                <p className="text-sm font-bold leading-tight text-slate-900 truncate">
                  {tenant?.name ?? t.app.title}
                </p>
                <p className="text-[11px] font-medium text-blue-600 truncate">{t.app.subtitle}</p>
              </div>
            ) : null}
          </Link>

          <button
            type="button"
            onClick={() => setCollapsed((prev) => !prev)}
            title={t.app.toggleSidebar}
            aria-label={t.app.toggleSidebar}
            className="hidden md:inline-flex h-7 w-7 items-center justify-center rounded-md border border-slate-200 text-slate-400 transition-all hover:bg-slate-100 hover:text-slate-700 active:scale-95 cursor-pointer"
          >
            <ChevronToggleIcon
              className={`h-3.5 w-3.5 transition-transform duration-300 ${
                collapsed ? 'rotate-180' : ''
              }`}
            />
          </button>
        </div>

        {/* Navigation Links */}
        <nav className="p-3 space-y-5 flex-1 overflow-y-auto">
          <NavList groups={navGroups} collapsed={collapsed} onNavigate={() => {}} />
        </nav>

        {/* User Footer */}
        <div className="p-3 border-t border-slate-100 bg-slate-50/50 space-y-2.5">
          {!collapsed ? (
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-medium text-slate-600 truncate">{myName}</p>
              {tenantRole ? <RoleBadge role={tenantRole} /> : null}
            </div>
          ) : null}
          <button
            type="button"
            onClick={() => void signOut()}
            title={t.app.signOut}
            className="flex w-full h-8 items-center justify-center gap-2 rounded-md border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-600 shadow-2xs transition-all hover:bg-rose-50 hover:border-rose-200 hover:text-rose-700 active:scale-[0.98] cursor-pointer"
          >
            <LogOutIcon className="h-3.5 w-3.5 shrink-0" />
            {!collapsed ? <span>{t.app.signOut}</span> : null}
          </button>
        </div>
      </aside>

      {/* Main Content Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* The phone's own bar: the screen's name, the bell, and the quick add when the screen
            has one. It sits under the notch rather than behind it. */}
        <div className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/95 pt-[env(safe-area-inset-top)] backdrop-blur-md md:hidden">
          <div className="flex h-14 items-center justify-between gap-3 px-4">
            <div className="flex min-w-0 items-center gap-2.5">
              <img
                src={tenantLogoUrl ?? '/logo.png'}
                alt={t.app.title}
                className="h-8 w-8 shrink-0 rounded-lg border border-slate-200 object-cover"
              />
              <div className="min-w-0">
                <p className="truncate text-sm font-bold leading-tight text-slate-900">
                  {resolvePageTitle()}
                </p>
                <p className="truncate text-[11px] font-medium text-blue-600">
                  {tenant?.name ?? t.app.subtitle}
                </p>
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <LanguageSwitch />
              <NotificationBell key={userId ?? 'anonymous'} userId={userId} />
              {quickAdds.slice(0, 1).map((action) => (
                <button
                  key={action.to}
                  type="button"
                  onClick={() => navigate(action.to)}
                  aria-label={action.label}
                  title={action.label}
                  className="inline-flex h-10 w-10 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-600 shadow-2xs transition-all hover:bg-slate-50 hover:text-slate-900 active:scale-95 cursor-pointer"
                >
                  <PlusIcon className="h-4 w-4" />
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* The desktop bar, unchanged. */}
        <header className="sticky top-0 z-30 h-15 border-b border-slate-200/80 bg-white/85 backdrop-blur-md px-4 sm:px-6 hidden md:flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="h-2 w-2 rounded-full bg-emerald-500 shrink-0" />
            <h1 className="text-sm sm:text-base font-bold text-slate-900 truncate">
              {resolvePageTitle()}
            </h1>
          </div>

          <div className="flex items-center gap-2">
            <LanguageSwitch />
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
            <p className="text-xs font-medium text-rose-700">{t.subscription.readOnlyBanner}</p>
            <Link
              to="/settings/subscription"
              className="text-xs font-semibold text-rose-700 underline underline-offset-2 hover:text-rose-800"
            >
              {t.app.navSubscription}
            </Link>
          </div>
        ) : isTrialEndingSoon(subscription?.effective_status, subscription?.days_left) ? (
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-200 bg-amber-50 px-4 py-2 sm:px-6">
            <p className="text-xs font-medium text-amber-800">
              {fillTemplate(t.subscription.trialLine, { days: subscription?.days_left ?? 0 })}
            </p>
            <Link
              to="/settings/subscription"
              className="text-xs font-semibold text-amber-800 underline underline-offset-2 hover:text-amber-900"
            >
              {t.app.navSubscription}
            </Link>
          </div>
        ) : null}

        <main
          key={location.pathname}
          className="animate-page-enter flex-1 p-4 pb-[calc(4.75rem+env(safe-area-inset-bottom))] sm:p-6 sm:pb-[calc(5.25rem+env(safe-area-inset-bottom))] max-w-7xl w-full mx-auto md:pb-6"
        >
          {children}
        </main>
      </div>

      {/* The phone's tab bar: four places a thumb reaches, and the drawer for everything else.
          The padding is the home bar's, so no tab is ever under it. */}
      <nav
        aria-label={t.app.primaryNav}
        className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md md:hidden"
      >
        <ul className="flex items-stretch">
          {phoneTabs.map((item) => {
            const Icon = item.icon;
            const active = isNavActive(location.pathname, item.to);
            return (
              <li key={item.to} className="flex-1">
                <Link
                  to={item.to}
                  aria-current={active ? 'page' : undefined}
                  className={`flex h-14 flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors ${
                    active ? 'text-blue-700' : 'text-slate-500'
                  }`}
                >
                  <span className="relative">
                    <Icon className="h-5 w-5" />
                    {item.count !== null && item.count > 0 ? (
                      <span className="absolute -top-1.5 -end-2 rounded-full bg-rose-600 px-1 text-[9px] font-bold text-white tabular-nums">
                        {item.count}
                      </span>
                    ) : null}
                  </span>
                  <span className="max-w-full truncate px-1">{item.tabLabel}</span>
                </Link>
              </li>
            );
          })}
          <li className="flex-1">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label={t.app.openMenu}
              aria-expanded={mobileOpen}
              className="flex h-14 w-full flex-col items-center justify-center gap-1 text-[11px] font-medium text-slate-500 transition-colors hover:text-slate-900 cursor-pointer"
            >
              <MenuIcon className="h-5 w-5" />
              <span>{t.app.more}</span>
            </button>
          </li>
        </ul>
      </nav>

      {/* The drawer: every screen, grouped as on the rail, over the page it came from. */}
      {mobileOpen ? (
        <div className="fixed inset-0 z-50 md:hidden">
          <div
            className="absolute inset-0 bg-slate-900/40 backdrop-blur-[2px]"
            onMouseDown={() => setMobileOpen(false)}
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-label={t.app.openMenu}
            className="absolute inset-y-0 start-0 flex w-[86%] max-w-xs flex-col bg-white pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] shadow-2xl"
          >
            <div className="flex h-14 items-center justify-between gap-2 border-b border-slate-100 px-3.5">
              <Link
                to="/overview"
                onClick={() => setMobileOpen(false)}
                className="flex min-w-0 items-center gap-2.5"
              >
                <img
                  src={tenantLogoUrl ?? '/logo.png'}
                  alt={t.app.title}
                  className="h-8 w-8 shrink-0 rounded-lg border border-slate-200 object-cover"
                />
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold text-slate-900">
                    {tenant?.name ?? t.app.title}
                  </p>
                  <p className="truncate text-[11px] font-medium text-blue-600">{t.app.subtitle}</p>
                </div>
              </Link>
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                aria-label={t.app.closeMenu}
                className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-md text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
              >
                <CloseIcon className="h-4 w-4" />
              </button>
            </div>
            <nav className="flex-1 space-y-5 overflow-y-auto p-3">
              <NavList
                groups={navGroups}
                collapsed={false}
                onNavigate={() => setMobileOpen(false)}
              />
            </nav>
            <div className="space-y-2.5 border-t border-slate-100 bg-slate-50/60 p-3">
              <div className="flex items-center justify-between gap-2">
                <p className="truncate text-xs font-medium text-slate-600">{myName}</p>
                {tenantRole ? <RoleBadge role={tenantRole} /> : null}
              </div>
              <button
                type="button"
                onClick={() => void signOut()}
                className="flex h-11 w-full items-center justify-center gap-2 rounded-md border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-600 shadow-2xs transition-all hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700 active:scale-[0.98] cursor-pointer"
              >
                <LogOutIcon className="h-3.5 w-3.5 shrink-0" />
                <span>{t.app.signOut}</span>
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
