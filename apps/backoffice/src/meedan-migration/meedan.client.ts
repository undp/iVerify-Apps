import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AppConfig } from '../config/configuration';
import type {
  MeedanCredentials,
  MeedanNode,
  MeedanPage,
  MeedanProbe,
  MeedanRange,
} from './meedan.types';

/** Why Meedan could not be read, so the screen can say what to correct. */
export type MeedanFailure =
  | 'key' // Meedan did not accept the key
  | 'workspace' // there is no such workspace, or the key is not for it
  | 'unreachable' // no answer, or an answer that is not Meedan's
  | 'busy' // Meedan asked to slow down, or failed twice on its side
  | 'invalid' // Meedan refused the question
  | 'timeout' // the work went on longer than it may
  | 'stuck'; // Meedan keeps sending pages and does not come to an end

/** An error whose message is safe to show: it never holds the key. */
export class MeedanError extends Error {
  constructor(
    readonly kind: MeedanFailure,
    message: string,
  ) {
    super(message);
  }
}

/** The workspace is a short name made of letters, digits, dashes and underscores, like "iverify-honduras-cheki" */
export const WORKSPACE_PATTERN = /^[a-z0-9][a-z0-9_-]{0,99}$/i;
/** Items asked for at a time; Meedan limits how much one question may cost */
export const PAGE_SIZE = 20;
const TIMEOUT_MS = 60_000;
const RETRIES = 2;
const RETRY_AFTER_MS = [1000, 3000];

const SEARCH_FIELDS = `
  dbid
  title
  description
  status
  created_at
  tags { edges { node { tag_text } } }
  tasks { edges { node { fieldset label first_response_value } } }
  verification: annotation(annotation_type: "verification_status") { data }
  report: annotation(annotation_type: "report_design") { data }
`;

interface GraphqlAnswer<T> {
  data?: T;
  errors?: { message?: string; code?: string }[];
}

/**
 * Reads a Meedan Check workspace. The address is the one of this installation's settings, never one given by
 * a person; the workspace and the key come with every call and are not kept. Items are read oldest first, not
 * trashed or archived (`archived: 0`), a page at a time.
 */
@Injectable()
export class MeedanClient {
  constructor(private readonly config: ConfigService<AppConfig, true>) {}

  private get url(): string {
    return this.config.get('import', { infer: true }).meedanUrl;
  }

  /** Whether Meedan accepts the key and the workspace, and how many items match the range. */
  async probe(
    credentials: MeedanCredentials,
    range: MeedanRange,
    signal?: AbortSignal,
  ): Promise<MeedanProbe> {
    const query = `query {
      team(slug: ${JSON.stringify(credentials.workspace)}) { name slug medias_count }
      search(query: ${JSON.stringify(filterOf(range))}) { number_of_results }
    }`;
    const data = await this.ask<{
      team: { name: string; medias_count: number } | null;
      search: { number_of_results: number };
    }>(credentials, query, signal);
    if (!data.team) {
      throw new MeedanError(
        'workspace',
        'Meedan has no workspace with this name for this key',
      );
    }
    return {
      teamName: data.team.name,
      itemsInWorkspace: Number(data.team.medias_count) || 0,
      matching: Number(data.search?.number_of_results) || 0,
    };
  }

  /** One page of items; pass the cursor of the page before to read the next. */
  async page(
    credentials: MeedanCredentials,
    range: MeedanRange,
    cursor: string | null,
    signal?: AbortSignal,
  ): Promise<MeedanPage> {
    const after = cursor ? `, after: ${JSON.stringify(cursor)}` : '';
    const query = `query {
      search(query: ${JSON.stringify(filterOf(range, true))}) {
        number_of_results
        medias(first: ${PAGE_SIZE}${after}) {
          pageInfo { hasNextPage endCursor }
          edges { node { ${SEARCH_FIELDS} } }
        }
      }
    }`;
    const data = await this.ask<{
      search: {
        number_of_results: number;
        medias: {
          pageInfo: { hasNextPage: boolean; endCursor: string | null };
          edges: { node: MeedanNode }[];
        };
      };
    }>(credentials, query, signal);
    const medias = data.search?.medias;
    if (!medias) {
      throw new MeedanError(
        'invalid',
        'Meedan sent no items for this question',
      );
    }
    return {
      nodes: medias.edges.map((edge) => edge.node),
      hasNextPage: !!medias.pageInfo.hasNextPage,
      endCursor: medias.pageInfo.endCursor ?? null,
      matching: Number(data.search.number_of_results) || 0,
    };
  }

