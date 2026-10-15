import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AppConfig } from '../config/configuration';

/** WordPress refused a request or could not be reached. `status` is empty when there was no answer. */
export class WordPressError extends Error {
  constructor(
    message: string,
    readonly status: number | null,
    /** WordPress's own error code, such as term_exists */
    readonly code: string | null = null,
    /** WordPress's extra data for the error, such as the ID of the term that exists */
    readonly data: Record<string, unknown> | null = null,
  ) {
    super(message);
    this.name = 'WordPressError';
  }

  /** Whether trying again later can help: no answer, too many requests, or a fault on the other side. */
  get retryable(): boolean {
    // Not being set up is for someone to fix; waiting does not help
    if (this.code === 'not_configured') return false;
    return (
      this.status === null ||
      this.status === 408 ||
      this.status === 429 ||
      this.status >= 500
    );
  }
}

export interface WpPost {
  id: number;
  link: string;
  status: string;
}

export interface WpTerm {
  id: number;
  name: string;
}

interface RequestOptions {
  query?: Record<string, string | number>;
  body?: unknown;
}

/** The statuses to look in when searching for a post: trashed ones too, so an unpublished post is found. */
const ALL_POST_STATUSES = 'publish,draft,pending,private,future,trash';
const TERMS_PER_PAGE = 100;

/**
 * The conversation with the WordPress REST API: addresses, credentials, timeouts and what the
 * answers look like. Nothing here knows about stories; the bridge decides what to ask for.
 */
@Injectable()
export class WordPressClient {
  constructor(private readonly config: ConfigService<AppConfig, true>) {}

  private get settings() {
    return this.config.get('wordpress', { infer: true });
  }

  isConfigured(): boolean {
    const { url, username, applicationPassword } = this.settings;
    return !!(url && username && applicationPassword);
  }

  /** The service user the posts are authored by. */
  async currentUser(): Promise<{ id: number }> {
    return this.request('GET', '/users/me', { query: { _fields: 'id' } });
  }

  /**
   * The post whose custom field `key` has the given value, in any status, or null. An empty answer
   * and a 404 both mean there is no such post.
   */
  async findPostByField(key: string, value: string): Promise<WpPost | null> {
    try {
      const posts = await this.request<WpPost[]>('GET', '/posts', {
        query: {
          meta_key: key,
          meta_value: value,
          status: ALL_POST_STATUSES,
          per_page: 1,
          _fields: 'id,link,status',
        },
      });
      return posts[0] ?? null;
    } catch (error) {
      if (error instanceof WordPressError && error.status === 404) return null;
      throw error;
    }
  }

  createPost(body: unknown): Promise<WpPost> {
    return this.request('POST', '/posts', { body });
  }

  /** Updating a post also brings it back from the trash when the body says it is published. */
  updatePost(id: number, body: unknown): Promise<WpPost> {
    return this.request('POST', `/posts/${id}`, { body });
  }

  /** Moves the post to WordPress's trash (it is not deleted for good). Gone already is fine. */
  async trashPost(id: number): Promise<void> {
    try {
      await this.request('DELETE', `/posts/${id}`);
    } catch (error) {
      if (!(error instanceof WordPressError && error.status === 404)) {
        throw error;
      }
    }
  }

  /** Every category, whatever the number of pages. */
  async listCategories(): Promise<WpTerm[]> {
    const all: WpTerm[] = [];
    for (let page = 1; ; page++) {
      const batch = await this.request<WpTerm[]>('GET', '/categories', {
        query: { per_page: TERMS_PER_PAGE, page, _fields: 'id,name' },
      });
      all.push(...batch);
      if (batch.length < TERMS_PER_PAGE) return all;
    }
  }

  createCategory(name: string): Promise<WpTerm> {
    return this.createTerm('/categories', name);
  }

  /** Tags whose name matches the search; the caller picks the exact one. */
  searchTags(name: string): Promise<WpTerm[]> {
    return this.request('GET', '/tags', {
      query: { search: name, per_page: TERMS_PER_PAGE, _fields: 'id,name' },
    });
  }

  createTag(name: string): Promise<WpTerm> {
    return this.createTerm('/tags', name);
  }

  /** WordPress answers "term_exists" with the ID of the term that is already there. */
  private async createTerm(path: string, name: string): Promise<WpTerm> {
    try {
      return await this.request<WpTerm>('POST', path, { body: { name } });
    } catch (error) {
      const existing =
        error instanceof WordPressError && error.code === 'term_exists'
          ? Number(error.data?.['term_id'])
          : NaN;
      if (Number.isInteger(existing)) return { id: existing, name };
      throw error;
    }
  }

  private async request<T>(
    method: 'GET' | 'POST' | 'DELETE',
    path: string,
    { query, body }: RequestOptions = {},
  ): Promise<T> {
    const { url, username, applicationPassword, timeoutSeconds } =
      this.settings;
    if (!this.isConfigured()) {
      throw new WordPressError(
        'WordPress is not set up',
        null,
        'not_configured',
      );
    }

    const address = new URL(`${url}/wp-json/wp/v2${path}`);
    for (const [key, value] of Object.entries(query ?? {})) {
      address.searchParams.set(key, String(value));
    }

    let response: Response;
    try {
      response = await fetch(address, {
        method,
        headers: {
          Authorization: `Basic ${Buffer.from(`${username}:${applicationPassword}`).toString('base64')}`,
          Accept: 'application/json',
          ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
        },
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: AbortSignal.timeout(timeoutSeconds * 1000),
      });
    } catch (error) {
      const reason =
        error instanceof Error && error.name === 'TimeoutError'
          ? `no answer within ${timeoutSeconds} seconds`
          : ((error as Error)?.message ?? 'unreachable');
      throw new WordPressError(
        `WordPress could not be reached: ${reason}`,
        null,
      );
    }

    const text = await response.text();
    let payload: unknown = null;
    try {
      payload = text ? JSON.parse(text) : null;
    } catch {
      // Not JSON: an error page from a proxy or the web server, for example
    }

    if (!response.ok) {
      const error = (payload ?? {}) as {
        code?: string;
        message?: string;
        data?: Record<string, unknown>;
      };
      throw new WordPressError(
        error.message || `HTTP ${response.status}`,
        response.status,
        error.code ?? null,
        error.data ?? null,
      );
    }
    return payload as T;
  }
}
