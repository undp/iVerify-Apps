import { Bookmark } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../auth/auth-context';
import { Button } from '../../components/button';
import { Tooltip } from '../../components/tooltip';
import { valuesToSave } from '../../lib/saved-filters';
import { SavedFilterDialog } from './saved-filter-dialog';
import type { SavedFilterScope } from './saved-filters-api';

/**
 * The button at the right end of the filter row of Intake and Stories (beside Clear filters, when that shows) that saves the filters now set as a folder for
 * everyone to use. Only a person who may change the configuration sees it, and it waits until a filter is set.
 */
export function SaveFilterButton({
  scope,
  filters,
}: {
  scope: SavedFilterScope;
  /** The filters of the list as they are now (the same names the address uses) */
  filters: Record<string, string>;
}) {
  const { t } = useTranslation();
  const { can } = useAuth();
  const [open, setOpen] = useState(false);
  if (!can('config.manage')) return null;
  const values = valuesToSave(filters);
  return (
    <div className="shrink-0">
      <Tooltip
        content={values.length ? undefined : t('savedFilters.needFilter')}
        align="end"
      >
        <Button
          variant="secondary"
          className="h-10 gap-2"
          disabled={!values.length}
          onClick={() => setOpen(true)}
        >
          <Bookmark aria-hidden="true" className="size-4" />
          {t('savedFilters.save')}
        </Button>
      </Tooltip>
      <SavedFilterDialog
        open={open}
        scope={scope}
        filters={values}
        onClose={() => setOpen(false)}
      />
    </div>
  );
}
