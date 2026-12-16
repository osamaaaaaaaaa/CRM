import { ar } from '../../i18n/ar';
import { formatMoneyEGP } from '../../lib/format';
import { AnimatedCurrency } from '../ui/Motion';
import { CheckIcon, ClockIcon, SparkleIcon } from '../ui/Icons';

/**
 * The hero visual: a real slice of the product, drawn in markup instead of a screenshot, so it
 * stays sharp at any width, loads with no image request and can never drift out of date. The
 * numbers are sample data from a demo workspace, not a claim about any customer.
 */
const KPIS = [
  { label: ar.landing.preview.kpiOpen, amountMinor: 48250000, tone: 'text-slate-900' },
  { label: ar.landing.preview.kpiWeighted, amountMinor: 29100000, tone: 'text-blue-700' },
  { label: ar.landing.preview.kpiCollected, amountMinor: 16840000, tone: 'text-emerald-700' },
] as const;

const COLUMN_TONES = ['bg-sky-500', 'bg-teal-500', 'bg-violet-500', 'bg-amber-500'] as const;

const DEALS = [
  { name: ar.landing.preview.dealNames[0], amountMinor: 18500000, fill: 72 },
  { name: ar.landing.preview.dealNames[1], amountMinor: 9600000, fill: 48 },
  { name: ar.landing.preview.dealNames[2], amountMinor: 12400000, fill: 61 },
  { name: ar.landing.preview.dealNames[3], amountMinor: 7750000, fill: 34 },
];

export function ProductWindow() {
  const preview = ar.landing.preview;

  return (
    <div className="relative" role="img" aria-label={ar.landing.hero.visualLabel}>
      <div
        aria-hidden="true"
        className="absolute -inset-8 rounded-[2.5rem] bg-[radial-gradient(60%_60%_at_70%_20%,rgba(52,211,153,0.18),transparent_70%),radial-gradient(60%_60%_at_20%_80%,rgba(21,93,252,0.28),transparent_70%)] blur-2xl"
      />

      <div className="relative overflow-hidden rounded-2xl border border-white/20 bg-white shadow-[0_50px_100px_-40px_rgba(2,6,23,0.85)]">
        <div className="flex items-center gap-1.5 border-b border-slate-200 bg-slate-50 px-3 py-2.5">
          <span className="h-2 w-2 rounded-full bg-rose-300" />
          <span className="h-2 w-2 rounded-full bg-amber-300" />
          <span className="h-2 w-2 rounded-full bg-emerald-300" />
          <p className="mx-auto truncate text-[10px] font-medium text-slate-400">
            {preview.windowTitle}
          </p>
        </div>

        <div className="bg-[#F6F8FB] p-3 pb-5 sm:p-4 sm:pb-6">
          <div className="grid grid-cols-3 gap-2">
            {KPIS.map((kpi) => (
              <div
                key={kpi.label}
                className="rounded-lg border border-slate-200 bg-white p-2 shadow-2xs sm:p-2.5"
              >
                <p className="truncate text-[9px] font-medium text-slate-500 sm:text-[10px]">
                  {kpi.label}
                </p>
                <p className={`mt-1 text-xs font-bold sm:text-base ${kpi.tone}`}>
                  <AnimatedCurrency amountMinor={kpi.amountMinor} />
                </p>
              </div>
            ))}
          </div>

          <div className="mt-3 rounded-lg border border-slate-200 bg-white p-2.5 sm:p-3">
            <div className="mb-2 flex items-center justify-between">
              <p className="text-[10px] font-bold text-slate-700 sm:text-[11px]">
                {preview.pipelineTitle}
              </p>
              <span className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[9px] font-medium text-slate-500">
                4
              </span>
            </div>

            <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4 sm:gap-2">
              {preview.stageLabels.map((stage, index) => {
                const deal = DEALS[index];
                return (
                  <div key={stage} className="rounded-md bg-slate-50/80 p-1.5">
                    <div className="mb-1.5 flex items-center gap-1">
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${COLUMN_TONES[index] ?? 'bg-blue-500'}`}
                      />
                      <p className="truncate text-[9px] font-semibold text-slate-600">{stage}</p>
                    </div>
                    {deal ? (
                      <div className="rounded-md border border-slate-200 bg-white p-1.5 shadow-2xs">
                        <p className="truncate text-[9px] font-semibold text-slate-700">
                          {deal.name}
                        </p>
                        <p className="mt-0.5 truncate text-[9px] font-bold tabular-nums text-blue-700">
                          {formatMoneyEGP(deal.amountMinor)}
                        </p>
                        <div className="mt-1 h-1 overflow-hidden rounded-full bg-slate-100">
                          <div
                            className="h-full rounded-full bg-blue-500"
                            style={{ width: `${deal.fill}%` }}
                          />
                        </div>
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* The call reading, floating off the bottom-start corner: the feature a visitor has not
          seen in a CRM before, so it is the one worth putting in the hero. */}
      <div className="absolute -bottom-28 end-0 hidden w-60 rotate-[1.2deg] rounded-xl border border-slate-200 bg-white p-3 shadow-2xl md:block lg:-end-10 lg:w-64">
        <div className="flex items-center justify-between gap-2">
          <span className="flex items-center gap-1 text-[10px] font-bold text-slate-800">
            <SparkleIcon className="h-3 w-3 text-violet-500" />
            {preview.callTitle}
          </span>
          <span className="rounded border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 text-[9px] font-medium text-emerald-700">
            {preview.callTone}
          </span>
        </div>
        <p className="mt-2 border-s-2 border-slate-200 ps-2 text-[10px] leading-relaxed text-slate-600">
          {preview.callQuote}
        </p>
        <div className="mt-2 flex items-center justify-between text-[9px] font-medium text-slate-500">
          <span>{preview.callIntent}</span>
          <span className="tabular-nums text-slate-700">{ar.landing.visuals.intentValue}</span>
        </div>
        <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-100">
          <div
            className="h-full rounded-full bg-emerald-500"
            style={{ width: `${ar.landing.visuals.intentValue}%` }}
          />
        </div>
        <p className="mt-2 text-[9px] leading-relaxed text-slate-500">{preview.callNext}</p>
      </div>

      <div className="absolute -top-5 start-5 hidden flex-col items-start gap-2 md:flex">
        <span className="flex items-center gap-1.5 rounded-full border border-emerald-200 bg-white px-2.5 py-1 text-[10px] font-semibold text-emerald-700 shadow-lg">
          <span className="flex h-4 w-4 items-center justify-center rounded-full bg-emerald-100">
            <CheckIcon className="h-2.5 w-2.5" />
          </span>
          {preview.collectedChip}
        </span>
        <span className="flex items-center gap-1.5 rounded-full border border-amber-200 bg-white px-2.5 py-1 text-[10px] font-semibold text-amber-700 shadow-lg">
          <ClockIcon className="h-3 w-3" />
          {preview.overdueChip}
        </span>
      </div>
    </div>
  );
}
