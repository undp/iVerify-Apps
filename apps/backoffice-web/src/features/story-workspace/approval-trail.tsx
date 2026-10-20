import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { Card, CardTitle } from '../../components/card';
import { formatShort } from '../../lib/format';
import type { Story } from './story-api';
import type { StoryFacts } from './story-facts';

/** The "Approval trail" card: who did each step and when, with links back to the work. */
export function ApprovalTrail({
  story,
  facts,
  links = true,
}: {
  story: Story;
  facts: StoryFacts;
  links?: boolean;
}) {
  const { t, i18n } = useTranslation();
  const language = i18n.resolvedLanguage ?? 'en';
  const base = `/stories/${story.storyId}`;
  return (
    <Card className="flex flex-col gap-4">
      <CardTitle>{t('story.trail.title')}</CardTitle>
      {facts.trail.length === 0 ? (
        <p className="text-[13px] text-text-muted">{t('story.trail.empty')}</p>
      ) : (
        <ol className="flex flex-col gap-4">
          {facts.trail.map((row) => (
            <li key={row.key} className="flex items-start gap-3 text-[13px]">
              <span
                aria-hidden="true"
                className="mt-0.5 flex size-4 items-center justify-center rounded-full bg-status-published-bg text-[9px] text-success"
              >
                ✓
              </span>
              <div className="flex flex-1 justify-between gap-3">
                <div className="flex flex-col">
                  <b className="font-medium text-text">
                    {t(`story.trail.${row.key}`)}
                  </b>
                  {(row.by || row.detail) && (
                    <span className="text-xs text-text-muted">
                      {[
                        row.by,
                        row.detail &&
                          ('references' in row.detail
                            ? t('story.trail.references', {
                                count: row.detail.references,
                              })
                            : t('story.trail.criteria', row.detail)),
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </span>
                  )}
                </div>
                <span className="shrink-0 text-xs whitespace-nowrap text-text-subtle">
                  {formatShort(row.at, language)}
                </span>
              </div>
            </li>
          ))}
        </ol>
      )}
      {links && (
        <div className="flex flex-col gap-2 border-t border-line pt-4 text-[13px]">
          <Link to={`${base}/review`} className="text-primary hover:underline">
            {t('story.trail.viewReview')}
          </Link>
          <Link
            to={`${base}/research`}
            className="text-primary hover:underline"
          >
            {t('story.review.viewResearch')}
          </Link>
        </div>
      )}
    </Card>
  );
}
