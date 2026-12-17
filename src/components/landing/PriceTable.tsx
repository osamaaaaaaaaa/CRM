import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ar } from '../../i18n/ar';
import { fillTemplate } from '../../lib/template';
import { formatMoneyEGP } from '../../lib/format';
import type { LandingPlan } from '../../features/landing/plans';
import { useLandingPlans } from '../../features/landing/useLandingPlans';
import { planName, planTagline } from '../../features/subscription/labels';
import type { BillingInterval } from '../../features/subscription/types';

function priceMinor(plan: LandingPlan, interval: BillingInterval): number {
  return interval === 'year' ? plan.priceYearMinor : plan.priceMonthMinor;
}

/**
 * The plans are a price list, not three cards: one ruled table, the figures set
 * large, and a single brass mark on the plan we suggest.
 */
function Amount({ text }: { text: string }) {
  const [head, ...rest] = text.split(/[\s\u00a0]+/).filter(Boolean);
  return (
    <>
      {head}
      {rest.length ? <small className="rw-price__cur">{rest.join(' ')}</small> : null}
    </>
  );
}

export function PriceTable() {
  const [interval, setInterval] = useState<BillingInterval>('month');
  const { plans } = useLandingPlans();
  const t = ar.landing.pricing;

  return (
    <section id="pricing" className="rw-sec rw-sec--rules">
      <div className="rw-wrap">
        <div className="rw-sec__head">
          <div>
            <p className="rw-eyebrow" data-reveal>
              <i className="rw-eyebrow__mark" aria-hidden="true" />
              {t.eyebrow}
            </p>
            <h2 className="rw-h2" data-reveal data-d="1">
              {t.title}
            </h2>
          </div>
          <div>
            <p className="rw-body" data-reveal data-d="2">
              {t.subtitle}
            </p>
            <div className="rw-toggle" role="group" aria-label={t.colPrice}>
              <button
                type="button"
                onClick={() => setInterval('month')}
                aria-pressed={interval === 'month'}
              >
                {t.monthly}
              </button>
              <button
                type="button"
                onClick={() => setInterval('year')}
                aria-pressed={interval === 'year'}
              >
                {t.yearly}
                <span className="rw-toggle__hint"> · {t.yearlyHint}</span>
              </button>
            </div>
          </div>
        </div>

        <div className="rw-price">
          <div className="rw-price__head">
            <span>{t.colPlan}</span>
            <span>{t.colPrice}</span>
            <span>{t.colUsers}</span>
            <span>{t.colLeads}</span>
            <span>{t.colModules}</span>
            <span />
          </div>

          {plans.map((plan) => {
            const pick = plan.code === 'growth';
            return (
              <div
                className={`rw-price__row${pick ? ' rw-price__row--pick' : ''}`}
                key={plan.code}
                data-reveal
              >
                <div>
                  <div className="rw-price__name">
                    <h3>{planName(plan.code)}</h3>
                    {pick ? <span className="rw-price__tag">{t.pick}</span> : null}
                  </div>
                  <p className="rw-price__line">{planTagline(plan.code)}</p>
                </div>

                <div>
                  <div className="rw-price__amount" key={interval}>
                    <Amount text={formatMoneyEGP(priceMinor(plan, interval))} />
                  </div>
                  <p className="rw-price__per">
                    {interval === 'year'
                      ? fillTemplate(t.yearlySaving, {
                          amount: formatMoneyEGP(plan.priceMonthMinor * 2),
                        })
                      : t.perMonth}
                  </p>
                </div>

                <div className="rw-price__cell">
                  {plan.maxUsers === null ? (
                    t.unlimited
                  ) : (
                    <span className="rw-num">{plan.maxUsers}</span>
                  )}
                  <small>{t.colUsers}</small>
                </div>

                <div className="rw-price__cell">
                  {plan.maxLeads === null ? (
                    t.unlimited
                  ) : (
                    <span className="rw-num">{plan.maxLeads.toLocaleString('en-US')}</span>
                  )}
                  <small>{t.colLeads}</small>
                </div>

                <div className="rw-price__cell">
                  <span className="rw-num">{plan.moduleCount}</span>
                  <small>{t.colModules}</small>
                </div>

                <div className="rw-price__cta">
                  {pick ? (
                    <Link to="/login?mode=signup" className="rw-btn rw-btn--accent rw-btn--sm">
                      {t.cta}
                    </Link>
                  ) : (
                    <Link to="/login?mode=signup" className="rw-link">
                      {t.cta}
                    </Link>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        <div className="rw-price__foot">
          <span>{t.trialNote}</span>
          <span>{t.paymentNote}</span>
        </div>
      </div>
    </section>
  );
}
