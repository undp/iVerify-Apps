import { useLanguages } from './configurations-api';

/**
 * The languages the Language support tabs of the dialogs ask for: every language but English, the one every text
 * has to be written in.
 */
export function useTranslationLanguages() {
  const languages = useLanguages();
  return (languages.data ?? []).filter((language) => language.code !== 'en');
}
