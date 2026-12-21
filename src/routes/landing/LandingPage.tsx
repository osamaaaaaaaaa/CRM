import { useState } from 'react';
import { Link } from 'react-router-dom';
import '../../styles/landing.css';
import { t } from '../../i18n';
import { Brand } from '../../components/landing/Mark';
import { LanguageSwitch } from '../../components/ui/LanguageSwitch';
import { HeroWindow } from '../../components/landing/HeroWindow';
import { CloseWires, FlowWires } from '../../components/landing/Wires';
import { LedgerSection } from '../../components/landing/LedgerSection';
import { PriceTable } from '../../components/landing/PriceTable';
import { useLandingMotion } from '../../components/landing/motion';
import { CountText } from '../../components/landing/motion-figures';

const NAV_LINKS = [
  { href: '#features', label: t.landing.nav.features },
  { href: '#how', label: t.landing.nav.how },
  { href: '#pricing', label: t.landing.nav.pricing },
  { href: '#faq', label: t.landing.nav.faq },
];

function Header() {
  return (
    <header className="rw-head">
      <div className="rw-head__bar" />
      <div className="rw-wrap rw-head__in">
        <Link to="/" aria-label={t.app.title}>
          <Brand />
        </Link>

        <nav className="rw-nav">
          {NAV_LINKS.map((link) => (
            <a key={link.href} href={link.href}>
              {link.label}
            </a>
          ))}
        </nav>

        <div className="rw-head__actions">
          <details className="rw-menu">
            <summary aria-label={t.landing.nav.menu}>
              <span />
              <span />
              <span />
            </summary>
            <div className="rw-menu__list">
              {NAV_LINKS.map((link) => (
                <a key={link.href} href={link.href}>
                  {link.label}
                </a>
              ))}
              <LanguageSwitch plain className="rw-lang rw-lang--menu" />
            </div>
          </details>
          <LanguageSwitch plain className="rw-lang rw-lang--bar" />
          <Link to="/login" className="rw-head__signin">
            {t.landing.nav.signIn}
          </Link>
          <Link to="/login?mode=signup" className="rw-btn rw-btn--accent rw-btn--sm">
            {t.landing.hero.ctaPrimary}
          </Link>
        </div>
      </div>
    </header>
  );
}

function Hero() {
  const { hero } = t.landing;

  return (
    <section className="rw-hero">
      <div className="rw-wrap rw-hero__block">
        <div>
          <p className="rw-eyebrow" data-reveal>
            <i className="rw-eyebrow__mark" aria-hidden="true" />
            {hero.eyebrow}
          </p>
          <h1 className="rw-h1" data-reveal data-d="1">
            <span>{hero.titleFirst}</span>
            <span>{hero.titleSecond}</span>
            <em>
              {hero.titleEmphasis}
              <svg
                className="rw-wave"
                viewBox="0 0 340 32"
                preserveAspectRatio="none"
                aria-hidden="true"
                focusable="false"
              >
                <path
                  pathLength="1"
                  d="M6 22C33 3 61 3 88 16C116 29 143 29 171 16C198 3 226 3 254 16C281 29 309 29 336 16"
                />
              </svg>
            </em>
          </h1>

          <p className="rw-lede" data-reveal data-d="2">
            {hero.subtitle}
          </p>

          <div className="rw-cta" data-reveal data-d="3">
            <Link to="/login?mode=signup" className="rw-btn rw-btn--accent">
              {hero.ctaPrimary}
            </Link>
            <a href="#pricing" className="rw-link">
              {hero.ctaSecondary}
            </a>
          </div>
        </div>
      </div>

      <div className="rw-stage">
        <div className="rw-stage__win">
          <HeroWindow />
        </div>
        <div className="rw-wrap rw-stage__foot">
          <p className="rw-caption">{hero.caption}</p>
          <p className="rw-micro">
            <span>{hero.trustNoCard}</span>
            <span>{hero.trustIsolated}</span>
            <span>{hero.trustArabic}</span>
          </p>
        </div>
      </div>
    </section>
  );
}

function FlowSection() {
  const { flow } = t.landing;
  const [hot, setHot] = useState<number | null>(null);

  return (
    <section id="flow" className="rw-band">
      <div className="rw-wrap rw-flow">
        <div>
          <p className="rw-eyebrow" data-reveal>
            <i className="rw-eyebrow__mark" aria-hidden="true" />
            {flow.eyebrow}
          </p>
          <h2 className="rw-h2" data-reveal data-d="1">
            {flow.title}
          </h2>
          <p className="rw-body" data-reveal data-d="2">
            {flow.body}
          </p>
          <p className="rw-caption">{flow.note}</p>
        </div>

        <div className="rw-diagram">
          <div className="rw-streams">
            {flow.streams.map((stream, index) => (
              <div
                className="rw-stream"
                key={stream.name}
                data-reveal
                data-hot={hot === index ? '1' : undefined}
                tabIndex={0}
                onMouseEnter={() => setHot(index)}
                onMouseLeave={() => setHot(null)}
                onFocus={() => setHot(index)}
                onBlur={() => setHot(null)}
              >
                <span className="rw-stream__name">{stream.name}</span>
                <span className="rw-stream__n rw-num">
                  <CountText text={stream.count} />
                </span>
              </div>
            ))}
          </div>

          <FlowWires active={hot} />

          <div className="rw-diagram__box">
            <span className="rw-sheet__label">{flow.boxLabel}</span>
            <div className="rw-diagram__total rw-num">
              <CountText text={flow.boxTotal} />
            </div>
            <div className="rw-diagram__unit">{flow.boxUnit}</div>
          </div>
        </div>
      </div>
    </section>
  );
}

