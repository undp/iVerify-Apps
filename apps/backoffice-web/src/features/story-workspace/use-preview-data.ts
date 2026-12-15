import { useCategories, useVerdicts } from '../../api/lookups';
import type { Story } from './story-api';
import type { StoryFacts } from './story-facts';
import { useStoryPicture } from './story-image';
import type { PreviewData } from './story-previews';

/** What the previews of a story show, from the story as it is saved and the lists that name its category and verdict. */
export function usePreviewData(story: Story, facts: StoryFacts): PreviewData {
  const categories = useCategories();
  const verdicts = useVerdicts();
  const imageSrc = useStoryPicture(story.imageUrl);
  const verdict = verdicts.data?.find((item) => item.id === story.verdictId);
  return {
    title: story.title,
    claim: story.claim,
    summaryHtml: story.subtitle,
    justificationHtml: story.ratingJustification,
    evidenceHtml: story.evidenceAndReferences,
    evidenceFiles: story.evidence.flatMap((item, index) =>
      item.fileUrl && item.fileMimeType
        ? [
            {
              number: index + 1,
              title: item.title,
              link: item.link,
              kind: item.fileMimeType.toLowerCase().startsWith('video/')
                ? ('video' as const)
                : ('image' as const),
              url: item.fileUrl,
            },
          ]
        : [],
    ),
    verdict,
    verdictText: verdict?.description,
    category: categories.data?.find((item) => item.id === story.categoryId)
      ?.name,
    author: story.assignee?.name,
    reviewer: facts.approvedBy ?? undefined,
    date: facts.publishedAt ?? facts.submittedAt ?? story.updatedAt,
    // A story taken off the website has no page to open any more
    url:
      story.status === 'PUBLISHED' && story.publication?.state === 'DONE'
        ? story.publication.url
        : null,
    imageSrc,
  };
}
