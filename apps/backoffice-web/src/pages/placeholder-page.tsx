import { useTranslation } from 'react-i18next';

/** A screen that is in the design and not built yet: its title, where the page title style can be seen. */
export function PlaceholderPage({ title }: { title: string }) {
  const { t } = useTranslation();
  return (
    <>
      <h1 className="text-page-title font-bold tracking-tight text-ink-soft">
        {t(title)}
      </h1>
      <p className="mt-2 text-base text-text-muted">{t('common.comingSoon')}</p>
    </>
  );
}
