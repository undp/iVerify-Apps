import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { useLanguages } from '../features/configurations/configurations-api';
import { registerLanguages, setLanguage } from '../i18n';

/**
 * Keeps the interface in step with the configured languages: teaches it each language's base language, and moves
 * to the default language when the one in use has been removed. It shows nothing.
 */
export function LanguageSync() {
  const { i18n } = useTranslation();
  const languages = useLanguages();
  const list = languages.data;
  const current = i18n.language;

  useEffect(() => {
    if (list) registerLanguages(list);
  }, [list]);

  useEffect(() => {
    if (!list || list.some((language) => language.code === current)) return;
    setLanguage(list.find((language) => language.isDefault)?.code ?? 'en');
  }, [list, current]);

  return null;
}
