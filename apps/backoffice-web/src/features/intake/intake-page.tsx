import { Check, X } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../auth/auth-context';
import type { MenuItem } from '../../components/dropdown-menu';
import { PageHeader } from '../../components/page-header';
import { AdmitDialog } from './admit-dialog';
import type { IntakeItem } from './intake-api';
import { IntakeDetailsDialog } from './intake-details-dialog';
import { IntakeList } from './intake-list';
import { RejectDialog } from './reject-dialog';

/** Intake: the claims that came in and are waiting to be admitted or rejected (design frame "Intake"). */
export function IntakePage() {
  const { t } = useTranslation();
  const { can } = useAuth();
  const [viewing, setViewing] = useState<IntakeItem | null>(null);
  const [admitting, setAdmitting] = useState<IntakeItem | null>(null);
  const [rejecting, setRejecting] = useState<IntakeItem | null>(null);

  const menu = (intake: IntakeItem): MenuItem[] =>
    can('intake.manage')
      ? [
          {
            label: t('intake.menu.admit'),
            icon: <Check />,
            onSelect: () => setAdmitting(intake),
          },
          {
            label: t('intake.menu.reject'),
            icon: <X />,
            danger: true,
            onSelect: () => setRejecting(intake),
          },
        ]
      : [];

  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        title={t('intake.title')}
        description={t('intake.description')}
      />
      <IntakeList state="NEW" menu={menu} onOpen={setViewing} />
      <IntakeDetailsDialog
        intake={viewing}
        onClose={() => setViewing(null)}
        onAdmit={
          can('intake.manage')
            ? (intake) => {
                setViewing(null);
                setAdmitting(intake);
              }
            : undefined
        }
        onReject={
          can('intake.manage')
            ? (intake) => {
                setViewing(null);
                setRejecting(intake);
              }
            : undefined
        }
      />
      <AdmitDialog
        intake={admitting}
        onClose={() => setAdmitting(null)}
        onReject={
          can('intake.manage')
            ? (intake) => {
                setAdmitting(null);
                setRejecting(intake);
              }
            : undefined
        }
      />
      <RejectDialog intake={rejecting} onClose={() => setRejecting(null)} />
    </div>
  );
}
