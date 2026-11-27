import { useTranslation } from 'react-i18next';
import { useLanguages } from '../features/configurations/configurations-api';
import { LANGUAGES } from '../i18n';

/**
 * The languages the interface can be opened in: the ones the admins have set up in Configurations (the delivered three
 * and any they added), or the delivered three while the list is not there.
 */
export function useInterfaceLanguages(): { code: string; name: string }[] {
  const { t } = useTranslation();
  const languages = useLanguages();
  const delivered = (code: string) =>
    (LANGUAGES as readonly string[]).includes(code);
  return (
    // The delivered languages are named in the interface texts; an added one is named as the admin wrote it
    languages.data?.map(({ code, name }) => ({
      code,
      name: delivered(code) ? t(`language.names.${code}`) : name,
    })) ??
    LANGUAGES.map((code) => ({ code, name: t(`language.names.${code}`) }))
  );
}
