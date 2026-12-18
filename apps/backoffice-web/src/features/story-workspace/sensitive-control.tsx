import { Flag } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../auth/auth-context';
import { Button } from '../../components/button';
import { ConfirmDialog } from '../../components/confirm-dialog';
import { isSensitive } from '../../lib/story-flags';
import { useStoryActions, type Story } from './story-api';
import { useMayHandle } from './use-may-handle';

/** The line that says why a sensitive story can only be read, shown to someone who may not handle it. */
export function SensitiveNotice({ story }: { story: Pick<Story, 'flags'> }) {
  const { t } = useTranslation();
  const mayHandle = useMayHandle(story);
  if (mayHandle) return null;
  return (
    <p
      role="note"
      className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900"
    >
      <Flag aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
      {t('story.sensitive.notice')}
    </p>
  );
}

/**
 * Flags the story as Sensitive, or takes the flag off, for those who may assign stories and handle sensitive ones. It asks
 * first, since the reviewers who may handle it are told, and the people who have no such permission can no longer work on it.
 */
export function SensitiveToggle({
  story,
}: {
  story: Pick<Story, 'id' | 'flags'>;
}) {
  const { t } = useTranslation();
  const { can } = useAuth();
  const { setSensitive } = useStoryActions(story.id);
  const [asking, setAsking] = useState(false);
  if (!can('story.assign') || !can('story.handle_sensitive')) return null;
  const on = isSensitive(story);
  return (
    <>
      <Button
        variant="link"
        className="gap-2 text-sm text-text"
        onClick={() => setAsking(true)}
      >
        <Flag aria-hidden="true" className="size-4" />
        {t(on ? 'story.sensitive.unmark' : 'story.sensitive.mark')}
      </Button>
      <ConfirmDialog
        open={asking}
        title={t(on ? 'story.sensitive.offTitle' : 'story.sensitive.onTitle')}
        confirmLabel={t(
          on ? 'story.sensitive.offConfirm' : 'story.sensitive.onConfirm',
        )}
        icon={<Flag />}
        busy={setSensitive.isPending}
        onClose={() => setAsking(false)}
        onConfirm={() =>
          setSensitive.mutate(!on, { onSettled: () => setAsking(false) })
        }
      >
        {t(on ? 'story.sensitive.offBody' : 'story.sensitive.onBody')}
      </ConfirmDialog>
    </>
  );
}
