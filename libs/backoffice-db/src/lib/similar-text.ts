/**
 * Finding intakes whose text is the same claim sent again (forwarded, retyped, shortened, a few words changed). It is
 * done in two steps so that it stays quick with many thousands of intakes:
 *
 * 1. The index of words shortlists the 100 intakes that share the most of the eight longest words of this text.
 * 2. Only those are compared letter group by letter group (`pg_trgm`): they count when the two texts as a whole are
 *    alike, or when one is found almost whole inside the other (a claim forwarded with lines added around it).
 *
 * `intake_match_text` (made by a migration) tidies each text first, so that case, accents, punctuation and ŵ against w
 * do not matter. Measured on English, Chichewa and Tumbuka texts, this finds 98 to 100% of such copies; a claim
 * rewritten in other words is not found, and no setting makes it so.
 */

/** A text needs this many words, on both sides: short messages ("is this true?") would match anything. */
export const SIMILAR_MIN_WORDS = 8;
/** How alike the two whole texts must be, 0 to 1 */
export const SIMILAR_WHOLE = 0.5;
/** How much of the shorter text must be found inside the longer one, 0 to 1 */
export const SIMILAR_INSIDE = 0.8;
export const SIMILAR_TEXT_LIMIT = 5;
/**
 * Only the start of each text is compared (about 300 words). Comparing letter groups takes time that grows with the
 * square of the length, and a text may be 20,000 characters: a long chain message forwarded many times would make the
 * popup wait for many seconds. The word index still looks at the whole text.
 */
export const SIMILAR_COMPARE_CHARS = 2000;
/** How long the search may take before it is given up (the popup then shows the link and file suggestions only) */
export const SIMILAR_TIMEOUT_MS = 3000;

/**
 * What the tipline writes when a file could not be kept ("[image received, but it could not be saved]"). It is no
 * claim, and every such intake would be "similar" to all the others.
 */
const NOT_A_CLAIM = `intake_match_text("description") !~ ' received but it could not be saved$'`;

const INSIDE = `CASE WHEN length(q."text") <= length(c."text")
    THEN strict_word_similarity(q."text", c."text")
    ELSE strict_word_similarity(c."text", q."text") END`;

/** $1 is the id of the intake; answers the ids of the similar ones, the most alike first. */
export const SIMILAR_TEXT_SQL = `
WITH words AS (
  SELECT left(intake_match_text("description"), ${SIMILAR_COMPARE_CHARS}) AS "text" FROM "intakes"
  WHERE "id" = $1 AND ${NOT_A_CLAIM}
), q AS (
  SELECT "text",
    to_tsquery('simple', (
      SELECT string_agg(w, ' | ') FROM (
        SELECT w FROM (
          SELECT DISTINCT w FROM unnest(string_to_array(words."text", ' ')) AS w WHERE length(w) > 3
        ) x ORDER BY length(w) DESC, w LIMIT 8
      ) y
    )) AS "query"
  FROM words
  WHERE coalesce(array_length(string_to_array("text", ' '), 1), 0) >= ${SIMILAR_MIN_WORDS}
), c AS MATERIALIZED (
  SELECT i."id", left(intake_match_text(i."description"), ${SIMILAR_COMPARE_CHARS}) AS "text"
  FROM "intakes" i, q
  WHERE i."id" <> $1
    AND ${NOT_A_CLAIM.replace('"description"', 'i."description"')}
    AND to_tsvector('simple', intake_match_text(i."description")) @@ q."query"
  ORDER BY ts_rank(to_tsvector('simple', intake_match_text(i."description")), q."query") DESC
  LIMIT 100
), scored AS (
  SELECT c."id", similarity(q."text", c."text") AS "whole", ${INSIDE} AS "inside"
  FROM c, q
  WHERE array_length(string_to_array(c."text", ' '), 1) >= ${SIMILAR_MIN_WORDS}
)
SELECT "id" FROM scored
WHERE "whole" >= ${SIMILAR_WHOLE} OR "inside" >= ${SIMILAR_INSIDE}
ORDER BY GREATEST("whole", "inside") DESC
LIMIT ${SIMILAR_TEXT_LIMIT}`;
