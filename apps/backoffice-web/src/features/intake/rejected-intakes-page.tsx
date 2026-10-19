import { RefreshCw } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { PageHeader } from '../../components/page-header';
import { REJECTED_INTAKES, type Intake } from '../../mocks/data';
import { IntakeList } from './intake-list';
import { RestoreIntakeDialog } from './restore-intake-dialog';

/** Trash / Rejected intakes: requests that were not taken into the fact-check process, with the reason. */
export function RejectedIntakesPage() {
  const { t } = useTranslation();
  const [restoring, setRestoring] = useState<Intake | null>(null);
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
        rows={REJECTED_INTAKES}
        menu={(intake) => [
          {
            label: t('rejected.restore'),
            icon: <RefreshCw />,
            onSelect: () => setRestoring(intake),
          },
        ]}
      />
      <RestoreIntakeDialog
        intake={restoring}
        onClose={() => setRestoring(null)}
      />
    </div>
  );
}
