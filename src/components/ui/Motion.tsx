import { useEffect, useRef, useState } from 'react';
import { formatMoneyEGP } from '../../lib/format';

export function AnimatedNumber({ value, duration = 650 }: { value: number; duration?: number }) {
  const [display, setDisplay] = useState(value);
  const prevRef = useRef(0);

  useEffect(() => {
    const startVal = prevRef.current;
    const targetVal = value;
    prevRef.current = value;

    if (startVal === targetVal) return;

    const startTime = performance.now();
    let frameId = 0;

    function tick(now: number) {
      const elapsed = now - startTime;
      const progress = Math.min(elapsed / duration, 1);
      const eased = 1 - Math.pow(1 - progress, 4);
      setDisplay(Math.round(startVal + (targetVal - startVal) * eased));
      if (progress < 1) {
        frameId = requestAnimationFrame(tick);
      }
    }

    frameId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frameId);
  }, [value, duration]);

  return <span className="tabular-nums">{display}</span>;
}

export function AnimatedCurrency({
  amountMinor,
  duration = 700,
}: {
  amountMinor: number;
  duration?: number;
}) {
  const [displayMinor, setDisplayMinor] = useState(amountMinor);
  const prevRef = useRef(0);

  useEffect(() => {
    const startVal = prevRef.current;
    const targetVal = amountMinor;
    prevRef.current = amountMinor;

    if (startVal === targetVal) return;

    const startTime = performance.now();
    let frameId = 0;

    function tick(now: number) {
      const elapsed = now - startTime;
      const progress = Math.min(elapsed / duration, 1);
      const eased = 1 - Math.pow(1 - progress, 4);
      setDisplayMinor(Math.round(startVal + (targetVal - startVal) * eased));
      if (progress < 1) {
        frameId = requestAnimationFrame(tick);
      }
    }

    frameId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frameId);
  }, [amountMinor, duration]);

  return <span className="tabular-nums whitespace-nowrap">{formatMoneyEGP(displayMinor)}</span>;
}

export function Sparkline({
  points,
  stroke = '#155DFC',
  fill = 'rgba(21, 93, 252, 0.12)',
  emptyLabel,
}: {
  points: readonly number[];
  stroke?: string;
  fill?: string;
  emptyLabel?: string;
}) {
  const meaningful = points.length > 1 && new Set(points).size > 1;
  if (!meaningful) {
    return (
      <div className="flex h-8 w-full items-center">
        {emptyLabel ? (
          <span className="text-[11px] font-medium text-slate-400">{emptyLabel}</span>
        ) : null}
      </div>
    );
  }
  const width = 96;
  const height = 32;
  const max = Math.max(...points, 1);
  const min = Math.min(...points, 0);
  const range = Math.max(max - min, 1);

  const coords = points.map((p, idx) => {
    const x = points.length > 1 ? (idx / (points.length - 1)) * (width - 4) + 2 : width / 2;
    const y = height - 4 - ((p - min) / range) * (height - 8);
    return { x, y };
  });

  const linePath = coords
    .map((c, i) => `${i === 0 ? 'M' : 'L'} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`)
    .join(' ');
  const first = coords[0];
  const last = coords[coords.length - 1];
  const areaPath =
    first && last
      ? `${linePath} L ${last.x.toFixed(1)} ${height} L ${first.x.toFixed(1)} ${height} Z`
      : '';

  return (
    <svg
      className="h-8 w-full overflow-hidden"
      viewBox={`0 0 ${width} ${height}`}
      preserveAspectRatio="none"
    >
      {areaPath ? <path d={areaPath} fill={fill} /> : null}
      {linePath ? (
        <path
          d={linePath}
          fill="none"
          stroke={stroke}
          strokeWidth="2"
          vectorEffect="non-scaling-stroke"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      ) : null}
    </svg>
  );
}

export interface DonutSegment {
  key: string;
  label: string;
  count: number;
  colorHex: string;
}

export function DonutChart({
  segments,
  totalLabel,
}: {
  segments: readonly DonutSegment[];
  totalLabel: string;
}) {
  const [hoveredKey, setHoveredKey] = useState<string | null>(null);
  const total = segments.reduce((acc, s) => acc + s.count, 0);
  const radius = 52;
  const circumference = 2 * Math.PI * radius;

  const arcs = segments.reduce<Array<{ seg: DonutSegment; dash: number; currentOffset: number }>>(
    (acc, seg) => {
      const prevEnd =
        acc.length > 0 ? acc[acc.length - 1]!.currentOffset + acc[acc.length - 1]!.dash : 0;
      const fraction = total > 0 ? seg.count / total : 0;
      const dash = fraction * circumference;
      acc.push({ seg, dash, currentOffset: prevEnd });
      return acc;
    },
    []
  );

  const hoveredSeg = segments.find((s) => s.key === hoveredKey);

  return (
    <div className="flex flex-col sm:flex-row items-center gap-6">
      <div className="relative flex h-36 w-36 shrink-0 items-center justify-center">
        <svg className="h-36 w-36 -rotate-90" viewBox="0 0 128 128">
          <circle cx="64" cy="64" r={radius} fill="none" stroke="#F1F5F9" strokeWidth="14" />
          {total > 0
            ? arcs.map(({ seg, dash, currentOffset }) => {
                if (seg.count === 0) return null;
                const isHovered = hoveredKey === seg.key;
                return (
                  <circle
                    key={seg.key}
                    cx="64"
                    cy="64"
                    r={radius}
                    fill="none"
                    stroke={seg.colorHex}
                    strokeWidth={isHovered ? '17' : '14'}
                    strokeDasharray={`${Math.max(dash - 2, 1)} ${circumference}`}
                    strokeDashoffset={-currentOffset}
                    strokeLinecap="round"
                    onMouseEnter={() => setHoveredKey(seg.key)}
                    onMouseLeave={() => setHoveredKey(null)}
                    className="transition-all duration-300 cursor-pointer"
                  />
                );
              })
            : null}
        </svg>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
          <span className="text-xl font-bold text-slate-900 tabular-nums">
            {hoveredSeg ? hoveredSeg.count : total}
          </span>
          <span className="text-[11px] text-slate-500 max-w-[76px] truncate">
            {hoveredSeg ? hoveredSeg.label : totalLabel}
          </span>
        </div>
      </div>

      <div className="flex-1 w-full space-y-2">
        {segments.map((seg) => {
          const pct = total > 0 ? Math.round((seg.count / total) * 100) : 0;
          const active = hoveredKey === seg.key;
          return (
            <div
              key={seg.key}
              onMouseEnter={() => setHoveredKey(seg.key)}
              onMouseLeave={() => setHoveredKey(null)}
              className={`flex items-center justify-between rounded-md px-2.5 py-1.5 text-xs transition-colors cursor-default ${
                active ? 'bg-slate-100' : 'hover:bg-slate-50'
              }`}
            >
              <span className="flex items-center gap-2 font-medium text-slate-700">
                <span
                  className="h-2.5 w-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: seg.colorHex }}
                />
                {seg.label}
              </span>
              <span className="flex items-center gap-2 tabular-nums">
                <span className="font-semibold text-slate-900">{seg.count}</span>
                <span className="text-[11px] text-slate-400 w-9 text-end">{pct}%</span>
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
