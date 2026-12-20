import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';

export type StatTone = 'default' | 'rose' | 'emerald' | 'blue' | 'slate';

export interface StatItem {
  label: string;
  value: ReactNode;
  hint?: string;
  tone?: StatTone;
  /** Makes the figure a filter, the way the aging buckets work. */
  onClick?: () => void;
  active?: boolean;
}

const TONE: Record<StatTone, string> = {
  default: 'text-slate-900',
  rose: 'text-rose-600',
  emerald: 'text-emerald-600',
  blue: 'text-blue-600',
  slate: 'text-slate-600',
};

/**
 * The figures a list screen opens with, on one line.
 *
 * Three figures fit a phone exactly, so they share the width and nothing scrolls. Four or
 * more become a strip that swipes: each one snaps to the edge so it never comes to rest half
 * cut, and a fade on whichever side has more content says the row continues. A figure sliced
 * in half reads as a broken layout, which is the thing this strip exists to avoid.
 */
export function StatStrip({ items }: { items: StatItem[] }) {
  const scroller = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState({ start: false, end: false });
  const scrolls = items.length > 3;

  const measure = useCallback(() => {
    const node = scroller.current;
    if (!node || !scrolls) {
      setEdges({ start: false, end: false });
      return;
    }
    const max = node.scrollWidth - node.clientWidth;
    // Chrome reports right-to-left scroll as a negative offset; the size is what matters.
    const position = Math.abs(node.scrollLeft);
    setEdges({ start: position > 2, end: max - position > 2 });
  }, [scrolls]);

  useEffect(() => {
    // A right-to-left strip starts at its first item, not wherever the browser left it.
    if (scroller.current) scroller.current.scrollLeft = 0;
    measure();
    const node = scroller.current;
    if (!node) return;
    node.addEventListener('scroll', measure, { passive: true });
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => {
      node.removeEventListener('scroll', measure);
      observer.disconnect();
    };
  }, [measure]);

  return (
    <div className="crm-card relative rounded-xl">
      <div
        ref={scroller}
        className={`flex items-stretch [scrollbar-width:none] [&::-webkit-scrollbar]:hidden ${
          scrolls ? 'snap-x snap-proximity overflow-x-auto' : ''
        }`}
      >
        {items.map((item, index) => {
          const body = (
            <>
              <p className="text-[11px] font-medium text-slate-500">{item.label}</p>
              <p
                className={`whitespace-nowrap text-[11px] font-bold tabular-nums sm:text-sm ${
                  TONE[item.tone ?? 'default']
                }`}
              >
                {item.value}
              </p>
              {item.hint ? <p className="text-[10px] text-slate-400">{item.hint}</p> : null}
            </>
          );
          const className = `px-2.5 py-2.5 text-start ${
            index === 0 ? '' : 'border-s border-slate-100'
          } ${scrolls ? 'shrink-0 basis-1/3 snap-start' : 'min-w-0 flex-1'} ${
            item.active ? 'bg-blue-50/70' : ''
          }`;

          return item.onClick ? (
            <button key={item.label} type="button" onClick={item.onClick} className={className}>
              {body}
            </button>
          ) : (
            <div key={item.label} className={className}>
              {body}
            </div>
          );
        })}
      </div>

      {edges.start ? (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 start-0 w-8 rounded-s-xl bg-[linear-gradient(to_left,#ffffff,rgba(255,255,255,0))]"
        />
      ) : null}
      {edges.end ? (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 end-0 w-8 rounded-e-xl bg-[linear-gradient(to_right,#ffffff,rgba(255,255,255,0))]"
        />
      ) : null}
    </div>
  );
}
