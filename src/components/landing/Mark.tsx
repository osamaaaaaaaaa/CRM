import { ar } from '../../i18n/ar';

/**
 * The mark is the identity in one glyph: three streams from one edge, joining a
 * single channel. It is drawn, not imported, so it inherits the ink colour of
 * whatever it sits on.
 */
export function TributaryMark({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 32 32" fill="none" aria-hidden="true">
      <path
        d="M28 4C22.4 4 19.4 8.4 17.4 27.5"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="square"
      />
      <path
        d="M28 11C24.6 11 23.2 15.2 22.2 27.5"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="square"
        opacity="0.62"
      />
      <path
        d="M28 18C26.1 18 25.2 22 24.7 27.5"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="square"
        opacity="0.38"
      />
      <path d="M4 27.5H28" stroke="currentColor" strokeWidth="2.2" strokeLinecap="square" />
    </svg>
  );
}

export function Brand() {
  return (
    <span className="rw-brand">
      <TributaryMark className="rw-brand__mark" />
      <span>
        <span className="rw-brand__name">{ar.app.title}</span>
        <span className="rw-brand__sub">{ar.app.subtitle}</span>
      </span>
    </span>
  );
}
