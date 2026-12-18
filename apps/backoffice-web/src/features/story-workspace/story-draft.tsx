import { useCallback, useMemo, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useBlocker } from 'react-router';
import { ConfirmDialog } from '../../components/confirm-dialog';
import { useToast } from '../../components/toast-context';
import { useAuth } from '../../auth/auth-context';
import { GraphqlError } from '../../graphql/transport';
import { isSensitive } from '../../lib/story-flags';
import {
  DraftContext,
  type Draft,
  type DraftContextValue,
} from './draft-context';
import { evidenceInput, sameEvidence, type EvidenceItem } from './evidence';
import { useStoryActions, type Story } from './story-api';

const draftOf = (story: Story): Draft => ({
  title: story.title,
  claim: story.claim,
  subtitle: story.subtitle,
  methodology: story.methodology,
  researchNotes: story.researchNotes,
  imageAltText: story.imageAltText,
  ratingJustification: story.ratingJustification,
  evidence: story.evidence.map((item) => ({
    id: item.id,
    kind: item.kind,
    title: item.title,
    observed: item.observed,
    link: item.link,
    notes: item.notes,
    file:
      item.fileUrl && item.fileName
        ? {
            name: item.fileName,
            mimeType: item.fileMimeType ?? '',
            size: item.fileSize ?? 0,
            url: item.fileUrl,
          }
        : null,
  })) as EvidenceItem[],
  categoryId: story.categoryId ?? '',
  proposedVerdictId: story.proposedVerdictId ?? '',
  tags: story.tags,
});

const sameTags = (a: string[], b: string[]) =>
  a.length === b.length && a.every((tag, index) => tag === b[index]);

type TextField = Exclude<keyof Draft, 'evidence' | 'tags'>;

const FIELDS: TextField[] = [
  'title',
  'claim',
  'subtitle',
  'methodology',
  'researchNotes',
  'imageAltText',
  'ratingJustification',
  'categoryId',
  'proposedVerdictId',
];

/**
 * Holds the form of a story's workspace: the texts as they are being written, shared by the steps so what is typed in
 * Research is still there in Writing. Saving sends only what changed together with the version the person was looking
 * at, so if someone else saved first the API refuses and the person is told, not overwritten. Leaving the workspace
 * with unsaved changes asks first.
 */
export function DraftProvider({
  story,
  children,
}: {
  story: Story;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  const { can } = useAuth();
  const toast = useToast();
  const actions = useStoryActions(story.id);
  // What the server has, as far as this form knows: the form is "dirty" when it differs from it
  const [base, setBase] = useState(() => ({
    draft: draftOf(story),
    version: story.version,
  }));
  const [draft, setDraft] = useState<Draft>(base.draft);
  const changedIn = (now: Draft) =>
    FIELDS.some((field) => now[field] !== base.draft[field]) ||
    !sameEvidence(now.evidence, base.draft.evidence) ||
    !sameTags(now.tags, base.draft.tags);
  const dirty = changedIn(draft);

  // Someone else (or another tab) saved the story: take their version, unless there is something here to lose
  if (!dirty && story.version > base.version) {
    const next = draftOf(story);
    setBase({ draft: next, version: story.version });
    setDraft(next);
  }

  const setField = useCallback<DraftContextValue['setField']>(
    (field, value) => setDraft((current) => ({ ...current, [field]: value })),
    [],
  );

  const save = useCallback(
    async (quiet = false, instead: Partial<Draft> = {}) => {
      const now: Draft = { ...draft, ...instead };
      if (!changedIn(now)) return true;
      const changes: Record<string, unknown> = {};
      for (const field of FIELDS) {
        if (now[field] === base.draft[field]) continue;
        changes[field] =
          field === 'categoryId' || field === 'proposedVerdictId'
            ? now[field] || null
            : now[field];
      }
      if (!sameEvidence(now.evidence, base.draft.evidence)) {
        changes.evidence = evidenceInput(now.evidence);
      }
      if (!sameTags(now.tags, base.draft.tags)) {
        changes.tags = now.tags;
      }
      try {
        const saved = (
          await actions.save.mutateAsync({
            ...changes,
            baseVersion: base.version,
          })
        ).updateStory;
        setBase({
          draft: {
            ...now,
            categoryId: saved.categoryId ?? '',
            proposedVerdictId: saved.proposedVerdictId ?? '',
            tags: saved.tags,
          },
          version: saved.version,
        });
        if (!quiet) toast.success(t('story.draftSavedToast'));
        return true;
      } catch (error) {
        // `save` already showed the API's reason; a stale version also needs to say what to do about it
        if (error instanceof GraphqlError && error.code === 'CONFLICT') {
          toast.error(t('story.conflict'));
        }
        return false;
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [actions.save, base, draft, t, toast],
  );

  const lockedBy = story.archivedAt
    ? null
    : ((
        {
          READY_FOR_REVIEW: 'review',
          FINAL_APPROVAL: 'final',
          PUBLISHED: 'published',
          UNPUBLISHED: 'unpublished',
        } as const
      )[story.status as string] ?? null);
  // A story flagged as Sensitive is only for those who may handle sensitive stories
  const mayHandle = !isSensitive(story) || can('story.handle_sensitive');
  const editable =
    can('story.edit') && mayHandle && !story.archivedAt && lockedBy === null;

  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      dirty &&
      !nextLocation.pathname.startsWith(
        currentLocation.pathname.replace(/\/[^/]+$/, '/'),
      ),
  );

  const value = useMemo(
    () => ({
      story,
      draft,
      setField,
      dirty,
      saving: actions.save.isPending,
      editable,
      lockedBy,
      save,
    }),
    [
      story,
      draft,
      setField,
      dirty,
      actions.save.isPending,
      editable,
      lockedBy,
      save,
    ],
  );

  return (
    <DraftContext.Provider value={value}>
      {children}
      <ConfirmDialog
        open={blocker.state === 'blocked'}
        title={t('story.unsaved.title')}
        confirmLabel={t('story.unsaved.leave')}
        onClose={() => blocker.reset?.()}
        onConfirm={() => blocker.proceed?.()}
      >
        {t('story.unsaved.body')}
      </ConfirmDialog>
    </DraftContext.Provider>
  );
}
