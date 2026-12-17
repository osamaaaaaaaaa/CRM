import { useCallback, useEffect, useRef, useState } from 'react';
import { ar } from '../../i18n/ar';

const demo = ar.landing.hero.demo;

type TabId = 'call' | 'leads' | 'reps';

const TABS: readonly { id: TabId; label: string }[] = [
  { id: 'call', label: demo.tabs.call },
  { id: 'leads', label: demo.tabs.leads },
  { id: 'reps', label: demo.tabs.reps },
];

/* The scripted call. Times are ms from the start of playback. */
const LINE_AT = (i: number) => 500 + i * 650;
const INTENT_FROM = 900;
const INTENT_TO = 2600;
const OBJ_1_AT = 2750;
const OBJ_1_ANSWERED_AT = 4300;
const OBJ_2_AT = 3300;
const NEXT_FROM = 4600;
const NEXT_TO = 5700;
const DATE_AT = 5900;
const TOTAL = 6600;

function progress(elapsed: number, from: number, to: number) {
  if (elapsed <= from) return 0;
  if (elapsed >= to) return 1;
  return (elapsed - from) / (to - from);
}

/**
 * The product window under the headline: a real app frame with the app's own
 * sidebar and top bar, and a call that plays once the window is in view.
 *
 * The playback is a plain interval over an elapsed clock, so pausing is just
 * stopping the clock and resuming is starting it again. With motion reduced the
 * clock starts at its end, which renders the finished screen: no playback, and
 * nothing missing.
 */
export function HeroWindow() {
  const frame = useRef<HTMLDivElement | null>(null);
  const [tab, setTab] = useState<TabId>('call');
  /* reduced motion, or no observer at all: the finished screen, no playback */
  const [elapsed, setElapsed] = useState(() =>
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
      ? TOTAL
      : 0
  );
  const [run, setRun] = useState(
    () => typeof window !== 'undefined' && typeof IntersectionObserver === 'undefined'
  );
  const [paused, setPaused] = useState(false);
  const done = elapsed >= TOTAL;

  /* play once, when the window first comes into view */
  useEffect(() => {
    const el = frame.current;
    if (!el || run) return;
    if (typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setRun(true);
            io.disconnect();
          }
        }
      },
      { threshold: 0.3 }
    );
    io.observe(el);
    return () => io.disconnect();
  }, [run]);

  useEffect(() => {
    if (!run || paused || done) return;
    const id = window.setInterval(() => setElapsed((value) => Math.min(TOTAL, value + 80)), 80);
    return () => window.clearInterval(id);
  }, [run, paused, done]);

  const replay = useCallback(() => {
    setElapsed(0);
    setPaused(false);
    setRun(true);
  }, []);

  const onKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    const index = TABS.findIndex((item) => item.id === tab);
    let next: number;
    if (event.key === 'ArrowLeft') next = (index + 1) % TABS.length;
    else if (event.key === 'ArrowRight') next = (index - 1 + TABS.length) % TABS.length;
    else if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = TABS.length - 1;
    else return;
    event.preventDefault();
    const target = TABS[next];
    if (!target) return;
    setTab(target.id);
    document.getElementById(`rw-win-tab-${target.id}`)?.focus();
  };

  const title =
    tab === 'call' ? demo.call.title : tab === 'leads' ? demo.leads.title : demo.reps.title;

  return (
    <div className="rw-win" ref={frame} data-tab={tab}>
      <aside className="rw-win__side" aria-hidden="true">
        <div className="rw-win__brand">
          <span className="rw-win__logo" />
          <span>
            <b>{demo.side.company}</b>
            <i>{demo.side.tagline}</i>
          </span>
        </div>

        {demo.side.groups.map((group) => (
          <div className="rw-win__group" key={group.title}>
            <p className="rw-win__glabel">{group.title}</p>
            {group.items.map((item) => (
              <span
                className={'rw-win__item' + ('view' in item && item.view === tab ? ' is-on' : '')}
                key={item.label}
              >
                {item.label}
                {'count' in item && item.count ? <em>{item.count}</em> : null}
              </span>
            ))}
          </div>
        ))}
      </aside>

      <div className="rw-win__main">
        <div className="rw-win__top">
          <span className="rw-win__title">{title}</span>
          <span className="rw-win__topact">
            <span className="rw-win__add">{demo.add}</span>
          </span>
        </div>

        <div className="rw-win__bar">
          <div
            className="rw-win__tabs"
            role="tablist"
            aria-label={demo.tabsLabel}
            onKeyDown={onKeyDown}
          >
            {TABS.map((item) => (
              <button
                type="button"
                key={item.id}
                id={`rw-win-tab-${item.id}`}
                role="tab"
                aria-selected={tab === item.id}
                aria-controls={`rw-win-panel-${item.id}`}
                tabIndex={tab === item.id ? 0 : -1}
                onClick={() => setTab(item.id)}
              >
                {item.label}
              </button>
            ))}
          </div>

          {tab === 'call' ? (
            <button type="button" className="rw-win__replay" onClick={replay}>
              <svg viewBox="0 0 16 16" aria-hidden="true" focusable="false">
                <path
                  d="M13.5 8a5.5 5.5 0 1 1-1.7-3.97"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                />
                <path
                  d="M12.4 1.6v3.1H9.3"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
              {done ? demo.replay : demo.playing}
            </button>
          ) : (
            <span className="rw-win__static">{demo.staticNote}</span>
          )}
        </div>

        <div
          className="rw-win__body"
          onMouseEnter={() => setPaused(true)}
          onMouseLeave={() => setPaused(false)}
          onFocusCapture={() => setPaused(true)}
          onBlurCapture={() => setPaused(false)}
        >
          {tab === 'call' ? (
            <CallPanel elapsed={run && !done ? elapsed : TOTAL} running={run && !done} />
          ) : tab === 'leads' ? (
            <LeadsPanel />
          ) : (
            <RepsPanel />
          )}
        </div>
      </div>
    </div>
  );
}

