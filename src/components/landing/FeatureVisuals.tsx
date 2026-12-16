import { ar } from '../../i18n/ar';
import { formatMoneyEGP } from '../../lib/format';
import { BarChart } from '../ui/BarChart';
import { CheckIcon, ClockIcon, PhoneIcon } from '../ui/Icons';

/**
 * The small product pictures inside the feature grid. Each one is the real shape of a screen
 * in the app, shrunk to a thumbnail: no stock images, no empty placeholders, and nothing that
 * claims a customer or a number that does not exist.
 */

export function PipelineVisual() {
  const preview = ar.landing.preview;
  const amounts = [18500000, 9600000, 12400000, 7750000];
  const fills = [72, 48, 61, 34];

  return (
    <div className="grid grid-cols-4 gap-1.5">
      {preview.stageLabels.map((stage, index) => (
        <div key={stage} className="rounded-md bg-slate-50 p-1.5">
          <p className="mb-1 truncate text-[9px] font-semibold text-slate-500">{stage}</p>
          <div className="rounded border border-slate-200 bg-white p-1.5 shadow-2xs">
            <p className="truncate text-[9px] font-semibold text-slate-700">
              {preview.dealNames[index]}
            </p>
            <p className="mt-0.5 text-[9px] font-bold tabular-nums text-blue-700">
              {formatMoneyEGP(amounts[index] ?? 0)}
            </p>
            <div className="mt-1 h-1 overflow-hidden rounded-full bg-slate-100">
              <div
                className="h-full rounded-full bg-blue-500"
                style={{ width: `${fills[index] ?? 0}%` }}
              />
            </div>
          </div>
          <p className="mt-1 rounded border border-dashed border-slate-200 py-0.5 text-center text-[8px] font-medium text-slate-400">
            {index === 0 ? '+3' : '+2'}
          </p>
        </div>
      ))}
    </div>
  );
}

export function CallVisual() {
  const visuals = ar.landing.visuals;

  return (
    <div className="rounded-lg border border-slate-200 bg-white p-2.5 shadow-2xs">
      <div className="flex items-center justify-between gap-2">
        <span className="flex items-center gap-1 text-[10px] font-bold text-slate-700">
          <PhoneIcon className="h-3 w-3 text-blue-600" />
          {ar.landing.preview.callTitle}
        </span>
        <span className="rounded border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 text-[9px] font-medium text-emerald-700">
          {ar.landing.preview.callTone}
        </span>
      </div>
      <div className="mt-2 space-y-1">
        {visuals.transcriptLines.map((line) => (
          <p
            key={line}
            className="border-s-2 border-slate-200 ps-1.5 text-[9px] leading-relaxed text-slate-500"
          >
            {line}
          </p>
        ))}
      </div>
      <div className="mt-2 flex items-center justify-between text-[9px] font-medium text-slate-500">
        <span>{visuals.talkRatioLabel}</span>
        <span className="tabular-nums text-slate-700">{visuals.talkRatioValue}</span>
      </div>
      <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-100">
        <div className="h-full w-[42%] rounded-full bg-blue-500" />
      </div>
    </div>
  );
}

export function InvoiceVisual() {
  const visuals = ar.landing.visuals;

  return (
    <div className="rounded-lg border border-slate-200 bg-white p-2.5 shadow-2xs">
      <div className="flex items-center justify-between gap-2">
        <p className="text-[10px] font-bold text-slate-700">{visuals.invoiceNumber}</p>
        <span className="rounded border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 text-[9px] font-medium text-emerald-700">
          {visuals.invoiceStatus}
        </span>
      </div>
      <ul className="mt-2 space-y-1 border-b border-slate-100 pb-1.5 text-[9px] text-slate-600">
        {visuals.inventoryItems.slice(0, 2).map((item, index) => (
          <li key={item} className="flex items-center justify-between gap-2">
            <span className="truncate">{item}</span>
            <span className="tabular-nums text-slate-500">
              {formatMoneyEGP(index === 0 ? 2400000 : 1800000)}
            </span>
          </li>
        ))}
      </ul>
      <dl className="mt-1.5 space-y-1 text-[9px]">
        <div className="flex items-center justify-between gap-2 text-slate-500">
          <dt>{visuals.invoiceSubtotal}</dt>
          <dd className="tabular-nums text-slate-700">{formatMoneyEGP(4200000)}</dd>
        </div>
        <div className="flex items-center justify-between gap-2 text-slate-500">
          <dt>{visuals.invoiceTax}</dt>
          <dd className="tabular-nums text-slate-700">{formatMoneyEGP(588000)}</dd>
        </div>
        <div className="flex items-center justify-between gap-2 border-t border-slate-100 pt-1 font-semibold text-slate-800">
          <dt>{visuals.invoiceTotal}</dt>
          <dd className="tabular-nums">{formatMoneyEGP(4788000)}</dd>
        </div>
      </dl>
    </div>
  );
}

