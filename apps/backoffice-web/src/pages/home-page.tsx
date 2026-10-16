import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { graphql } from '../gql';
import { execute } from '../graphql/execute';

const HealthQuery = graphql(`
  query Health {
    health {
      status
      database
    }
  }
`);

/** Placeholder start page: proves the app reaches the API until the real screens arrive. */
export function HomePage() {
  const { t } = useTranslation();
  const health = useQuery({
    queryKey: ['health'],
    queryFn: () => execute(HealthQuery),
  });

  return (
    <main className="mx-auto flex min-h-screen max-w-xl flex-col justify-center gap-4 px-4">
      <h1 className="text-3xl font-semibold">{t('app.title')}</h1>
      <p className="text-gray-600" role="status">
        {health.isPending && t('health.checking')}
        {health.isError && t('health.unreachable')}
        {health.data &&
          t('health.result', {
            status: health.data.health.status,
            database: health.data.health.database,
          })}
      </p>
    </main>
  );
}
