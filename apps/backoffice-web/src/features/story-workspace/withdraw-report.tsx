import { Undo2 } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { useAuth } from '../../auth/auth-context';
import { Button } from '../../components/button';
import { ConfirmDialog } from '../../components/confirm-dialog';
import { lower, useStoryActions } from './story-api';
import { useStoryContext } from './story-context';
import { useMayHandle } from './use-may-handle';

/**
 * "Withdraw report": takes a submitted report back to In progress so it can be edited again, until the editor starts
 * the review. For whoever may edit stories, on a story that is Ready for review; once the editor has ticked a
 * criterion or set the verdict, a short line says that only the editor can send it back. The API checks all of it too.
 */
export function WithdrawReport() {
  const { t } = useTranslation();
  const { story } = useStoryContext();
  const { can } = useAuth();
  const navigate = useNavigate();
  const actions = useStoryActions(story.id);
  const [asking, setAsking] = useState(false);
  // A sensitive story is only taken back by someone who may handle it, as the API says
  const mayHandle = useMayHandle(story);

  if (
    !can('story.edit') ||
    !mayHandle ||
    lower(story.status) !== 'ready_for_review' ||
    story.archivedAt
  ) {
    return null;
  }
  if (story.reviewStarted) {
    // The editor knows: the line is for the person who submitted it
    if (can('story.review')) return null;
    return (
      <span className="max-w-xs text-sm text-text-muted">
        {t('story.withdraw.started')}
      </span>
    );
  }

  return (
    <>
      <Button
        variant="secondary"
        className="gap-2"
        onClick={() => setAsking(true)}
      >
        <Undo2 aria-hidden="true" className="size-4" />
        {t('story.withdraw.button')}
      </Button>
      <ConfirmDialog
        open={asking}
        title={t('story.withdraw.title')}
        confirmLabel={t('story.withdraw.confirm')}
        icon={<Undo2 />}
        busy={actions.withdraw.isPending}
        onClose={() => setAsking(false)}
        onConfirm={() =>
          actions.withdraw.mutate(undefined, {
            onSuccess: () => {
              setAsking(false);
              navigate(`/stories/${story.storyId}/writing`);
            },
            // The editor may have started at this very moment: the message says so, and the box closes so the screen
            // (refreshed after the failure) shows what is left to do
            onError: () => setAsking(false),
          })
        }
      >
        {t('story.withdraw.text')}
      </ConfirmDialog>
    </>
  );
}