function CallPanel({ elapsed, running }: { elapsed: number; running: boolean }) {
  const call = demo.call;
  const shown = call.lines.filter((_, i) => elapsed >= LINE_AT(i));
  const intent = Math.round(call.intentValue * progress(elapsed, INTENT_FROM, INTENT_TO));
  const typed = Math.round(call.next.length * progress(elapsed, NEXT_FROM, NEXT_TO));

  return (
    <div
      className="rw-call"
      data-run={running ? '1' : '0'}
      role="tabpanel"
      id="rw-win-panel-call"
      aria-labelledby="rw-win-tab-call"
    >
      <div className="rw-call__head">
        <div>
          <p className="rw-call__t">{call.title}</p>
          <p className="rw-call__m">{call.meta}</p>
        </div>
        <span className="rw-call__tone">
          {call.toneLabel}: {call.tone}
        </span>
      </div>

      <div className="rw-call__grid">
        <div className="rw-call__tr">
          <p className="rw-call__label">{call.transcriptLabel}</p>
          <div className="rw-call__lines">
            {call.lines.map((line, i) => {
              const on = elapsed >= LINE_AT(i);
              const now = running && shown.length - 1 === i;
              return (
                <p
                  className={'rw-call__line' + (on ? ' is-in' : '') + (now ? ' is-now' : '')}
                  key={line.text}
                >
                  <span className="rw-call__who">{line.who}</span>
                  <span className="rw-call__say">{line.text}</span>
                </p>
              );
            })}
          </div>
          <div className="rw-call__foot">
            <span className="rw-call__footk">{call.talkLabel}</span>
            <span className="rw-call__talk">
              <i style={{ width: call.talkValue }} />
            </span>
            <span className="rw-call__footv rw-num">{call.talkValue}</span>
          </div>
        </div>

        <div className="rw-call__an">
          <div className="rw-call__intent">
            <p className="rw-call__label">{call.intentLabel}</p>
            <p className="rw-call__score rw-num">
              {intent}
              <span>
                {' '}
                {call.intentOf} {call.intentMax}
              </span>
            </p>
            <span className="rw-call__track">
              <i style={{ width: `${intent}%` }} />
            </span>
          </div>

          <div className="rw-call__objs">
            <p className="rw-call__label">{call.objLabel}</p>
            {call.objections.map((obj, i) => {
              const on = elapsed >= (i === 0 ? OBJ_1_AT : OBJ_2_AT);
              const answered = i === 0 && elapsed >= OBJ_1_ANSWERED_AT;
              return (
                <p className={'rw-call__obj' + (on ? ' is-in' : '')} key={obj.text}>
                  <span>{obj.text}</span>
                  <em className={answered ? 'is-answered' : ''}>
                    {answered ? obj.answered : obj.open}
                  </em>
                </p>
              );
            })}
          </div>

          <div className="rw-call__next">
            <p className="rw-call__label">{call.nextLabel}</p>
            <p className="rw-call__nexttext">
              {call.next.slice(0, typed)}
              {typed < call.next.length ? <span className="rw-call__caret" /> : null}
            </p>
            <p className={'rw-call__due' + (elapsed >= DATE_AT ? ' is-in' : '')}>{call.due}</p>
          </div>
        </div>
      </div>
    </div>
  );
}

