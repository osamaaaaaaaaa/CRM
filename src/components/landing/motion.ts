/**
 * The page's motion, in one place, with no animation library.
 *
 * Everything here is additive: the markup renders in its final state, and the
 * browser only hides-and-reveals it when JS is running and the visitor has not
 * asked for less motion. With JS off, or under prefers-reduced-motion, none of
 * the hiding classes exist and the page is simply the finished page.
 */

import { useLayoutEffect, useRef } from 'react';

export function motionAllowed() {
  if (typeof window === 'undefined') return false;
  if (!('IntersectionObserver' in window)) return false;
  return !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** Reveals [data-reveal] blocks once as they arrive, marks the section the
 *  visitor is in, and drifts the paper stack a few pixels on scroll. */
export function useLandingMotion<T extends HTMLElement>() {
  const root = useRef<T>(null);

  useLayoutEffect(() => {
    const el = root.current;
    if (!el || !motionAllowed()) return;

    el.classList.add('rw-anim');

    const arrivals = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          entry.target.classList.add('is-in');
          arrivals.unobserve(entry.target);
        }
      },
      { rootMargin: '0px 0px -10% 0px', threshold: 0.06 }
    );
    el.querySelectorAll('[data-reveal], [data-rule]').forEach((node) => arrivals.observe(node));

    const links = Array.from(el.querySelectorAll<HTMLAnchorElement>('.rw-nav a[href^="#"]'));
    const spy = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          const href = `#${entry.target.id}`;
          for (const link of links) {
            const on = link.getAttribute('href') === href;
            link.classList.toggle('is-current', on);
            if (on) link.setAttribute('aria-current', 'true');
            else link.removeAttribute('aria-current');
          }
        }
      },
      { rootMargin: '-45% 0px -50% 0px' }
    );
    el.querySelectorAll('section[id]').forEach((node) => spy.observe(node));

    const stage = el.querySelector<HTMLElement>('.rw-stage');
    let frame = 0;
    const drift = () => {
      frame = 0;
      if (!stage) return;
      const y = Math.min(18, Math.max(0, window.scrollY * 0.05));
      stage.style.setProperty('--drift', `${y.toFixed(1)}px`);
    };
    const onScroll = () => {
      if (frame) return;
      frame = requestAnimationFrame(drift);
    };
    if (stage) {
      window.addEventListener('scroll', onScroll, { passive: true });
      drift();
    }

    return () => {
      arrivals.disconnect();
      spy.disconnect();
      window.removeEventListener('scroll', onScroll);
      if (frame) cancelAnimationFrame(frame);
    };
  }, []);

  return root;
}
