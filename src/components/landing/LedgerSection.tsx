import { ar } from '../../i18n/ar';

type Table = { heads: readonly string[]; rows: readonly (readonly string[])[] };

/**
 * Real captures of the running app, one per ledger row whose subject they prove.
 * Each is a 2x crop of a live screen with the app chrome removed: no sidebar, no
 * top bar, no account chip, no demo address anywhere in the frame.
 */
const SHOTS: Record<number, { src: string; alt: string }> = {
  0: {
    src: '/landing/row-01-call.png',
    alt: 'من النظام: تحليل مكالمة، نية شراء 60 من 100، اعتراضات مفتوحة، والخطوة الجاية بتاريخها.',
  },
  1: {
    src: '/landing/row-02-reps.png',
    alt: 'من النظام: شاشة أداء المندوبين، نسبة كلام المندوب 61% ومتوسط مدة المكالمة.',
  },
  2: {
    src: '/landing/row-03-ai.png',
    alt: 'من النظام: مساعد روافد بيلخّص سجل الليد ويكتب الخطوة الجاية بالعربي.',
  },
  4: {
    src: '/landing/row-05-audit.png',
    alt: 'من النظام: سجل التدقيق، كل تعديل بسجله والقيمة قبل وبعد.',
  },
  6: {
    src: '/landing/row-07-invoice.png',
    alt: 'من النظام: فاتورة بإجماليها قبل الضريبة والضريبة والإجمالي المستحق.',
  },
};

const NUMERIC = /^[\d,.\s%]+$/;

function Value({ value }: { value: string }) {
  return NUMERIC.test(value) ? (
    <span className="rw-fact__v rw-num">{value}</span>
  ) : (
    <span className="rw-fact__v">{value}</span>
  );
}

function FactTable({ table }: { table: Table }) {
  const wide = table.heads.length > 2 ? ' rw-fact__row--c3' : '';
  return (
    <div>
      <div className={'rw-fact__row rw-fact__head' + wide}>
        {table.heads.map((head) => (
          <span key={head}>{head}</span>
        ))}
      </div>
      {table.rows.map((row) => (
        <div className={'rw-fact__row' + wide} key={row[0]}>
          <span className="rw-fact__k">{row[0]}</span>
          {row.slice(1).map((cell, i) => (
            <Value key={i} value={cell ?? ''} />
          ))}
        </div>
      ))}
    </div>
  );
}

/** Each row of the ledger carries one piece of the product as its evidence. */
function Fact({ index }: { index: number }) {
  const facts = ar.landing.ledger.facts;

  if (index === 0) {
    return (
      <div>
        <div className="rw-fact__row rw-fact__head">
          <span>{facts.calls.intentLabel}</span>
          <span className="rw-fact__v rw-num">{facts.calls.intent}</span>
        </div>
        <div className="rw-fact__row">
          <span className="rw-fact__k">{facts.calls.toneLabel}</span>
          <span className="rw-fact__v">{facts.calls.tone}</span>
        </div>
        <div className="rw-fact__row">
          <span className="rw-fact__k">{facts.calls.objection}</span>
          <span className="rw-fact__v rw-fact__open">{facts.calls.status}</span>
        </div>
      </div>
    );
  }

  if (index === 2) {
    return (
      <div>
        {facts.ai.map((row) => (
          <p className="rw-ai__row" key={row}>
            {row}
          </p>
        ))}
      </div>
    );
  }

  if (index === 5) {
    return (
      <div>
        <FactTable table={facts.collections} />
        <p className="rw-fact__cap">{facts.collections.template}</p>
      </div>
    );
  }

  if (index === 7) {
    return (
      <div>
        <p className="rw-fact__quote">{facts.automation.rule}</p>
        <p className="rw-fact__cap">{facts.automation.note}</p>
      </div>
    );
  }

  const tables: Record<number, Table> = {
    1: facts.reps,
    3: facts.modules,
    4: facts.audit,
    6: facts.accounting,
  };

  const table = tables[index];
  return table ? <FactTable table={table} /> : null;
}

export function LedgerSection() {
  const { ledger } = ar.landing;

  return (
    <section id="features" className="rw-sec">
      <div className="rw-wrap">
        <div className="rw-sec__head rw-sec__head--center">
          <div>
            <p className="rw-eyebrow" data-reveal>
              <i className="rw-eyebrow__mark" aria-hidden="true" />
              {ledger.eyebrow}
            </p>
            <h2 className="rw-h2" data-reveal data-d="1">
              {ledger.title}
            </h2>
          </div>
          <div>
            <p className="rw-body" data-reveal data-d="2">
              {ledger.body}
            </p>
          </div>
        </div>

        <div className="rw-ledger">
          {ledger.rows.map((row, index) => (
            <div className="rw-ledger__row" key={row.title} data-reveal tabIndex={0}>
              <div>
                <h3 className="rw-ledger__title">
                  <span className="rw-ledger__idx rw-num">
                    {String(index + 1).padStart(2, '0')}
                  </span>
                  {row.title}
                </h3>
                <p className="rw-ledger__body">{row.body}</p>
              </div>
              <div className={'rw-fact' + (SHOTS[index] ? ' rw-fact--shot' : '')}>
                {SHOTS[index] ? (
                  <img
                    className="rw-fact__shot"
                    src={SHOTS[index].src}
                    alt={SHOTS[index].alt}
                    width={1040}
                    height={520}
                    loading="lazy"
                    decoding="async"
                  />
                ) : (
                  <Fact index={index} />
                )}
              </div>
            </div>
          ))}
        </div>

        <p className="rw-caption">{ledger.note}</p>

        <div className="rw-basics">
          <span className="rw-basics__label">{ledger.basicsLabel}</span>
          <span className="rw-basics__list">
            {ledger.basics.map((item) => (
              <span key={item}>{item}</span>
            ))}
          </span>
        </div>
      </div>
    </section>
  );
}