  private async ask<T>(
    credentials: MeedanCredentials,
    query: string,
    signal?: AbortSignal,
  ): Promise<T> {
    if (!WORKSPACE_PATTERN.test(credentials.workspace)) {
      throw new MeedanError(
        'workspace',
        'The workspace name has letters, digits, dashes and underscores only',
      );
    }
    for (let attempt = 0; ; attempt++) {
      try {
        return await this.send<T>(credentials, query, signal);
      } catch (error) {
        const again =
          error instanceof MeedanError &&
          (error.kind === 'busy' || error.kind === 'unreachable') &&
          attempt < RETRIES &&
          !signal?.aborted;
        if (!again) throw error;
        await pause(RETRY_AFTER_MS[attempt] ?? 3000, signal);
        if (signal?.aborted) throw error;
      }
    }
  }

  private async send<T>(
    credentials: MeedanCredentials,
    query: string,
    signal?: AbortSignal,
  ): Promise<T> {
    let response: Response;
    try {
      response = await fetch(this.url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Check-Token': credentials.apiKey,
          'X-Check-Team': credentials.workspace,
          'Cache-Control': 'no-cache',
        },
        body: JSON.stringify({ query }),
        // A redirect would send the key to another address
        redirect: 'error',
        signal: signal
          ? AbortSignal.any([signal, AbortSignal.timeout(TIMEOUT_MS)])
          : AbortSignal.timeout(TIMEOUT_MS),
      });
    } catch (error) {
      if (signal?.aborted) throw error;
      throw new MeedanError('unreachable', 'Meedan did not answer');
    }
    if (response.status === 401 || response.status === 403) {
      throw new MeedanError('key', 'Meedan did not accept the key');
    }
    if (response.status === 429 || response.status >= 500) {
      throw new MeedanError('busy', 'Meedan is busy or failed; try again');
    }
    let body: GraphqlAnswer<T>;
    try {
      body = (await response.json()) as GraphqlAnswer<T>;
    } catch {
      throw new MeedanError('unreachable', 'The answer was not from Meedan');
    }
    if (body.errors?.length) {
      const first = body.errors[0];
      const text = `${first.code ?? ''} ${first.message ?? ''}`.toLowerCase();
      if (/authentic|token|unauthor|invalid key/.test(text)) {
        throw new MeedanError('key', 'Meedan did not accept the key');
      }
      if (/team|workspace|not found|permission/.test(text)) {
        throw new MeedanError(
          'workspace',
          'Meedan has no workspace with this name for this key',
        );
      }
      throw new MeedanError('invalid', 'Meedan refused the question');
    }
    if (!response.ok || !body.data) {
      throw new MeedanError('unreachable', 'The answer was not from Meedan');
    }
    return body.data;
  }
}

/** Waits, and stops waiting as soon as the signal is aborted. */
const pause = (ms: number, signal?: AbortSignal): Promise<void> =>
  new Promise((resolve) => {
    const timer = setTimeout(done, ms);
    function done() {
      clearTimeout(timer);
      signal?.removeEventListener('abort', done);
      resolve();
    }
    signal?.addEventListener('abort', done, { once: true });
  });

/** The search filter Meedan takes as a JSON text: created in the range, not trashed or archived, oldest first. */
export function filterOf(range: MeedanRange, sorted = false): string {
  const created: Record<string, string> = { start_time: range.startDate };
  if (range.endDate) created.end_time = range.endDate;
  return JSON.stringify({
    range: { created_at: created },
    archived: 0,
    ...(sorted ? { sort: 'recent_added', sort_type: 'ASC' } : {}),
  });
}
