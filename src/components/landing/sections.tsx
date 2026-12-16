import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ar } from '../../i18n/ar';
import { CheckIcon, PlusIcon } from '../ui/Icons';
import {
  CallVisual,
  CollectionsVisual,
  InventoryVisual,
  InvoiceVisual,
  ModulesVisual,
  PermissionsVisual,
  PipelineVisual,
  ReportsVisual,
} from './FeatureVisuals';

function SectionHeading({
  eyebrow,
  title,
  subtitle,
  tone = 'light',
}: {
  eyebrow: string;
  title: string;
  subtitle: string;
  tone?: 'light' | 'dark';
}) {
  return (
    <div className="mx-auto max-w-2xl text-center">
      <p
        className={`text-xs font-semibold tracking-wide ${
          tone === 'dark' ? 'text-emerald-300' : 'text-blue-600'
        }`}
      >
        {eyebrow}
      </p>
      <h2
        className={`mt-3 text-2xl font-bold leading-snug sm:text-3xl ${
          tone === 'dark' ? 'text-white' : 'text-slate-900'
        }`}
      >
        {title}
      </h2>
      <p
        className={`mt-3 text-sm leading-relaxed ${
          tone === 'dark' ? 'text-blue-200' : 'text-slate-600'
        }`}
      >
        {subtitle}
      </p>
    </div>
  );
}

