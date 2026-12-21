import { useState } from 'react';
import { Link } from 'react-router-dom';
import { t } from '../../i18n';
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
  const pricing = t.landing.pricing;

  return (
    <section id="pricing" className="rw-sec rw-sec--rules">
      <div className="rw-wrap">
        <div className="rw-sec__head">
          <div>
            <p className="rw-eyebrow" data-reveal>
              <i className="rw-eyebrow__mark" aria-hidden="true" />
              {pricing.eyebrow}
            </p>
            <h2 className="rw-h2" data-reveal data-d="1">
              {pricing.title}
            </h2>
          </div>
          <div>
            <p className="rw-body" data-reveal data-d="2">
              {pricing.subtitle}
            </p>
            <div className="rw-toggle" role="group" aria-label={pricing.colPrice}>
              <button
                type="button"
                onClick={() => setInterval('month')}
                aria-pressed={interval === 'month'}
              >
                {pricing.monthly}
              </button>
              <button
                type="button"
                onClick={() => setInterval('year')}
                aria-pressed={interval === 'year'}
              >
                {pricing.yearly}
                <span className="rw-toggle__hint"> · {pricing.yearlyHint}</span>
              </button>
            </div>
          </div>
        </div>

        <div className="rw-price">
          <div className="rw-price__head">
            <span>{pricing.colPlan}</span>
            <span>{pricing.colPrice}</span>
            <span>{pricing.colUsers}</span>
            <span>{pricing.colLeads}</span>
            <span>{pricing.colModules}</span>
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
                    {pick ? <span className="rw-price__tag">{pricing.pick}</span> : null}
                  </div>
                  <p className="rw-price__line">{planTagline(plan.code)}</p>
                </div>

                <div>
                  <div className="rw-price__amount" key={interval}>
                    <Amount text={formatMoneyEGP(priceMinor(plan, interval))} />
                  </div>
                  <p className="rw-price__per">
                    {interval === 'year'
                      ? fillTemplate(pricing.yearlySaving, {
                          amount: formatMoneyEGP(plan.priceMonthMinor * 2),
                        })
                      : pricing.perMonth}
                  </p>
                </div>

                <div className="rw-price__cell">
                  {plan.maxUsers === null ? (
                    pricing.unlimited
                  ) : (
                    <span className="rw-num">{plan.maxUsers}</span>
                  )}
                  <small>{pricing.colUsers}</small>
                </div>

                <div className="rw-price__cell">
                  {plan.maxLeads === null ? (
                    pricing.unlimited
                  ) : (
                    <span className="rw-num">{plan.maxLeads.toLocaleString('en-US')}</span>
                  )}
                  <small>{pricing.colLeads}</small>
                </div>

                <div className="rw-price__cell">
                  <span className="rw-num">{plan.moduleCount}</span>
                  <small>{pricing.colModules}</small>
                </div>

                <div className="rw-price__cta">
                  {pick ? (
                    <Link to="/login?mode=signup" className="rw-btn rw-btn--accent rw-btn--sm">
                      {pricing.cta}
                    </Link>
                  ) : (
                    <Link to="/login?mode=signup" className="rw-link">
                      {pricing.cta}
                    </Link>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        <div className="rw-price__foot">
          <span>{pricing.trialNote}</span>
          <span>{pricing.paymentNote}</span>
        </div>
      </div>
    </section>
  );
}
