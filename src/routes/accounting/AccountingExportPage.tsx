import { useMemo, useState } from 'react';
import { ar } from '../../i18n/ar';
import { fillTemplate } from '../../lib/template';
import { formatCairoDate, formatMoneyEGP } from '../../lib/format';
import { isPermissionError, mapErrorToArabic } from '../../lib/errors';
import { useNow } from '../../features/reminders/useNow';
import {
  RANGE_PRESETS,
  cairoDayStartIso,
  resolveRange,
  type RangePreset,
} from '../../features/reports/range';
import { buildExport } from '../../features/accounting/build';
import { downloadBlob, tableToCsvBlob, tablesToWorkbook } from '../../features/accounting/files';
import { useExportDataQuery } from '../../features/accounting/queries';
import {
  EXPORT_SECTIONS,
  type ExportFormat,
  type ExportSection,
} from '../../features/accounting/types';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { useToast } from '../../components/ui/useToast';
import {
  EmptyState,
  ErrorState,
  LoadingState,
  NoPermissionState,
} from '../../components/ui/StateView';

const FORMATS: readonly ExportFormat[] = ['xlsx', 'csv'];

const DEFAULT_SECTIONS: Record<ExportSection, boolean> = {
  invoices: true,
  collections: true,
  customers: false,
};

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => {
    window.setTimeout(resolve, ms);
  });
}