export function CollectionsVisual() {
  const visuals = ar.landing.visuals;
  const bars = [64, 38, 22, 11];

  return (
    <div>
      <p className="text-[10px] font-semibold text-slate-500">{visuals.agingLabel}</p>
      <div className="mt-2 flex items-end gap-2">
        {visuals.agingBuckets.map((bucket, index) => (
          <div key={bucket} className="flex flex-1 flex-col items-center gap-1">
            <div className="flex h-20 w-full items-end rounded-t bg-slate-100">
              <div
                className={`w-full rounded-t ${index === 0 ? 'bg-rose-400' : 'bg-amber-400'}`}
                style={{ height: `${bars[index] ?? 0}%` }}
              />
            </div>
            <span className="text-[8px] font-medium text-slate-400">{bucket}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function InventoryVisual() {
  const visuals = ar.landing.visuals;
  const rows = [
    { name: visuals.inventoryItems[0], qty: 240, reorder: 100, low: false },
    { name: visuals.inventoryItems[1], qty: 18, reorder: 40, low: true },
    { name: visuals.inventoryItems[2], qty: 96, reorder: 50, low: false },
  ];

  return (
    <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
      <div className="grid grid-cols-[1fr_auto_auto] gap-2 border-b border-slate-100 bg-slate-50 px-2 py-1.5 text-[9px] font-semibold text-slate-500">
        <span />
        <span className="tabular-nums">{visuals.inventoryQty}</span>
        <span className="tabular-nums">{visuals.inventoryReorder}</span>
      </div>
      {rows.map((row) => (
        <div
          key={row.name}
          className="grid grid-cols-[1fr_auto_auto] items-center gap-2 border-b border-slate-100 px-2 py-1.5 text-[9px] last:border-0"
        >
          <span className="truncate font-medium text-slate-700">{row.name}</span>
          <span
            className={`tabular-nums ${row.low ? 'font-bold text-rose-600' : 'text-slate-600'}`}
          >
            {row.qty}
          </span>
          <span className="tabular-nums text-slate-400">{row.reorder}</span>
        </div>
      ))}
    </div>
  );
}

export function ReportsVisual() {
  const visuals = ar.landing.visuals;
  const points = [42, 55, 48, 71, 64, 88].map((value, index) => ({
    key: `m${index}`,
    label: '',
    value,
  }));

  return (
    <div className="rounded-lg border border-slate-200 bg-white p-2.5">
      <div className="flex items-baseline justify-between">
        <p className="text-[10px] font-semibold text-slate-500">{visuals.forecastLabel}</p>
        <p className="text-[9px] text-slate-400">{visuals.forecastNote}</p>
      </div>
      <p className="mt-1 text-sm font-bold tabular-nums text-slate-900">
        {formatMoneyEGP(29100000)}
      </p>
      <div className="mt-1">
        <BarChart
          points={points}
          barClass="bg-blue-500"
          formatValue={(value) => String(value)}
          emptyLabel={ar.landing.visuals.forecastLabel}
          ariaLabel={ar.landing.visuals.forecastLabel}
        />
      </div>
    </div>
  );
}

export function PermissionsVisual() {
  const visuals = ar.landing.visuals;

  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap gap-1">
        {visuals.roleRows.map((role, index) => (
          <span
            key={role}
            className={`rounded border px-1.5 py-0.5 text-[9px] font-medium ${
              index === 0
                ? 'border-blue-200 bg-blue-50 text-blue-700'
                : 'border-slate-200 bg-slate-50 text-slate-600'
            }`}
          >
            {role}
          </span>
        ))}
      </div>
      <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
        {visuals.auditRows.map((row, index) => (
          <div
            key={row}
            className="flex items-center gap-1.5 border-b border-slate-100 px-2 py-1.5 text-[9px] text-slate-600 last:border-0"
          >
            <span className="flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
              {index === 2 ? <ClockIcon className="h-2 w-2" /> : <CheckIcon className="h-2 w-2" />}
            </span>
            <span className="truncate">{row}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function ModulesVisual() {
  const modules = [
    ar.modules.names.reports,
    ar.modules.names.leads,
    ar.modules.names.deals,
    ar.modules.names.quotations,
    ar.modules.names.invoices,
    ar.modules.names.collections,
    ar.modules.names.projects,
    ar.modules.names.units,
    ar.modules.names.visits,
  ];

  return (
    <div className="flex flex-wrap gap-1">
      {modules.map((module) => (
        <span
          key={module}
          className="rounded border border-slate-200 bg-white px-1.5 py-1 text-[9px] font-medium text-slate-600"
        >
          {module}
        </span>
      ))}
    </div>
  );
}
