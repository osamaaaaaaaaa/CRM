import { Link } from 'react-router-dom';
import { ar } from '../../i18n/ar';
import { CheckIcon } from '../../components/ui/Icons';
import { ProductWindow } from '../../components/landing/ProductWindow';
import { PricingSection } from '../../components/landing/PricingSection';
import {
  FaqSection,
  FeaturesSection,
  FinalCtaSection,
  HowSection,
} from '../../components/landing/sections';

const GRID_STYLE = {
  backgroundImage:
    'linear-gradient(to right, rgba(255,255,255,0.055) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.055) 1px, transparent 1px)',
  backgroundSize: '56px 56px',
  maskImage: 'radial-gradient(ellipse 70% 60% at 50% 0%, black, transparent)',
  WebkitMaskImage: 'radial-gradient(ellipse 70% 60% at 50% 0%, black, transparent)',
};

const NAV_LINKS = [
  { href: '#features', label: ar.landing.nav.features },
  { href: '#how', label: ar.landing.nav.how },
  { href: '#pricing', label: ar.landing.nav.pricing },
  { href: '#faq', label: ar.landing.nav.faq },
];

function Brand({ tone }: { tone: 'dark' | 'light' }) {
  return (
    <span className="flex items-center gap-2.5">
      <img src="/logo.png" alt="" className="h-9 w-9 rounded-lg shadow-sm" />
      <span>
        <span
          className={`block text-sm font-bold leading-tight ${
            tone === 'dark' ? 'text-white' : 'text-slate-900'
          }`}
        >
          {ar.app.title}
        </span>
        <span
          className={`block text-[10px] ${tone === 'dark' ? 'text-blue-300' : 'text-slate-500'}`}
        >
          {ar.app.subtitle}
        </span>
      </span>
    </span>
  );
}

function Header() {
  return (
    <header className="sticky top-0 z-40 border-b border-white/10 bg-blue-950/85 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-5 sm:px-8">
        <Link
          to="/"
          className="rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300"
        >
          <Brand tone="dark" />
        </Link>

        <nav className="hidden items-center gap-7 lg:flex">
          {NAV_LINKS.map((link) => (
            <a
              key={link.href}
              href={link.href}
              className="text-xs font-medium text-blue-200 transition-colors hover:text-white"
            >
              {link.label}
            </a>
          ))}
        </nav>

        <div className="flex items-center gap-2">
          <Link
            to="/login"
            className="rounded-md px-2 py-1.5 text-[11px] font-medium text-blue-100 transition-colors hover:text-white sm:text-xs"
          >
            {ar.landing.nav.signIn}
          </Link>
          <Link
            to="/login?mode=signup"
            className="inline-flex h-9 items-center rounded-md bg-emerald-400 px-4 text-xs font-bold text-blue-950 transition-colors hover:bg-emerald-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300 focus-visible:ring-offset-2 focus-visible:ring-offset-blue-950"
          >
            {ar.landing.nav.start}
          </Link>
        </div>
      </div>
    </header>
  );
}

function Hero() {
  const trust = [
    ar.landing.hero.trustNoCard,
    ar.landing.hero.trustIsolated,
    ar.landing.hero.trustArabic,
  ];

  return (
    <section className="relative overflow-hidden bg-blue-950 pb-24 pt-14 text-white sm:pt-20 lg:pb-44">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0" style={GRID_STYLE} />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-40 start-1/4 h-96 w-96 rounded-full bg-blue-600/25 blur-[120px]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-32 end-0 h-80 w-80 rounded-full bg-emerald-400/15 blur-[110px]"
      />

      <div className="relative mx-auto grid max-w-7xl items-center gap-16 px-5 sm:px-8 lg:grid-cols-[1fr_1.12fr] lg:gap-12">
        <div className="animate-card-rise">
          <p className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-3 py-1 text-[11px] font-medium text-blue-100">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
            {ar.landing.hero.eyebrow}
          </p>

          <h1 className="mt-5 text-3xl font-bold leading-[1.3] tracking-tight sm:text-4xl lg:text-[2.9rem]">
            <span className="block text-white">{ar.landing.hero.titleFirst}</span>
            <span className="block text-emerald-300">{ar.landing.hero.titleSecond}</span>
          </h1>

          <p className="mt-5 max-w-xl text-sm leading-relaxed text-blue-200 sm:text-[15px]">
            {ar.landing.hero.subtitle}
          </p>

          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <Link
              to="/login?mode=signup"
              className="inline-flex h-12 items-center justify-center rounded-md bg-emerald-400 px-7 text-sm font-bold text-blue-950 shadow-lg shadow-emerald-500/20 transition-all hover:bg-emerald-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300 focus-visible:ring-offset-2 focus-visible:ring-offset-blue-950"
            >
              {ar.landing.hero.ctaPrimary}
            </Link>
            <a
              href="#pricing"
              className="inline-flex h-12 items-center justify-center rounded-md border border-white/20 px-7 text-sm font-semibold text-white transition-colors hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40"
            >
              {ar.landing.hero.ctaSecondary}
            </a>
          </div>

          <ul className="mt-7 flex flex-wrap gap-x-5 gap-y-2">
            {trust.map((item) => (
              <li key={item} className="flex items-center gap-1.5 text-[11px] text-blue-200">
                <CheckIcon className="h-3 w-3 text-emerald-400" />
                {item}
              </li>
            ))}
          </ul>
        </div>

        <div className="animate-card-rise stagger-2">
          <ProductWindow />
        </div>
      </div>
    </section>
  );
}

