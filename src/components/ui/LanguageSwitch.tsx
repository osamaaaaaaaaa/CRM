import { setLang, t } from '../../i18n';
import { useLang } from '../../i18n/useLang';

/**
 * The language switch: it writes the choice, then reloads.
 *
 * The reload is the point. A good deal of copy is read once at import (form messages, filter
 * options, label maps), and reloading is what guarantees every one of them comes back in the
 * chosen language, today and for whatever string is added next.
 */
export function LanguageSwitch({
  className = '',
  plain = false,
}: {
  className?: string;
  /** `plain` drops the app chrome, so a page with its own stylesheet can skin the button. */
  plain?: boolean;
}) {
  const lang = useLang();
  const next = lang === 'ar' ? 'en' : 'ar';
  const label = lang === 'ar' ? t.common.switchToEnglish : t.common.switchToArabic;
  const chrome = plain
    ? ''
    : 'inline-flex h-7 items-center justify-center rounded-md border border-slate-200 bg-white px-2 text-[11px] font-semibold text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900 ';
  return (
    <button
      type="button"
      data-lang-switch=""
      onClick={() => setLang(next, { reload: true })}
      aria-label={`${t.common.language}: ${label}`}
      title={`${t.common.language}: ${label}`}
      className={`${chrome}${className}`}
      dir={next === 'ar' ? 'rtl' : 'ltr'}
    >
      {label}
    </button>
  );
}
