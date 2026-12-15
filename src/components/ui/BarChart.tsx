export interface BarChartPoint {
  key: string;
  label: string;
  value: number;
}

interface BarChartProps {
  points: readonly BarChartPoint[];
  barClass?: string;
  formatValue: (value: number) => string;
  emptyLabel: string;
  ariaLabel: string;
}

/**
 * A small bar chart drawn with divs: no chart dependency, and in RTL the first
 * point sits on the right, so time reads the way Arabic reads.
 */
export function BarChart({
  points,
  barClass = 'bg-blue-500',
  formatValue,
  emptyLabel,
  ariaLabel,
}: BarChartProps) {
  const max = points.reduce((highest, point) => Math.max(highest, point.value), 0);

  if (points.length === 0 || max === 0) {
    return (
      <div className="flex h-28 items-center justify-center rounded-lg border border-dashed border-slate-200 bg-slate-50/60 px-3 text-center text-[11px] text-slate-400">
        {emptyLabel}
      </div>
    );
  }

  const labelEvery = Math.max(1, Math.ceil(points.length / 7));

  return (
    <div role="img" aria-label={ariaLabel} className="space-y-1.5">
      <div className="flex h-28 items-end gap-[3px]">
        {points.map((point) => {
          const heightPct =
            point.value > 0 ? Math.max(Math.round((point.value / max) * 100), 3) : 0;
          return (
            <div
              key={point.key}
              title={`${point.label}: ${formatValue(point.value)}`}
              className="flex h-full min-w-0 flex-1 items-end"
            >
              <div
                className={`w-full rounded-t-[3px] ${barClass} transition-all duration-300`}
                style={{ height: `${heightPct}%` }}
              />
            </div>
          );
        })}
      </div>
      <div className="flex gap-[3px]">
        {points.map((point, index) => (
          <span
            key={point.key}
            className="min-w-0 flex-1 whitespace-nowrap text-center text-[10px] text-slate-400"
          >
            {index % labelEvery === 0 ? point.label : ''}
          </span>
        ))}
      </div>
    </div>
  );
}
