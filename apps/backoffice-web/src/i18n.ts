import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import en from './locales/en.json';
import es from './locales/es.json';
import fr from './locales/fr.json';

/** The three delivered languages. Admin-added languages will be loaded from the API, falling back to their base language. */
export const LANGUAGES = ['en', 'fr', 'es'] as const;
export type Language = (typeof LANGUAGES)[number];

const STORAGE_KEY = 'iverify.language';

const remembered = (): Language => {
  try {
    const value = window.localStorage.getItem(STORAGE_KEY);
    if (value && (LANGUAGES as readonly string[]).includes(value)) {
      return value as Language;
    }
  } catch {
    // storage refused: start in English
  }
  return 'en';
};

i18n.use(initReactI18next).init({
  resources: {
    en: { translation: en },
    fr: { translation: fr },
    es: { translation: es },
  },
  lng: remembered(),
  fallbackLng: 'en',
  interpolation: { escapeValue: false },
});

// The page says which language it is in, for screen readers and for the browser's own tools
i18n.on('languageChanged', (language) => {
  document.documentElement.lang = language;
});
document.documentElement.lang = i18n.language;

/** Switches the interface language and remembers the choice on this device. */
export function setLanguage(language: Language): void {
  void i18n.changeLanguage(language);
  try {
    window.localStorage.setItem(STORAGE_KEY, language);
  } catch {
    // not remembered
  }
}

/** Opens the interface in the language an account has chosen, if it is one this app has; otherwise leaves it as it is. */
export function applyAccountLanguage(
  language: string | null | undefined,
): void {
  if (language && (LANGUAGES as readonly string[]).includes(language)) {
    setLanguage(language as Language);
  }
}

export default i18n;