export function AccountingExportPage({ tenantRole }: { tenantRole: string | null }) {
  const now = useNow(60_000);
  const { notify } = useToast();
  const canExport = tenantRole === 'owner' || tenantRole === 'admin';

  const [preset, setPreset] = useState<RangePreset>('this_month');
  const [customFrom, setCustomFrom] = useState('');
  const [customTo, setCustomTo] = useState('');
  const [sections, setSections] = useState<Record<ExportSection, boolean>>(DEFAULT_SECTIONS);
  const [format, setFormat] = useState<ExportFormat>('xlsx');
  const [isBuilding, setIsBuilding] = useState(false);
  const [downloadError, setDownloadError] = useState<string | null>(null);

  const bounds = useMemo(
    () => resolveRange(preset, now, { from: customFrom, to: customTo }),
    [preset, now, customFrom, customTo]
  );

  const dataQuery = useExportDataQuery(bounds, canExport);

  const build = useMemo(
    () => (dataQuery.data ? buildExport(dataQuery.data, bounds) : null),
    [dataQuery.data, bounds]
  );

  if (!canExport) return <NoPermissionState />;
  if (dataQuery.isLoading) return <LoadingState />;
  if (dataQuery.error) {
    if (isPermissionError(dataQuery.error)) return <NoPermissionState />;
    return (
      <ErrorState
        message={mapErrorToArabic(dataQuery.error)}
        onRetry={() => {
          void dataQuery.refetch();
        }}
      />
    );
  }

  const summary = build?.summary ?? null;
  const chosen = EXPORT_SECTIONS.filter((section) => sections[section]);
  const nothingToExport = (summary?.invoiceCount ?? 0) === 0 && (summary?.receiptCount ?? 0) === 0;
  const blocked = !build || build.failedCheck !== null || chosen.length === 0 || nothingToExport;

  async function handleDownload() {
    if (!build || build.failedCheck !== null || chosen.length === 0) return;
    setIsBuilding(true);
    setDownloadError(null);
    try {
      if (format === 'xlsx') {
        const workbook = await tablesToWorkbook(chosen.map((section) => build.tables[section]));
        downloadBlob(
          workbook,
          `${fillTemplate(ar.accounting.fileNames.workbook, {
            from: bounds.fromKey,
            to: bounds.toKey,
          })}.xlsx`
        );
      } else {
        for (const section of chosen) {
          const table = build.tables[section];
          downloadBlob(tableToCsvBlob(table), `${table.fileNameBase}.csv`);
          // A beat between files so a browser does not drop the second download.
          await wait(250);
        }
      }
      notify(ar.accounting.downloaded);
    } catch {
      setDownloadError(ar.accounting.downloadFailed);
    } finally {
      setIsBuilding(false);
    }
  }

  return (
    <section className="space-y-5">
      <div>
        <h2 className="text-lg font-bold text-slate-900">{ar.accounting.title}</h2>
        <p className="text-xs text-slate-500">{ar.accounting.subtitle}</p>
      </div>

      <div className="crm-card rounded-xl p-3.5 sm:p-4 space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-semibold text-slate-500">{ar.accounting.rangeLabel}</span>
          <div className="flex flex-wrap gap-1.5">
            {RANGE_PRESETS.map((key) => {
              const active = key === preset;
              return (
                <button
                  key={key}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setPreset(key)}
                  className={`h-8 rounded-md border px-2.5 text-[11px] font-semibold transition-all active:scale-95 cursor-pointer ${
                    active
                      ? 'border-blue-200 bg-blue-50 text-blue-700 shadow-2xs'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  {ar.reports.presets[key]}
                </button>
              );
            })}
          </div>
        </div>

        {preset === 'custom' ? (
          <div className="grid max-w-sm grid-cols-2 gap-2">
            <Input
              label={ar.accounting.customFrom}
              name="accounting-from"
              type="date"
              dir="ltr"
              value={customFrom}
              max={customTo || undefined}
              onChange={(event) => setCustomFrom(event.target.value)}
            />
            <Input
              label={ar.accounting.customTo}
              name="accounting-to"
              type="date"
              dir="ltr"
              value={customTo}
              min={customFrom || undefined}
              onChange={(event) => setCustomTo(event.target.value)}
            />
          </div>
        ) : null}

        <p className="text-[11px] text-slate-400">
          {fillTemplate(ar.accounting.rangeSummary, {
            from: formatCairoDate(bounds.fromIso),
            to: formatCairoDate(cairoDayStartIso(bounds.toKey)),
            days: bounds.days,
          })}
          {' — '}
          {ar.accounting.rangeHint}
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="crm-card rounded-xl p-4 space-y-2">
          <h3 className="text-sm font-bold text-slate-900">{ar.accounting.sectionsTitle}</h3>
          {EXPORT_SECTIONS.map((section) => (
            <label
              key={section}
              className="flex items-start gap-2.5 rounded-lg border border-slate-100 p-2.5 hover:bg-slate-50"
            >
              <input
                type="checkbox"
                name={`section-${section}`}
                checked={sections[section]}
                onChange={(event) =>
                  setSections((current) => ({ ...current, [section]: event.target.checked }))
                }
                className="mt-0.5 h-4 w-4 shrink-0 accent-blue-600"
              />
              <span className="min-w-0">
                <span className="block text-xs font-semibold text-slate-800">
                  {ar.accounting.sections[section]}
                </span>
                <span className="block text-[11px] leading-relaxed text-slate-500">
                  {ar.accounting.sectionsHint[section]}
                </span>
              </span>
            </label>
          ))}
        </div>

        <div className="crm-card rounded-xl p-4 space-y-2">
          <h3 className="text-sm font-bold text-slate-900">{ar.accounting.formatTitle}</h3>
          <div className="flex flex-wrap gap-1.5">
            {FORMATS.map((key) => {
              const active = key === format;
              return (
                <button
                  key={key}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setFormat(key)}
                  className={`h-8 rounded-md border px-3 text-[11px] font-semibold transition-all active:scale-95 cursor-pointer ${
                    active
                      ? 'border-blue-200 bg-blue-50 text-blue-700 shadow-2xs'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  {ar.accounting.formats[key]}
                </button>
              );
            })}
          </div>
          <p className="text-[11px] leading-relaxed text-slate-500">
            {ar.accounting.formatHint[format]}
          </p>
          <ul className="space-y-1 pt-1 text-[11px] leading-relaxed text-slate-400">
            <li>{ar.accounting.noteTotalRow}</li>
            <li>{ar.accounting.noteTax}</li>
            <li>{ar.accounting.noteReceipts}</li>
          </ul>
        </div>
      </div>

      {nothingToExport ? (
        <EmptyState message={ar.accounting.empty} />
      ) : summary && build ? (
        <div className="crm-card rounded-xl p-4 space-y-3" data-testid="accounting-summary">
          <div className="flex items-start justify-between gap-3">
            <h3 className="text-sm font-bold text-slate-900">{ar.accounting.summaryTitle}</h3>
            <span className="shrink-0 rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-semibold text-slate-600">
              {fillTemplate(ar.accounting.summaryRange, {
                from: summary.fromKey,
                to: summary.toKey,
              })}
            </span>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="rounded-lg border border-slate-100 bg-slate-50/60 p-3">
              <p className="text-[11px] font-semibold text-slate-500">
                {ar.accounting.sections.invoices}
              </p>
              <p className="text-sm font-bold text-slate-900">
                {fillTemplate(ar.accounting.summaryInvoices, {
                  count: summary.invoiceCount,
                  total: formatMoneyEGP(summary.invoiceTotalMinor),
                })}
              </p>
              <p className="text-[11px] leading-relaxed text-slate-500">
                {fillTemplate(ar.accounting.summaryInvoicesHint, {
                  lines: summary.lineCount,
                  drafts: summary.draftCount,
                  noLines: summary.invoicesWithoutLines,
                })}
              </p>
              <p className="text-[11px] leading-relaxed text-slate-500">
                {fillTemplate(ar.accounting.summaryTax, {
                  vat: formatMoneyEGP(summary.vatTotalMinor),
                  discount: formatMoneyEGP(summary.discountTotalMinor),
                })}
              </p>
            </div>

            <div className="rounded-lg border border-slate-100 bg-slate-50/60 p-3">
              <p className="text-[11px] font-semibold text-slate-500">
                {ar.accounting.sections.collections}
              </p>
              <p className="text-sm font-bold text-slate-900">
                {fillTemplate(ar.accounting.summaryReceipts, {
                  count: summary.receiptCount,
                  total: formatMoneyEGP(summary.receiptTotalMinor),
                })}
              </p>
              <p className="text-[11px] leading-relaxed text-slate-500">
                {ar.accounting.summaryReceiptsHint}
              </p>
            </div>

            <div className="rounded-lg border border-slate-100 bg-slate-50/60 p-3">
              <p className="text-[11px] font-semibold text-slate-500">
                {ar.accounting.sections.customers}
              </p>
              <p className="text-sm font-bold text-slate-900">
                {fillTemplate(ar.accounting.summaryCustomers, { count: summary.customerCount })}
              </p>
              <p className="text-[11px] leading-relaxed text-slate-500">
                {fillTemplate(ar.accounting.summaryPaidInFile, {
                  paid: formatMoneyEGP(summary.paidInFileMinor),
                })}
              </p>
            </div>
          </div>

          {build.failedCheck ? (
            <p className="rounded-lg border border-rose-200 bg-rose-50 p-2.5 text-xs font-medium text-rose-700">
              {fillTemplate(ar.accounting.checksFailed, {
                reason: ar.accounting.checks[build.failedCheck.key],
              })}
            </p>
          ) : (
            <p className="rounded-lg border border-emerald-200 bg-emerald-50 p-2.5 text-xs font-medium text-emerald-700">
              {fillTemplate(ar.accounting.checksOk, { count: build.checks.length })}
            </p>
          )}

          {downloadError ? (
            <p className="text-xs font-medium text-rose-600">{downloadError}</p>
          ) : null}

          <div className="flex flex-wrap items-center gap-2">
            <Button onClick={() => void handleDownload()} disabled={blocked || isBuilding}>
              {isBuilding ? ar.accounting.preparing : ar.accounting.download}
            </Button>
            {chosen.length === 0 ? (
              <span className="text-[11px] text-slate-400">{ar.accounting.selectSection}</span>
            ) : null}
          </div>
        </div>
      ) : null}
    </section>
  );
}