function LeadsPanel() {
  const leads = demo.leads;
  return (
    <div
      className="rw-leads"
      role="tabpanel"
      id="rw-win-panel-leads"
      aria-labelledby="rw-win-tab-leads"
    >
      <div className="rw-kpis">
        {leads.kpis.map((kpi) => (
          <div className="rw-kpi" key={kpi.label}>
            <p>{kpi.label}</p>
            <b className={'accent' in kpi ? 'rw-num is-accent' : 'rw-num'}>{kpi.value}</b>
          </div>
        ))}
      </div>

      <div className="rw-ltable">
        <div className="rw-ltable__row rw-ltable__head">
          {leads.heads.map((head) => (
            <span key={head}>{head}</span>
          ))}
        </div>
        {leads.rows.map((row) => (
          <div className="rw-ltable__row" key={row.name}>
            <span className="rw-ltable__name">
              {row.name}
              <em>{row.company}</em>
            </span>
            <span className="rw-num">{row.value}</span>
            <span>
              <i className={'rw-chip rw-chip--' + row.tone}>{row.priority}</i>
            </span>
            <span className="rw-ltable__stage">{row.stage}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function RepsPanel() {
  const reps = demo.reps;
  return (
    <div
      className="rw-reps"
      role="tabpanel"
      id="rw-win-panel-reps"
      aria-labelledby="rw-win-tab-reps"
    >
      <div className="rw-kpis rw-kpis--3">
        {reps.kpis.map((kpi) => (
          <div className="rw-kpi" key={kpi.label}>
            <p>{kpi.label}</p>
            <b className="rw-num">{kpi.value}</b>
          </div>
        ))}
      </div>

      <div className="rw-ltable rw-ltable--reps">
        <div className="rw-ltable__row rw-ltable__head">
          {reps.heads.map((head) => (
            <span key={head}>{head}</span>
          ))}
        </div>
        <div className="rw-ltable__row">
          {reps.row.map((cell, i) => (
            <span className={i === 0 ? '' : 'rw-num'} key={i}>
              {cell}
            </span>
          ))}
        </div>
      </div>

      <div className="rw-objcard">
        <p className="rw-objcard__t">{reps.objTitle}</p>
        {reps.objRows.map((row) => (
          <p className="rw-objcard__row" key={row.text}>
            <span>{row.text}</span>
            <span className="rw-objcard__bar">
              <i style={{ width: `${(Number(row.n) / 12) * 100}%` }} />
            </span>
            <em className="rw-num">{row.n}</em>
          </p>
        ))}
      </div>

      <p className="rw-reps__note">{reps.note}</p>
    </div>
  );
}
