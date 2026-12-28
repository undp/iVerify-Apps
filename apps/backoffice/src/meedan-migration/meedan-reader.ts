import { MeedanError, PAGE_SIZE, type MeedanClient } from './meedan.client';
import type {
  MeedanCredentials,
  MeedanNode,
  MeedanRange,
} from './meedan.types';

/** The most a check may take in all, so one that never ends cannot hold its person's place for ever */
export const MAX_RUN_MS = 45 * 60 * 1000;
/** The same for an import, which also fetches pictures and so takes longer */
export const MAX_IMPORT_MS = 3 * 60 * 60 * 1000;
/** Pages read beyond what the count asked of Meedan says there should be */
const PAGE_SLACK = 5;

/**
 * Reads a workspace a page at a time, oldest first, and hands each page to `onPage`. It ends when Meedan says there is
 * no more, and refuses to go on when Meedan does not move on (the same cursor again), sends far more pages than its own
 * count says, or the work has taken too long. Stops between pages when the signal is aborted.
 */
export async function readPages(
  meedan: MeedanClient,
  credentials: MeedanCredentials & MeedanRange,
  matching: number,
  startedAt: Date,
  signal: AbortSignal,
  onPage: (nodes: MeedanNode[]) => Promise<void>,
  maxMs: number = MAX_RUN_MS,
): Promise<void> {
  let cursor: string | null = null;
  let more = true;
  let pages = 0;
  // Meedan counts the items; a few more pages than that needs means it is not moving on
  const mostPages = Math.ceil(matching / PAGE_SIZE) + PAGE_SLACK;
  while (more) {
    if (signal.aborted) throw new Error('aborted');
    if (Date.now() - startedAt.getTime() > maxMs) {
      throw new MeedanError('timeout', 'The work took too long');
    }
    if (++pages > mostPages) {
      throw new MeedanError('stuck', 'Meedan did not stop sending pages');
    }
    const page = await meedan.page(credentials, credentials, cursor, signal);
    await onPage(page.nodes);
    // A page that does not move the cursor on would be read for ever
    more =
      page.hasNextPage &&
      page.nodes.length > 0 &&
      !!page.endCursor &&
      page.endCursor !== cursor;
    cursor = page.endCursor;
  }
}