function BuiltFor() {
  return (
    <div className="border-b border-slate-200 bg-white py-6">
      <div className="mx-auto flex max-w-7xl flex-col items-center gap-3 px-5 sm:flex-row sm:justify-between sm:px-8">
        <p className="text-xs font-medium text-slate-500">{ar.landing.hero.builtForLabel}</p>
        <div className="flex flex-wrap justify-center gap-2">
          {Object.values(ar.businessTypes).map((type) => (
            <span
              key={type}
              className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-[11px] font-medium text-slate-600"
            >
              {type}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}

function Footer() {
  return (
    <footer className="border-t border-slate-200 bg-white pb-10 pt-12">
      <div className="mx-auto grid max-w-7xl gap-8 px-5 sm:grid-cols-2 sm:px-8 lg:grid-cols-4">
        <div className="lg:col-span-2">
          <Brand tone="light" />
          <p className="mt-3 max-w-sm text-xs leading-relaxed text-slate-500">
            {ar.landing.footer.tagline}
          </p>
          <p className="mt-2 max-w-sm text-[11px] leading-relaxed text-slate-400">
            {ar.landing.footer.dataNote}
          </p>
        </div>

        <div>
          <p className="text-xs font-bold text-slate-900">{ar.landing.footer.productTitle}</p>
          <ul className="mt-3 space-y-2">
            <li>
              <a href="#features" className="text-xs text-slate-500 hover:text-blue-600">
                {ar.landing.footer.features}
              </a>
            </li>
            <li>
              <a href="#pricing" className="text-xs text-slate-500 hover:text-blue-600">
                {ar.landing.footer.pricing}
              </a>
            </li>
            <li>
              <a href="#faq" className="text-xs text-slate-500 hover:text-blue-600">
                {ar.landing.footer.faq}
              </a>
            </li>
          </ul>
        </div>

        <div>
          <p className="text-xs font-bold text-slate-900">{ar.landing.footer.accountTitle}</p>
          <ul className="mt-3 space-y-2">
            <li>
              <Link to="/login" className="text-xs text-slate-500 hover:text-blue-600">
                {ar.landing.footer.login}
              </Link>
            </li>
            <li>
              <Link to="/login?mode=signup" className="text-xs text-slate-500 hover:text-blue-600">
                {ar.landing.footer.signup}
              </Link>
            </li>
          </ul>
        </div>
      </div>

      <div className="mx-auto mt-10 max-w-7xl border-t border-slate-100 px-5 pt-6 text-[11px] text-slate-400 sm:px-8">
        {ar.landing.footer.rights}
      </div>
    </footer>
  );
}

/**
 * The public front door. It is a static page: no query, no session read, so a visitor on a
 * slow phone gets the headline before any network round trip. `App` sends a signed-in user
 * past it to the workspace, so the app's own landing spot does not change.
 */
export function LandingPage() {
  return (
    <div className="min-h-screen bg-white">
      <Header />
      <main>
        <Hero />
        <BuiltFor />
        <FeaturesSection />
        <HowSection />
        <PricingSection />
        <FaqSection />
        <FinalCtaSection />
      </main>
      <Footer />
    </div>
  );
}
