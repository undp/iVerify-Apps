import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import en from './locales/en.json';
import es from './locales/es.json';
import fr from './locales/fr.json';

/** The three languages whose interface text is delivered. Languages an admin adds fall back to their base language. */
export const LANGUAGES = ['en', 'fr', 'es'] as const;
export type Language = string;

const STORAGE_KEY = 'iverify.language';

/** The shape of a language code an admin can add (the same rule the API holds them to) */
const CODE = /^[a-z]{2,3}(-[a-z0-9]{2,8}){0,2}$/;

const remembered = (): Language => {
  try {
    const value = window.localStorage.getItem(STORAGE_KEY);
    if (value && CODE.test(value)) return value;
  } catch {
    // storage refused: start in English
  }
  return 'en';
};

/** The base language of each language the API knows, to follow when a text is missing */
const bases = new Map<string, string | null>();

/** Where to look for a text a language does not have: its base language, that one's base, and so on, then English. */
const fallbackChain = (code: string): string[] => {
  const chain: string[] = [];
  let next = bases.get(code);
  while (next && next !== code && !chain.includes(next)) {
    chain.push(next);
    next = bases.get(next);
  }
  if (!chain.includes('en')) chain.push('en');
  return chain;
};

i18n.use(initReactI18next).init({
  resources: {
    en: { translation: en },
    fr: { translation: fr },
    es: { translation: es },
  },
  lng: remembered(),
  fallbackLng: fallbackChain,
  // The codes are lower case everywhere ("pt-cv"), also in what the API is asked for
  lowerCaseLng: true,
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

/** Opens the interface in the language an account has chosen, if it looks like a language code; otherwise leaves it as it is. */
export function applyAccountLanguage(
  language: string | null | undefined,
): void {
  if (language && CODE.test(language)) setLanguage(language);
}

const added = new Set<string>();

/**
 * Tells the interface which languages exist and what each one's base language is. A language an admin added has no
 * interface text of its own, so it shows its base language's and, last, English. It is given a small bundle of its own
 * (its name) so that the app counts it as the language in use, and asks the API for its texts.
 */
export function registerLanguages(
  languages: { code: string; name: string; baseLanguageCode?: string | null }[],
): void {
  bases.clear();
  for (const language of languages) {
    bases.set(language.code, language.baseLanguageCode ?? null);
  }
  const codes = new Set(languages.map((language) => language.code));
  for (const code of added) {
    if (!codes.has(code)) {
      i18n.removeResourceBundle(code, 'translation');
      added.delete(code);
    }
  }
  for (const language of languages) {
    if ((LANGUAGES as readonly string[]).includes(language.code)) continue;
    i18n.addResourceBundle(
      language.code,
      'translation',
      { language: { names: { [language.code]: language.name } } },
      true,
      true,
    );
    added.add(language.code);
  }
  // The language in use may have just become known (or its base changed): read its texts again
  if (added.has(i18n.language)) void i18n.changeLanguage(i18n.language);
}

export default i18n;
