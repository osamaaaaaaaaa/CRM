import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ar } from '../../i18n/ar';
import { fillTemplate } from '../../lib/template';
import { formatMoneyEGP } from '../../lib/format';
import type { LandingPlan } from '../../features/landing/plans';
import { useLandingPlans } from '../../features/landing/useLandingPlans';
import { planName, planTagline } from '../../features/subscription/labels';
import type { BillingInterval } from '../../features/subscription/types';
import { CheckIcon } from '../ui/Icons';

function priceMinor(plan: LandingPlan, interval: BillingInterval): number {
  return interval === 'year' ? plan.priceYearMinor : plan.priceMonthMinor;
}

function PlanCard({
  plan,
  interval,
  featured,
}: {
  plan: LandingPlan;
  interval: BillingInterval;
  featured: boolean;
}) {
  const unlimited = ar.landing.pricing.unlimited;

  return (
    <div
      className={`flex flex-col rounded-2xl border p-6 transition-transform duration-300 hover:-translate-y-1 ${
        featured
          ? 'border-blue-900 bg-blue-950 text-white shadow-2xl shadow-blue-950/30'
          : 'border-slate-200 bg-white shadow-sm'
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <div>
          <h3 className={`text-base font-bold ${featured ? 'text-white' : 'text-slate-900'}`}>
            {planName(plan.code)}
          </h3>
          <p
            className={`mt-1 text-xs leading-relaxed ${
              featured ? 'text-blue-200' : 'text-slate-500'
            }`}
          >
            {planTagline(plan.code)}
          </p>
        </div>
        {plan.maxUsers === null ? (
          <span className="shrink-0 rounded-md border border-emerald-400/40 bg-emerald-400/10 px-2 py-0.5 text-[11px] font-medium text-emerald-300">
            {unlimited}
          </span>
        ) : null}
      </div>

      <div className="mt-5 flex items-baseline gap-1.5">
        <span
          className={`text-2xl font-bold tabular-nums ${featured ? 'text-white' : 'text-slate-900'}`}
        >
          {formatMoneyEGP(priceMinor(plan, interval))}
        </span>
        <span className={`text-xs font-medium ${featured ? 'text-blue-200' : 'text-slate-500'}`}>
          / {interval === 'year' ? ar.landing.pricing.perYear : ar.landing.pricing.perMonth}
        </span>
      </div>
      <p className={`mt-1 text-[11px] ${featured ? 'text-blue-300' : 'text-slate-400'}`}>
        {interval === 'year'
          ? fillTemplate(ar.landing.pricing.yearlySaving, {
              amount: formatMoneyEGP(plan.priceMonthMinor * 2),
            })
          : fillTemplate(ar.landing.pricing.yearlyTotal, {
              amount: formatMoneyEGP(plan.priceYearMinor),
            })}
      </p>

      <ul
        className={`mt-5 space-y-2 border-t pt-5 text-xs ${
          featured ? 'border-white/15 text-blue-100' : 'border-slate-100 text-slate-600'
        }`}
      >
        <li className="flex items-center gap-2">
          <CheckIcon
            className={`h-3 w-3 shrink-0 ${featured ? 'text-emerald-300' : 'text-emerald-600'}`}
          />
          {plan.maxUsers === null
            ? ar.plans.usersUnlimited
            : fillTemplate(ar.plans.usersLimit, { count: plan.maxUsers })}
        </li>
        <li className="flex items-center gap-2">
          <CheckIcon
            className={`h-3 w-3 shrink-0 ${featured ? 'text-emerald-300' : 'text-emerald-600'}`}
          />
          {plan.maxLeads === null
            ? ar.plans.leadsUnlimited
            : fillTemplate(ar.plans.leadsLimit, { count: plan.maxLeads })}
        </li>
        <li className="flex items-center gap-2">
          <CheckIcon
            className={`h-3 w-3 shrink-0 ${featured ? 'text-emerald-300' : 'text-emerald-600'}`}
          />
          {fillTemplate(ar.plans.modulesLine, { count: plan.moduleCount })}
        </li>
      </ul>

      <Link
        to="/login?mode=signup"
        className={`mt-6 inline-flex h-10 items-center justify-center rounded-md text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 ${
          featured
            ? 'bg-emerald-400 text-blue-950 hover:bg-emerald-300 focus-visible:ring-emerald-300 focus-visible:ring-offset-blue-950'
            : 'bg-blue-600 text-white hover:bg-blue-500 focus-visible:ring-blue-500/40'
        }`}
      >
        {ar.landing.pricing.cta}
      </Link>
    </div>
  );
}

export function PricingSection() {
  const [interval, setInterval] = useState<BillingInterval>('month');
  const { plans } = useLandingPlans();

  return (
    <section id="pricing" className="scroll-mt-24 bg-white py-20 sm:py-24">
      <div className="mx-auto max-w-7xl px-5 sm:px-8">
        <div className="mx-auto max-w-2xl text-center">
          <p className="text-xs font-semibold tracking-wide text-blue-600">
            {ar.landing.pricing.eyebrow}
          </p>
          <h2 className="mt-3 text-2xl font-bold leading-snug text-slate-900 sm:text-3xl">
            {ar.landing.pricing.title}
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-slate-600">
            {ar.landing.pricing.subtitle}
          </p>
        </div>

        <div className="mt-8 flex justify-center">
          <div className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-50 p-1">
            {(['month', 'year'] as const).map((value) => (
              <button
                key={value}
                type="button"
                onClick={() => setInterval(value)}
                aria-pressed={interval === value}
                className={`inline-flex h-8 items-center gap-1.5 rounded-full px-4 text-xs font-semibold transition-colors ${
                  interval === value
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-500 hover:text-slate-700'
                }`}
              >
                {value === 'month' ? ar.landing.pricing.monthly : ar.landing.pricing.yearly}
                {value === 'year' ? (
                  <span className="rounded-full bg-emerald-100 px-1.5 py-0.5 text-[10px] font-medium text-emerald-700">
                    {ar.landing.pricing.yearlyHint}
                  </span>
                ) : null}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-8 grid gap-4 md:grid-cols-3">
          {plans.map((plan) => (
            <PlanCard
              key={plan.code}
              plan={plan}
              interval={interval}
              featured={plan.code === 'pro'}
            />
          ))}
        </div>

        <p className="mt-6 text-center text-xs text-slate-500">{ar.landing.pricing.trialNote}</p>
        <p className="mt-1 text-center text-xs text-slate-400">{ar.landing.pricing.paymentNote}</p>
      </div>
    </section>
  );
}
