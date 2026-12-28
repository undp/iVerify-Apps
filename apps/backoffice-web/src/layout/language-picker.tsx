import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import chevronDown from '../assets/chevron-down.svg';
import { useInterfaceLanguages } from '../api/interface-languages';
import { setLanguage } from '../i18n';

/** The "EN" with a chevron in the header: opens a short list of the interface languages. */
export function LanguagePicker() {
  const { t, i18n } = useTranslation();
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const languages = useInterfaceLanguages();
  const current = i18n.resolvedLanguage ?? 'en';

  useEffect(() => {
    if (!open) return;
    const close = (event: Event) => {
      if (
        event instanceof KeyboardEvent
          ? event.key === 'Escape'
          : !root.current?.contains(event.target as Node)
      ) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', close);
    return () => {
      document.removeEventListener('mousedown', close);
      document.removeEventListener('keydown', close);
    };
  }, [open]);

  return (
    <div ref={root} className="relative">
      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={t('language.label')}
        onClick={() => setOpen((value) => !value)}
        className="flex items-center text-sm font-medium text-ink-soft"
      >
        {current.toUpperCase()}
        <span className="flex w-5 justify-center pl-1" aria-hidden="true">
          <img src={chevronDown} alt="" width={8} height={5} />
        </span>
      </button>
      {open && (
        <ul
          role="listbox"
          aria-label={t('language.label')}
          className="absolute right-0 z-20 mt-2 w-max min-w-36 max-w-64 rounded-lg border border-line bg-white py-1 shadow-float-sm"
        >
          {languages.map(({ code: language, name }) => (
            <li
              key={language}
              role="option"
              aria-selected={language === current}
            >
              <button
                type="button"
                onClick={() => {
                  setLanguage(language);
                  setOpen(false);
                }}
                className={`flex w-full items-center justify-between gap-4 px-3 py-2 text-left text-sm hover:bg-surface ${
                  language === current
                    ? 'font-semibold text-primary'
                    : 'text-ink-soft'
                }`}
              >
                {name}
                <span className="shrink-0 text-xs whitespace-nowrap text-text-subtle">
                  {language.toUpperCase()}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