function HowSection() {
  const { how } = t.landing;

  return (
    <section id="how" className="rw-sec">
      <div className="rw-wrap">
        <div className="rw-sec__head rw-sec__head--stack">
          <div>
            <p className="rw-eyebrow" data-reveal>
              <i className="rw-eyebrow__mark" aria-hidden="true" />
              {how.eyebrow}
            </p>
            <h2 className="rw-h2" data-reveal data-d="1">
              {how.title}
            </h2>
          </div>
          <div>
            <p className="rw-body" data-reveal data-d="2">
              {how.body}
            </p>
          </div>
        </div>

        <div className="rw-steps">
          {how.steps.map((step, index) => (
            <div className="rw-step" key={step.title} data-reveal>
              <span className="rw-step__n rw-num">{String(index + 1).padStart(2, '0')}</span>
              <h3 className="rw-step__t">{step.title}</h3>
              <p className="rw-step__b">{step.body}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function FaqSection() {
  const { faq } = t.landing;

  return (
    <section id="faq" className="rw-sec rw-sec--rules">
      <div className="rw-wrap">
        <div className="rw-sec__head rw-sec__head--center">
          <div>
            <p className="rw-eyebrow" data-reveal>
              <i className="rw-eyebrow__mark" aria-hidden="true" />
              {faq.eyebrow}
            </p>
            <h2 className="rw-h2" data-reveal data-d="1">
              {faq.title}
            </h2>
          </div>
          <div>
            <p className="rw-body" data-reveal data-d="2">
              {faq.subtitle}
            </p>
          </div>
        </div>

        <div className="rw-faq">
          {faq.items.map((item) => (
            <details key={item.question} data-reveal>
              <summary>{item.question}</summary>
              <p className="rw-faq__a">{item.answer}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}

function ClosingSection() {
  const { finalCta } = t.landing;

  return (
    <section className="rw-close">
      <CloseWires />
      <div className="rw-wrap rw-close__in">
        <div>
          <h2 data-reveal>{finalCta.title}</h2>
          <p data-reveal data-d="1">
            {finalCta.body}
          </p>
        </div>
        <div data-reveal data-d="2">
          <Link to="/login?mode=signup" className="rw-btn rw-btn--accent">
            {finalCta.primary}
          </Link>
          <p className="rw-close__links">
            <Link to="/login">{finalCta.secondary}</Link>
          </p>
        </div>
      </div>
    </section>
  );
}

function Footer() {
  const { footer } = t.landing;

  return (
    <footer className="rw-foot">
      <div className="rw-wrap">
        <div className="rw-foot__grid">
          <div>
            <Brand />
            <p className="rw-foot__tag">{footer.tagline}</p>
          </div>

          <div>
            <h3>{footer.productTitle}</h3>
            <ul>
              <li>
                <a href="#features">{footer.features}</a>
              </li>
              <li>
                <a href="#pricing">{footer.pricing}</a>
              </li>
              <li>
                <a href="#faq">{footer.faq}</a>
              </li>
            </ul>
          </div>

          <div>
            <h3>{footer.accountTitle}</h3>
            <ul>
              <li>
                <Link to="/login">{footer.login}</Link>
              </li>
              <li>
                <Link to="/login?mode=signup">{footer.signup}</Link>
              </li>
            </ul>
          </div>
        </div>

        <div className="rw-foot__base">
          <span>{footer.rights}</span>
          <span>{footer.dataNote}</span>
        </div>
      </div>
    </footer>
  );
}

/**
 * The public front door. It is a static page: no query beyond the live plan
 * prices, no session read, so a visitor on a slow phone gets the headline before
 * any network round trip. `App` sends a signed-in user past it to the workspace.
 */
export function LandingPage() {
  const root = useLandingMotion<HTMLDivElement>();

  return (
    <div className="rw" ref={root}>
      <Header />
      <main>
        <Hero />
        <FlowSection />
        <LedgerSection />
        <HowSection />
        <PriceTable />
        <FaqSection />
        <ClosingSection />
      </main>
      <Footer />
    </div>
  );
}
