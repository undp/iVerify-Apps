import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { useAssignableUsers } from '../../api/lookups';
import { personOption } from '../../components/person-option';
import { Select, type SelectOption } from '../../components/select';
import { isSensitive } from '../../lib/story-flags';
import { useStoryActions } from '../stories/stories-api';

/**
 * Who has the story, as a drop-down in the header of the story: someone with the permission to assign stories picks
 * another person to give it to (the API checks the permission and that the person can work on stories, tells the
 * person, and keeps the change in the audit log). The person who has it now is always in the list, even if they could
 * no longer be given a story, so the box shows who it is.
 */
export function AssigneeField({
  story,
}: {
  story: {
    id: string;
    storyId: string;
    assignee?: { id: string; name: string } | null;
    flags?: readonly string[];
  };
}) {
  const { t } = useTranslation();
  const id = useId();
  // A sensitive story can only be given to someone who may handle sensitive stories
  const people = useAssignableUsers({ sensitive: isSensitive(story) });
  const { assign } = useStoryActions();

  const options: SelectOption[] = (people.data ?? []).map(personOption);
  const current = story.assignee;
  if (current && !options.some((option) => option.value === current.id)) {
    options.unshift({
      value: current.id,
      label: current.name,
      avatar: { src: null },
    });
  }

  return (
    <div className="flex items-center gap-2">
      <label htmlFor={id} className="text-sm whitespace-nowrap text-text-muted">
        {t('story.assignee')}
      </label>
      <Select
        id={id}
        aria-label={t('stories.assignTo', { id: story.storyId })}
        className="h-9 w-56 text-[13px]"
        value={current?.id ?? ''}
        placeholder={t('stories.unassigned')}
        options={options}
        disabled={assign.isPending || people.isPending}
        onValueChange={(userId) =>
          userId &&
          userId !== current?.id &&
          assign.mutate({ id: story.id, userId })
        }
      />
    </div>
  );
}
