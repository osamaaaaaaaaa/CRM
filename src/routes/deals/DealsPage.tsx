import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ar } from '../../i18n/ar';
import { isPermissionError, mapErrorToArabic } from '../../lib/errors';
import { formatCairoDate, formatMoneyEGP } from '../../lib/format';
import { PRIORITY_OPTIONS } from '../../lib/options';
import { useDealsQuery, useStagesQuery } from '../../features/deals/queries';
import { useUpdateDealMutation } from '../../features/deals/mutations';
import { useCompaniesQuery } from '../../features/companies/queries';
import { useContactsQuery } from '../../features/contacts/queries';
import {
  getStageBorderAccentClass,
  getStageDotClass,
  PriorityBadge,
} from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { AnimatedCurrency } from '../../components/ui/Motion';
import { SearchableSelect } from '../../components/ui/SearchableSelect';
import { useToast } from '../../components/ui/useToast';
import { EditIcon, PlusIcon, SearchIcon, SettingsIcon } from '../../components/ui/Icons';
import {
  EmptyState,
  ErrorState,
  LoadingState,
  NoPermissionState,
} from '../../components/ui/StateView';

export function DealsPage() {
  const navigate = useNavigate();
  const { notify } = useToast();
  const stagesQuery = useStagesQuery();
  const dealsQuery = useDealsQuery();
  const companiesQuery = useCompaniesQuery();
  const contactsQuery = useContactsQuery();
  const updateDeal = useUpdateDealMutation();

  const [viewMode, setViewMode] = useState<'board' | 'table'>('board');
  const [search, setSearch] = useState('');
  const [stageFilter, setStageFilter] = useState('');
  const [priorityFilter, setPriorityFilter] = useState('');

  const stages = useMemo(() => stagesQuery.data ?? [], [stagesQuery.data]);
  const deals = useMemo(() => dealsQuery.data ?? [], [dealsQuery.data]);

  const companyById = useMemo(
    () => new Map((companiesQuery.data ?? []).map((c) => [c.id, c])),
    [companiesQuery.data]
  );
  const contactById = useMemo(
    () => new Map((contactsQuery.data ?? []).map((c) => [c.id, c])),
    [contactsQuery.data]
  );
  const stageById = useMemo(() => new Map(stages.map((s) => [s.id, s])), [stages]);

  const stageOptions = useMemo(
    () =>
      stages.map((s) => ({
        value: s.id,
        label: s.name,
        sublabel: `${s.probability}%`,
        dotClass: getStageDotClass(s.color),
      })),
    [stages]
  );

  const filteredDeals = useMemo(() => {
    const q = search.trim().toLowerCase();
    return deals.filter((deal) => {
      if (stageFilter && deal.stage_id !== stageFilter) return false;
      if (priorityFilter && deal.priority !== priorityFilter) return false;
      if (!q) return true;
      const compName = deal.company_id ? (companyById.get(deal.company_id)?.name ?? '') : '';
      const contName = deal.contact_id ? (contactById.get(deal.contact_id)?.name ?? '') : '';
      return (
        deal.title.toLowerCase().includes(q) ||
        compName.toLowerCase().includes(q) ||
        contName.toLowerCase().includes(q)
      );
    });
  }, [deals, search, stageFilter, priorityFilter, companyById, contactById]);

  if (stagesQuery.isLoading || dealsQuery.isLoading) return <LoadingState />;

  const err = stagesQuery.error ?? dealsQuery.error;
  if (err) {
    if (isPermissionError(err)) return <NoPermissionState />;
    return (
      <ErrorState
        message={mapErrorToArabic(err)}
        onRetry={() => {
          void stagesQuery.refetch();
          void dealsQuery.refetch();
        }}
      />
    );
  }

  let openMinor = 0;
  let weightedMinor = 0;
  let wonMinor = 0;
  let lostMinor = 0;

  for (const deal of deals) {
    const st = stageById.get(deal.stage_id);
    if (st?.is_won) {
      wonMinor += deal.amount_minor;
    } else if (st?.is_lost) {
      lostMinor += deal.amount_minor;
    } else {
      openMinor += deal.amount_minor;
      weightedMinor += Math.round((deal.amount_minor * (st?.probability ?? 0)) / 100);
    }
  }

  return (
    <section className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900">{ar.deals.title}</h2>
          <p className="text-xs text-slate-500">{ar.deals.subtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 text-xs shadow-2xs">
            <button
              type="button"
              onClick={() => setViewMode('board')}
              className={`h-7 rounded-md px-3 transition-all cursor-pointer ${
                viewMode === 'board'
                  ? 'bg-indigo-600 text-white font-semibold shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {ar.deals.viewBoard}
            </button>
            <button
              type="button"
              onClick={() => setViewMode('table')}
              className={`h-7 rounded-md px-3 transition-all cursor-pointer ${
                viewMode === 'table'
                  ? 'bg-indigo-600 text-white font-semibold shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {ar.deals.viewTable}
            </button>
          </div>

          <Button variant="secondary" size="sm" onClick={() => navigate('/deals/stages')}>
            <SettingsIcon className="h-3.5 w-3.5" />
            {ar.deals.manageStagesButton}
          </Button>
          <Button size="sm" onClick={() => navigate('/deals/new')}>
            <PlusIcon />
            {ar.deals.addButton}
          </Button>
        </div>
      </div>

      {/* Animated Financial KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
        <div className="crm-card crm-card-hover animate-card-rise stagger-1 rounded-xl border-t-3 border-t-indigo-600 p-4 space-y-1">
          <p className="text-xs font-medium text-slate-500">{ar.deals.kpiOpenTotal}</p>
          <p className="text-xl font-bold text-slate-900">
            <AnimatedCurrency amountMinor={openMinor} />
          </p>
        </div>
        <div className="crm-card crm-card-hover animate-card-rise stagger-2 rounded-xl border-t-3 border-t-violet-500 p-4 space-y-1">
          <p className="text-xs font-medium text-slate-500">{ar.deals.kpiWeightedTotal}</p>
          <p className="text-xl font-bold text-violet-600">
            <AnimatedCurrency amountMinor={weightedMinor} />
          </p>
        </div>
        <div className="crm-card crm-card-hover animate-card-rise stagger-3 rounded-xl border-t-3 border-t-emerald-500 p-4 space-y-1">
          <p className="text-xs font-medium text-slate-500">{ar.deals.kpiWonTotal}</p>
          <p className="text-xl font-bold text-emerald-600">
            <AnimatedCurrency amountMinor={wonMinor} />
          </p>
        </div>
        <div className="crm-card crm-card-hover animate-card-rise stagger-4 rounded-xl border-t-3 border-t-rose-500 p-4 space-y-1">
          <p className="text-xs font-medium text-slate-500">{ar.deals.kpiLostTotal}</p>
          <p className="text-xl font-bold text-rose-600">
            <AnimatedCurrency amountMinor={lostMinor} />
          </p>
        </div>
      </div>

      {/* Filters */}
      {deals.length > 0 ? (
        <div className="crm-card grid grid-cols-1 sm:grid-cols-3 gap-2.5 rounded-xl p-3">
          <div className="relative">
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={ar.deals.searchPlaceholder}
              className="h-8 w-full rounded-md border border-slate-200 bg-slate-50/70 ps-8 pe-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white focus:outline-none"
            />
            <SearchIcon className="pointer-events-none absolute start-2.5 top-2 h-4 w-4 text-slate-400" />
          </div>
          <SearchableSelect
            size="sm"
            value={stageFilter}
            onChange={setStageFilter}
            options={[{ value: '', label: ar.common.all }, ...stageOptions]}
            placeholder={ar.deals.filterStagePlaceholder}
          />
          <SearchableSelect
            size="sm"
            value={priorityFilter}
            onChange={setPriorityFilter}
            options={[{ value: '', label: ar.common.all }, ...PRIORITY_OPTIONS]}
            placeholder={ar.deals.filterPriorityPlaceholder}
          />
        </div>
      ) : null}

      {deals.length === 0 ? (
        <EmptyState
          message={ar.deals.empty}
          actionLabel={ar.deals.addButton}
          onAction={() => navigate('/deals/new')}
        />
      ) : viewMode === 'board' ? (
        /* Daylight Tactile Stage Columns */
        <div className="flex gap-4 overflow-x-auto min-h-[420px] pb-32">
          {stages
            .filter((s) => !stageFilter || s.id === stageFilter)
            .map((stage, idx) => {
              const colDeals = filteredDeals.filter((d) => d.stage_id === stage.id);
              const colTotal = colDeals.reduce((acc, d) => acc + d.amount_minor, 0);

              return (
                <div
                  key={stage.id}
                  className={`animate-card-rise stagger-${Math.min(idx + 1, 6)} w-74 shrink-0 rounded-xl border border-slate-200/90 border-t-3 ${getStageBorderAccentClass(
                    stage.color
                  )} bg-slate-100/70 p-3 flex flex-col gap-3`}
                >
                  <div className="rounded-lg bg-white border border-slate-200/80 p-3 shadow-2xs space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="flex items-center gap-2 text-xs font-bold text-slate-800">
                        <span
                          className={`h-2.5 w-2.5 rounded-full ${getStageDotClass(stage.color)}`}
                        />
                        {stage.name}
                      </span>
                      <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600 tabular-nums">
                        {colDeals.length}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-slate-500">
                      <span className="font-bold text-slate-900 tabular-nums">
                        {formatMoneyEGP(colTotal)}
                      </span>
                      <span className="tabular-nums">
                        {ar.deals.probabilityPrefix}: {stage.probability}%
                      </span>
                    </div>
                  </div>

                  <div className="space-y-2.5 flex-1">
                    {colDeals.map((deal) => {
                      const company = deal.company_id ? companyById.get(deal.company_id) : null;
                      const contact = deal.contact_id ? contactById.get(deal.contact_id) : null;

                      return (
                        <div
                          key={deal.id}
                          className="crm-card crm-card-hover rounded-lg p-3.5 space-y-2.5"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <Link
                              to={`/deals/${deal.id}`}
                              className="text-xs font-bold text-slate-900 hover:text-indigo-600 leading-snug transition-colors"
                            >
                              {deal.title}
                            </Link>
                            <PriorityBadge priority={deal.priority} />
                          </div>

                          {company || contact ? (
                            <p className="text-[11px] font-medium text-slate-500 truncate">
                              {[company?.name, contact?.name].filter(Boolean).join(' • ')}
                            </p>
                          ) : null}

                          <div className="flex items-center justify-between text-xs pt-2 border-t border-slate-100">
                            <span className="font-bold text-indigo-600 tabular-nums whitespace-nowrap">
                              {formatMoneyEGP(deal.amount_minor)}
                            </span>
                            {deal.expected_close_date ? (
                              <span className="text-[11px] text-slate-400">
                                {formatCairoDate(deal.expected_close_date)}
                              </span>
                            ) : null}
                          </div>

                          <SearchableSelect
                            size="sm"
                            value={deal.stage_id}
                            options={stageOptions}
                            onChange={(nextStageId) => {
                              updateDeal.mutate({
                                id: deal.id,
                                patch: { stage_id: nextStageId },
                              });
                              notify(ar.common.toastStageMoved);
                            }}
                          />
                        </div>
                      );
                    })}
                  </div>

                  <button
                    type="button"
                    onClick={() => navigate(`/deals/new?stageId=${stage.id}`)}
                    className="flex h-8 w-full items-center justify-center gap-1.5 rounded-lg border border-dashed border-slate-300 bg-white/60 text-xs font-medium text-slate-500 transition-all hover:border-indigo-400 hover:bg-white hover:text-indigo-600 active:scale-[0.98] cursor-pointer"
                  >
                    <PlusIcon />
                    <span>{ar.deals.addButton}</span>
                  </button>
                </div>
              );
            })}
        </div>
      ) : (
        /* Daylight Table View */
        <div className="crm-card animate-card-rise overflow-x-auto rounded-xl">
          <table className="w-full text-sm text-start">
            <thead className="border-b border-slate-200 bg-slate-50/70 text-xs text-slate-500">
              <tr>
                <th className="px-4 py-3 font-semibold text-start">{ar.deals.titleLabel}</th>
                <th className="px-4 py-3 font-semibold text-start">{ar.deals.companyLabel}</th>
                <th className="px-4 py-3 font-semibold text-start">{ar.deals.stageLabel}</th>
                <th className="px-4 py-3 font-semibold text-start">{ar.deals.amountLabel}</th>
                <th className="px-4 py-3 font-semibold text-start">{ar.deals.priorityLabel}</th>
                <th className="px-4 py-3 font-semibold text-start">
                  {ar.deals.expectedCloseLabel}
                </th>
                <th className="px-4 py-3 font-semibold text-end">{ar.common.actions}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredDeals.map((deal) => {
                const company = deal.company_id ? companyById.get(deal.company_id) : null;
                const contact = deal.contact_id ? contactById.get(deal.contact_id) : null;

                return (
                  <tr key={deal.id} className="transition-colors hover:bg-indigo-50/35">
                    <td className="px-4 py-3 font-semibold text-slate-900">
                      <Link to={`/deals/${deal.id}`} className="hover:text-indigo-600">
                        {deal.title}
                      </Link>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      {[company?.name, contact?.name].filter(Boolean).join(' • ') || '—'}
                    </td>
                    <td className="px-4 py-3 min-w-[175px]">
                      <SearchableSelect
                        size="sm"
                        value={deal.stage_id}
                        options={stageOptions}
                        onChange={(nextStageId) => {
                          updateDeal.mutate({
                            id: deal.id,
                            patch: { stage_id: nextStageId },
                          });
                          notify(ar.common.toastStageMoved);
                        }}
                      />
                    </td>
                    <td className="px-4 py-3 text-xs font-bold text-indigo-600 tabular-nums whitespace-nowrap">
                      {formatMoneyEGP(deal.amount_minor)}
                    </td>
                    <td className="px-4 py-3">
                      <PriorityBadge priority={deal.priority} />
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-500 whitespace-nowrap">
                      {formatCairoDate(deal.expected_close_date)}
                    </td>
                    <td className="px-4 py-3 text-end">
                      <Link
                        to={`/deals/${deal.id}/edit`}
                        title={ar.common.edit}
                        className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-500 hover:border-slate-300 hover:text-slate-900"
                      >
                        <EditIcon />
                      </Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
