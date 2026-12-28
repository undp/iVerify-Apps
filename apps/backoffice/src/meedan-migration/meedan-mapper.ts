import type { ImportStoryInput } from '../story-import/story-import.types';
import { labelFor, labelsOf } from './meedan-labels';
import type { MeedanNode, ReportOptions } from './meedan.types';

/** The longest title a story can have; a longer one is cut */
export const TITLE_MAX = 300;

export type ResolvedStatus = 'ready_for_review' | 'final_approval';

export interface MapOptions {
  /** The language of the workspace's task and status names, such as "es-hn" */
  language: string;
  /** Where an item that has a verdict but was never published goes in */
  resolvedStatus: ResolvedStatus;
  /**
   * Meedan status names that stand for a verdict of ours with another name, by the Meedan name (the `verdictAliases` of
   * the Postman collection). The wizard fills them when a person maps a Meedan verdict to one that exists here.
   */
  verdictAliases?: Record<string, string>;
  /** The same for the category answers of the tasks */
  categoryAliases?: Record<string, string>;
}

/** What was found about an item, for the report; none of it is imported as it is. */
export interface ItemFacts {
  /** The Meedan verification status, as the workspace names it */
  meedanStatus: string;
  /** published, paused or none */
  reportState: string;
  hasRatingJustification: boolean;
  hasEvidence: boolean;
  evidenceInOldFormat: boolean;
  hasCategory: boolean;
  hasReportHeadline: boolean;
  titleFromClaim: boolean;
  titleShortened: boolean;
  hasPicture: boolean;
  hasSubmitterEmail: boolean;
}

export interface MappedItem {
  item: ImportStoryInput;
  facts: ItemFacts;
}

/** Compared without regard to case, spaces at the ends or the way accents are stored */
export const norm = (text: unknown): string =>
  String(text ?? '')
    .normalize('NFC')
    .trim()
    .toLowerCase();

/** Meedan gives the time as seconds since 1970 in text, or as a date */
export function toDate(value: string | number): Date {
  const text = String(value);
  return new Date(/^\d+$/.test(text) ? Number(text) * 1000 : text);
}

const taskAnswer = (node: MeedanNode, label: string): string => {
  const wanted = norm(label);
  const found = (node.tasks?.edges ?? [])
    .map((edge) => edge.node)
    .find((task) => norm(task.label) === wanted);
  return found?.first_response_value ? String(found.first_response_value) : '';
};

/** The old way of writing the evidence, blocks of "DESCRIPTION text LINK address", as a list of links */
export function evidenceText(text: string): {
  text: string;
  oldFormat: boolean;
} {
  if (!text) return { text: '', oldFormat: false };
  if (!text.includes('DESCRIPTION')) return { text, oldFormat: false };
  return {
    oldFormat: true,
    text: text
      .split('DESCRIPTION')
      .slice(1)
      .map((part) => {
        const [description, link] = part
          .split('LINK')
          .map((piece) => (piece ?? '').trim());
        return link ? `- [${description}](${link})` : `- ${description}`;
      })
      .join('\n'),
  };
}

/**
 * Turns one item of Meedan into a story to import. The rule: a report that is published is Published, one that
 * was published and is paused is Unpublished, an item still in the workflow keeps its place (pending or in
 * progress), and anything else has a verdict and was never published, so it goes in at `resolvedStatus`.
 */
export function mapMeedanItem(
  node: MeedanNode,
  options: MapOptions,
): MappedItem {
  const workflow = new Map<string, 'pending' | 'in_progress'>();
  for (const name of labelsOf(options.language, 'status_unstarted')) {
    workflow.set(norm(name), 'pending');
  }
  for (const name of labelsOf(options.language, 'status_in_progress')) {
    workflow.set(norm(name), 'in_progress');
  }
  // Names come from Meedan, so a name such as "constructor" must not find what every object inherits
  const byName = (aliases: Record<string, string> = {}) =>
    new Map(Object.entries(aliases).map(([key, value]) => [norm(key), value]));
  const aliases = byName(options.verdictAliases);
  const categoryAliases = byName(options.categoryAliases);

  const fields = node.verification?.data?.fields ?? [];
  const label =
    fields.find((field) => field.field_name === 'verification_status_status')
      ?.formatted_value ||
    node.status ||
    '';
  const key = norm(label);
  const reportData = node.report?.data;
  const reportOptions: ReportOptions = Array.isArray(reportData?.options)
    ? (reportData.options[0] ?? {})
    : (reportData?.options ?? {});
  const state = reportData?.state || 'none';
  const createdAt = toDate(node.created_at);

  let status: ImportStoryInput['status'];
  let verdict: string | null = null;
  const verdictName = () => aliases.get(key) || label;
  if (state === 'published') {
    status = 'published';
    if (!workflow.has(key)) verdict = verdictName();
  } else if (state === 'paused') {
    status = 'unpublished';
    if (!workflow.has(key)) verdict = verdictName();
  } else if (workflow.has(key)) {
    status = workflow.get(key) as 'pending' | 'in_progress';
  } else {
    status = options.resolvedStatus;
    verdict = verdictName();
  }

  const rating = taskAnswer(
    node,
    labelFor(options.language, 'rating_justification'),
  );
  const evidence = evidenceText(
    taskAnswer(node, labelFor(options.language, 'evidences_and_references')),
  );
  const categoryName = taskAnswer(
    node,
    labelFor(options.language, 'meedan_category'),
  );
  const category = categoryAliases.get(norm(categoryName)) || categoryName;
  const email = taskAnswer(node, labelFor(options.language, 'email_address'));

  // The title is the report's headline; an item without a report has only the claim as it was sent in,
  // which can be long, so it is cut to the length a title can have
  const claim = (node.title || node.description || '').trim();
  let title = (reportOptions.headline || reportOptions.title || '').trim();
  const titleFromClaim = !title;
  if (titleFromClaim) title = claim;
  const titleShortened = title.length > TITLE_MAX;
  if (titleShortened) title = `${title.slice(0, TITLE_MAX - 1).trimEnd()}…`;

  const imageUrl = /^https?:\/\//i.test(String(reportOptions.image ?? ''))
    ? String(reportOptions.image).trim()
    : null;

  const item = {
    checkId: Number(node.dbid),
    createdAt,
    title,
    description: node.description || '',
    claim: node.title || '',
    subtitle: reportOptions.description || '',
    ratingJustification: rating,
    evidenceAndReferences: evidence.text,
    tags: [],
    imageUrl: imageUrl ?? undefined,
    verdict: verdict ?? undefined,
    category: category || undefined,
    status,
    sourceStatus: label || undefined,
  } as ImportStoryInput;

  return {
    item,
    facts: {
      meedanStatus: label,
      reportState: state,
      hasRatingJustification: !!rating,
      hasEvidence: !!evidence.text,
      evidenceInOldFormat: evidence.oldFormat,
      hasCategory: !!category,
      hasReportHeadline: !!(reportOptions.title || reportOptions.headline),
      titleFromClaim,
      titleShortened,
      hasPicture: !!imageUrl,
      hasSubmitterEmail: !!email,
    },
  };
}
