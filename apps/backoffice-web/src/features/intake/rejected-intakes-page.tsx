import { RefreshCw } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../auth/auth-context';
import { PageHeader } from '../../components/page-header';
import type { IntakeItem } from './intake-api';
import { IntakeList } from './intake-list';
import { RestoreIntakeDialog } from './restore-intake-dialog';

/** Trash / Rejected intakes: requests that were not taken into the fact-check process, with the reason. */
export function RejectedIntakesPage() {
  const { t } = useTranslation();
  const { can } = useAuth();
  const [restoring, setRestoring] = useState<IntakeItem | null>(null);
  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        crumbs={[
          { label: t('nav.trash') },
          { label: t('nav.rejectedIntakes') },
        ]}
        title={t('rejected.title')}
        description={t('rejected.description')}
      />
      <IntakeList
        state="REJECTED"
        menu={(intake) =>
          can('intake.manage')
            ? [
                {
                  label: t('rejected.restore'),
                  icon: <RefreshCw />,
                  onSelect: () => setRestoring(intake),
                },
              ]
            : []
        }
      />
      <RestoreIntakeDialog
        intake={restoring}
        onClose={() => setRestoring(null)}
      />
    </div>
  );
}