function LeadsVisual() {
  const statuses = Object.values(ar.leads.statuses).slice(0, 3);

  return (
    <div className="space-y-1.5">
      {statuses.map((status, index) => (
        <div
          key={status}
          className="flex items-center justify-between gap-2 rounded-md border border-slate-200 bg-white px-2 py-1.5"
        >
          <span className="flex items-center gap-1.5 text-[9px] font-medium text-slate-600">
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                ['bg-sky-500', 'bg-amber-500', 'bg-blue-500'][index] ?? 'bg-slate-400'
              }`}
            />
            {status}
          </span>
          <span className="text-[9px] tabular-nums text-slate-400">{index + 2}</span>
        </div>
      ))}
    </div>
  );
}

interface FeatureCell {
  key: string;
  title: string;
  body: string;
  visual: ReactNode;
  span: string;
}

const FEATURES: FeatureCell[] = [
  {
    key: 'pipeline',
    title: ar.landing.features.pipelineTitle,
    body: ar.landing.features.pipelineBody,
    visual: <PipelineVisual />,
    span: 'md:col-span-4',
  },
  {
    key: 'calls',
    title: ar.landing.features.callsTitle,
    body: ar.landing.features.callsBody,
    visual: <CallVisual />,
    span: 'md:col-span-2',
  },
  {
    key: 'quotes',
    title: ar.landing.features.quotesTitle,
    body: ar.landing.features.quotesBody,
    visual: <InvoiceVisual />,
    span: 'md:col-span-3',
  },
  {
    key: 'collections',
    title: ar.landing.features.collectionsTitle,
    body: ar.landing.features.collectionsBody,
    visual: <CollectionsVisual />,
    span: 'md:col-span-3',
  },
  {
    key: 'inventory',
    title: ar.landing.features.inventoryTitle,
    body: ar.landing.features.inventoryBody,
    visual: <InventoryVisual />,
    span: 'md:col-span-2',
  },
  {
    key: 'reports',
    title: ar.landing.features.reportsTitle,
    body: ar.landing.features.reportsBody,
    visual: <ReportsVisual />,
    span: 'md:col-span-2',
  },
  {
    key: 'permissions',
    title: ar.landing.features.permissionsTitle,
    body: ar.landing.features.permissionsBody,
    visual: <PermissionsVisual />,
    span: 'md:col-span-2',
  },
  {
    key: 'modules',
    title: ar.landing.features.modulesTitle,
    body: ar.landing.features.modulesBody,
    visual: <ModulesVisual />,
    span: 'md:col-span-3',
  },
  {
    key: 'leads',
    title: ar.landing.features.leadsTitle,
    body: ar.landing.features.leadsBody,
    visual: <LeadsVisual />,
    span: 'md:col-span-3',
  },
];

export function FeaturesSection() {
  return (
    <section id="features" className="scroll-mt-20 bg-[#F6F8FB] py-20 sm:py-24">
      <div className="mx-auto max-w-7xl px-5 sm:px-8">
        <SectionHeading
          eyebrow={ar.landing.features.eyebrow}
          title={ar.landing.features.title}
          subtitle={ar.landing.features.subtitle}
        />

        <div className="mt-10 grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-6">
          {FEATURES.map((cell) => (
            <article
              key={cell.key}
              className={`flex flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition-shadow duration-300 hover:shadow-md ${cell.span}`}
            >
              <h3 className="text-sm font-bold text-slate-900">{cell.title}</h3>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-600">{cell.body}</p>
              <div className="mt-4 flex grow flex-col justify-end">{cell.visual}</div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}

export function HowSection() {
  const steps = [
    { title: ar.landing.how.setupTitle, body: ar.landing.how.setupBody },
    { title: ar.landing.how.loadTitle, body: ar.landing.how.loadBody },
    { title: ar.landing.how.closeTitle, body: ar.landing.how.closeBody },
  ];

  return (
    <section id="how" className="scroll-mt-20 bg-white py-20 sm:py-24">
      <div className="mx-auto max-w-7xl px-5 sm:px-8">
        <SectionHeading
          eyebrow={ar.landing.how.eyebrow}
          title={ar.landing.how.title}
          subtitle={ar.landing.how.subtitle}
        />

        <ol className="mt-12 grid gap-6 md:grid-cols-3">
          {steps.map((step, index) => (
            <li key={step.title} className="relative rounded-2xl bg-slate-50 p-6">
              <div className="flex items-center gap-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-blue-600 text-sm font-bold text-white">
                  {index + 1}
                </span>
                <span
                  aria-hidden="true"
                  className="hidden h-px grow bg-gradient-to-l from-slate-200 to-transparent md:block"
                />
              </div>
              <h3 className="mt-4 text-sm font-bold text-slate-900">{step.title}</h3>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-600">{step.body}</p>
            </li>
          ))}
        </ol>

        <p className="mx-auto mt-8 flex max-w-2xl items-start justify-center gap-2 text-center text-xs leading-relaxed text-slate-500">
          <CheckIcon className="mt-0.5 h-3 w-3 shrink-0 text-emerald-600" />
          {ar.landing.how.note}
        </p>
      </div>
    </section>
  );
}

export function FaqSection() {
  const items = [
    { question: ar.landing.faq.cardQuestion, answer: ar.landing.faq.cardAnswer },
    { question: ar.landing.faq.stopQuestion, answer: ar.landing.faq.stopAnswer },
    { question: ar.landing.faq.payQuestion, answer: ar.landing.faq.payAnswer },
    { question: ar.landing.faq.dataQuestion, answer: ar.landing.faq.dataAnswer },
  ];

  return (
    <section id="faq" className="scroll-mt-20 bg-[#F6F8FB] py-20 sm:py-24">
      <div className="mx-auto max-w-7xl px-5 sm:px-8">
        <SectionHeading
          eyebrow={ar.landing.faq.eyebrow}
          title={ar.landing.faq.title}
          subtitle={ar.landing.faq.subtitle}
        />

        <div className="mt-10 grid gap-3 md:grid-cols-2">
          {items.map((item) => (
            <div key={item.question} className="rounded-2xl border border-slate-200 bg-white p-5">
              <h3 className="flex items-start gap-2 text-sm font-bold text-slate-900">
                <PlusIcon className="mt-1 h-3 w-3 shrink-0 text-blue-600" />
                {item.question}
              </h3>
              <p className="mt-2 text-xs leading-relaxed text-slate-600">{item.answer}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

export function FinalCtaSection() {
  return (
    <section className="bg-blue-950 py-16 sm:py-20">
      <div className="mx-auto flex max-w-4xl flex-col items-center px-5 text-center sm:px-8">
        <h2 className="text-2xl font-bold leading-snug text-white sm:text-3xl">
          {ar.landing.finalCta.title}
        </h2>
        <p className="mt-3 text-sm text-blue-200">{ar.landing.finalCta.body}</p>
        <div className="mt-7 flex w-full flex-col gap-3 sm:w-auto sm:flex-row">
          <Link
            to="/login?mode=signup"
            className="inline-flex h-11 items-center justify-center rounded-md bg-emerald-400 px-6 text-sm font-bold text-blue-950 transition-colors hover:bg-emerald-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300 focus-visible:ring-offset-2 focus-visible:ring-offset-blue-950"
          >
            {ar.landing.finalCta.primary}
          </Link>
          <Link
            to="/login"
            className="inline-flex h-11 items-center justify-center rounded-md border border-white/20 px-6 text-sm font-semibold text-white transition-colors hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40"
          >
            {ar.landing.finalCta.secondary}
          </Link>
        </div>
      </div>
    </section>
  );
}
