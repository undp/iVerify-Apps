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
  acf?: Record<string, unknown> | false;
  fields?: Record<string, unknown>;
  meta?: Record<string, unknown>;
}

/** What the digest needs of a post. */
export interface WpPostSummary {
  id: number;
  link: string;
  title: { rendered: string };
  /** When it was published, in UTC, as WordPress writes it (no zone) */
  date_gmt: string;
  /** The media item that is its picture, or 0 */
  featured_media: number;
}

export interface WpTerm {
  id: number;
  name: string;
}

interface RequestOptions {
  /** The part of the API the path is in; the standard one when left out */
  namespace?: string;
  query?: Record<string, string | number>;
  body?: unknown;
  /** A file sent as the body as it is, with the headers that describe it */
  file?: { data: Buffer; headers: Record<string, string> };
  /** A least number of seconds to wait for the answer, for a request that takes longer than the usual ones (an upload) */
  minTimeoutSeconds?: number;
}

/** The statuses to look in when searching for a post: trashed ones too, so an unpublished post is found. */
const ALL_POST_STATUSES = 'publish,draft,pending,private,future,trash';
const TERMS_PER_PAGE = 100;
/** A video of 50 MB takes a while to send, so an upload is given at least this long whatever the usual wait is */
const UPLOAD_SECONDS = 300;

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
          _fields: 'id,link,status,acf,fields,meta',
        },
      });
      const post = posts[0] ?? null;
      if (!post) return null;
      if (post.acf === false) return null;
      const fields =
        (post.acf && typeof post.acf === 'object' ? post.acf : null) ??
        (post.fields && typeof post.fields === 'object' ? post.fields : null) ??
        (post.meta && typeof post.meta === 'object' ? post.meta : null);
      if (fields && String(fields[key] ?? '') !== value) return null;
      return post;
    } catch (error) {
      if (error instanceof WordPressError && error.status === 404) return null;
      throw error;
    }
  }

  /** Adds an image or a video to the media library and gives back its media item and where the site shows it. */
  async uploadMedia(
    data: Buffer,
    fileName: string,
    mimeType: string,
  ): Promise<{ id: number; source_url?: string }> {
    return this.request<{ id: number; source_url?: string }>('POST', '/media', {
      file: {
        data,
        headers: {
          'Content-Type': mimeType,
          'Content-Disposition': `attachment; filename="${fileName.replace(/[^\w.-]/g, '_')}"`,
        },
      },
      minTimeoutSeconds: UPLOAD_SECONDS,
    });
  }

  /** Sets what a media item shows in words, for people who cannot see it. */
  async setMediaAltText(id: number, altText: string): Promise<void> {
    await this.request('POST', `/media/${id}`, { body: { alt_text: altText } });
  }

  /** The addresses the site's newsletter plugin has, which wants its own key. */
  async listSubscribers(apiKey: string): Promise<string[]> {
    const list = await this.request<unknown>('GET', '/get_subscribers', {
      namespace: 'newsletter/v1',
      query: { api_key: apiKey },
    });
    return Array.isArray(list)
      ? list.filter((item): item is string => typeof item === 'string')
      : [];
  }

  /** The posts published after the given time, newest first (at most 100). */
  listPostsSince(since: Date): Promise<WpPostSummary[]> {
    return this.request<WpPostSummary[]>('GET', '/posts', {
      query: {
        after: since.toISOString(),
        per_page: 100,
        orderby: 'date',
        order: 'desc',
        _fields: 'id,link,title,date_gmt,featured_media',
      },
    });
  }

  /** The public address of a media item, or null when there is none (it was deleted, for example). */
  async mediaAddress(id: number): Promise<string | null> {
    try {
      const media = await this.request<{
        source_url?: string;
        guid?: { rendered?: string };
      }>('GET', `/media/${id}`, { query: { _fields: 'source_url,guid' } });
      return media.source_url ?? media.guid?.rendered ?? null;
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
    {
      namespace = 'wp/v2',
      query,
      body,
      file,
      minTimeoutSeconds = 0,
    }: RequestOptions = {},
  ): Promise<T> {
    const { url, username, applicationPassword } = this.settings;
    const timeoutSeconds = Math.max(
      this.settings.timeoutSeconds,
      minTimeoutSeconds,
    );
    if (!this.isConfigured()) {
      throw new WordPressError(
        'WordPress is not set up',
        null,
        'not_configured',
      );
    }

    const address = new URL(`${url}/wp-json/${namespace}${path}`);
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
          ...(file?.headers ?? {}),
        },
        body: file
          ? new Uint8Array(file.data)
          : body === undefined
            ? undefined
            : JSON.stringify(body),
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
