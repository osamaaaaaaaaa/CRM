import { useLayoutEffect, useRef, useState } from 'react';
import { motionAllowed } from './motion';

/** A figure that counts up once, the first time it is on screen. Renders its
 *  final value on the server pass and whenever motion is off. */
export function Count({ value, suffix = '' }: { value: number; suffix?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [shown, setShown] = useState(value);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || !motionAllowed()) return;

    let frame = 0;
    let started = false;
    const run = () => {
      if (started) return;
      started = true;
      const from = performance.now();
      setShown(0);
      const tick = (now: number) => {
        const p = Math.min(1, (now - from) / 420);
        const eased = 1 - (1 - p) ** 3;
        setShown(Math.round(value * eased));
        if (p < 1) frame = requestAnimationFrame(tick);
      };
      frame = requestAnimationFrame(tick);
    };

    const box = el.getBoundingClientRect();
    if (box.top < window.innerHeight && box.bottom > 0) {
      run();
      return () => cancelAnimationFrame(frame);
    }

    const io = new IntersectionObserver(
      (entries) => {
        if (!entries[0]?.isIntersecting) return;
        io.disconnect();
        run();
      },
      { threshold: 0.4 }
    );
    io.observe(el);
    return () => {
      io.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [value]);

  return (
    <span ref={ref}>
      {shown}
      {suffix}
    </span>
  );
}

/** A figure kept in the copy as text, counted when it is a plain number. */
export function CountText({ text }: { text: string }) {
  const match = /^(\d+)(.*)$/.exec(text.trim());
  if (!match) return <>{text}</>;
  return <Count value={Number(match[1])} suffix={match[2]} />;
}
