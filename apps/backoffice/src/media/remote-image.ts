import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AppConfig } from '../config/configuration';
import { ImageInfo, inspectImage } from './image-info';

/** A picture that could not be fetched, with a reason that can be shown as it is. */
export class RemoteImageError extends Error {}

export interface RemoteImage {
  data: Buffer;
  info: ImageInfo;
}

const MAX_BYTES = 5 * 1024 * 1024;
const MAX_SIDE = 6000;
const TIMEOUT_MS = 20_000;
const MAX_REDIRECTS = 3;

/** Whether an address is one that only this machine or its own network can reach. */
export function isPrivateAddress(address: string): boolean {
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(address);
  if (mapped) return isPrivateAddress(mapped[1]);

  if (isIP(address) === 4) {
    const [a, b] = address.split('.').map(Number);
    return (
      a === 0 ||
      a === 10 ||
      a === 127 ||
      (a === 100 && b >= 64 && b <= 127) || // shared address space
      (a === 169 && b === 254) || // link-local, where cloud metadata services live
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      a >= 224 // multicast and reserved
    );
  }
  const v6 = address.toLowerCase();
  return (
    v6 === '::1' ||
    v6 === '::' ||
    v6.startsWith('fc') ||
    v6.startsWith('fd') ||
    v6.startsWith('fe8') ||
    v6.startsWith('fe9') ||
    v6.startsWith('fea') ||
    v6.startsWith('feb')
  );
}

/**
 * Downloads a picture from an address someone else supplied, which is how the Meedan import brings the
 * pictures of reports over. Because the address is not ours, it is fetched with care: only http and
 * https, never an address inside this network (unless the settings allow it, for trying things locally),
 * a few redirects at most, a time limit, a size limit, and the bytes must really be a PNG, JPEG or WebP.
 */
@Injectable()
export class RemoteImageFetcher {
  constructor(private readonly config: ConfigService<AppConfig, true>) {}

  async fetch(address: string): Promise<RemoteImage> {
    let url = this.parse(address);
    const signal = AbortSignal.timeout(TIMEOUT_MS);

    for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
      await this.assertPublic(url);
      let response: Response;
      try {
        response = await fetch(url, { redirect: 'manual', signal });
      } catch (error) {
        throw new RemoteImageError(
          error instanceof Error && error.name === 'TimeoutError'
            ? `no answer within ${TIMEOUT_MS / 1000} seconds`
            : `could not be reached (${(error as Error).cause instanceof Error ? ((error as Error).cause as Error).message : (error as Error).message})`,
        );
      }
      if (response.status >= 300 && response.status < 400) {
        const next = response.headers.get('location');
        await response.body?.cancel();
        if (!next) throw new RemoteImageError('redirects to nowhere');
        url = this.parse(new URL(next, url).toString());
        continue;
      }
      if (!response.ok) {
        await response.body?.cancel();
        throw new RemoteImageError(`answered ${response.status}`);
      }
      return this.read(response);
    }
    throw new RemoteImageError('redirects too many times');
  }

  private parse(address: string): URL {
    let url: URL;
    try {
      url = new URL(address);
    } catch {
      throw new RemoteImageError('is not a web address');
    }
    if (url.protocol !== 'http:' && url.protocol !== 'https:') {
      throw new RemoteImageError('is not an http or https address');
    }
    return url;
  }

  private async assertPublic(url: URL): Promise<void> {
    if (this.config.get('import', { infer: true }).allowPrivateImageHosts)
      return;
    const host = url.hostname.replace(/^\[|\]$/g, '');
    let addresses: string[];
    try {
      addresses = isIP(host) ? [host] : await this.addressesOf(host);
    } catch {
      throw new RemoteImageError(`host ${host} was not found`);
    }
    if (!addresses.length || addresses.some(isPrivateAddress)) {
      throw new RemoteImageError(
        'is inside a private network, so it is not fetched',
      );
    }
  }

  /** The addresses a name points to (apart so that a test can say what they are). */
  protected async addressesOf(host: string): Promise<string[]> {
    return (await lookup(host, { all: true })).map((entry) => entry.address);
  }

  private async read(response: Response): Promise<RemoteImage> {
    const declared = Number(response.headers.get('content-length'));
    if (declared > MAX_BYTES) {
      await response.body?.cancel();
      throw new RemoteImageError('is larger than 5 MB');
    }
    const chunks: Buffer[] = [];
    let size = 0;
    const reader = response.body?.getReader();
    if (!reader) throw new RemoteImageError('is empty');
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > MAX_BYTES) {
        await reader.cancel();
        throw new RemoteImageError('is larger than 5 MB');
      }
      chunks.push(Buffer.from(value));
    }
    const data = Buffer.concat(chunks);
    const info = inspectImage(data);
    if (!info) throw new RemoteImageError('is not a PNG, JPEG or WebP picture');
    if (info.width > MAX_SIDE || info.height > MAX_SIDE) {
      throw new RemoteImageError(
        `is ${info.width}x${info.height}, more than ${MAX_SIDE} pixels a side`,
      );
    }
    return { data, info };
  }
}
