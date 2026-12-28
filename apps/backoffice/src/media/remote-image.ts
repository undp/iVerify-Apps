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

/** The eight 16-bit groups of an IPv6 address, or null when it is not one. A dotted IPv4 ending counts for two groups. */
function ipv6Groups(address: string): number[] | null {
  let text = address.split('%')[0].toLowerCase();
  const dotted = /(\d+)\.(\d+)\.(\d+)\.(\d+)$/.exec(text);
  if (dotted) {
    const [a, b, c, d] = dotted.slice(1).map(Number);
    if ([a, b, c, d].some((part) => part > 255)) return null;
    text = `${text.slice(0, dotted.index)}${((a << 8) | b).toString(16)}:${((c << 8) | d).toString(16)}`;
  }
  const halves = text.split('::');
  if (halves.length > 2) return null;
  const head = halves[0] ? halves[0].split(':') : [];
  const tail = halves.length === 2 && halves[1] ? halves[1].split(':') : [];
  const missing = 8 - head.length - tail.length;
  if (halves.length === 1 ? missing !== 0 : missing < 1) return null;
  const groups = [
    ...head,
    ...(halves.length === 2 ? Array(missing).fill('0') : []),
    ...tail,
  ].map((group) => (/^[0-9a-f]{1,4}$/.test(group) ? parseInt(group, 16) : NaN));
  return groups.some(Number.isNaN) ? null : groups;
}

const fromGroups = (high: number, low: number): string =>
  `${high >> 8}.${high & 255}.${low >> 8}.${low & 255}`;

/**
 * Whether an address is one that only this machine or its own network can reach. An IPv6 address can carry an IPv4
 * one inside it (::ffff:127.0.0.1, which a web address turns into ::ffff:7f00:1, or 64:ff9b::a00:1, or 2002:7f00:1::),
 * and that one is judged as the IPv4 address it is.
 */
export function isPrivateAddress(address: string): boolean {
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
  const g = ipv6Groups(address);
  // Not an address at all: nothing that can be trusted
  if (!g) return true;
  const upperZero = g.slice(0, 5).every((group) => group === 0);
  // ::ffff:0:a.b.c.d (IPv4-translated)
  if (
    g.slice(0, 4).every((group) => group === 0) &&
    g[4] === 0xffff &&
    g[5] === 0
  ) {
    return isPrivateAddress(fromGroups(g[6], g[7]));
  }
  // ::ffff:a.b.c.d (mapped) and ::a.b.c.d (compatible, no longer used)
  if (upperZero && (g[5] === 0xffff || g[5] === 0)) {
    // :: and ::1 are not embedded addresses: they are the unspecified and the loopback address
    if (g[5] === 0 && g[6] === 0 && g[7] <= 1) return true;
    return isPrivateAddress(fromGroups(g[6], g[7]));
  }
  // 64:ff9b::/96, a way to reach IPv4 addresses from IPv6 only networks
  if (
    g[0] === 0x64 &&
    g[1] === 0xff9b &&
    g.slice(2, 6).every((group) => group === 0)
  ) {
    return isPrivateAddress(fromGroups(g[6], g[7]));
  }
  // 64:ff9b:1::/48 is for local use inside a network
  if (g[0] === 0x64 && g[1] === 0xff9b && g[2] === 1) return true;
  // 2002::/16 (6to4) carries the IPv4 address in the next 32 bits
  if (g[0] === 0x2002) return isPrivateAddress(fromGroups(g[1], g[2]));
  return (
    (g[0] & 0xfe00) === 0xfc00 || // unique local, fc00::/7
    (g[0] & 0xffc0) === 0xfe80 || // link-local, fe80::/10
    (g[0] & 0xffc0) === 0xfec0 || // site-local, no longer used
    (g[0] & 0xff00) === 0xff00 || // multicast
    (g[0] === 0x100 && g[1] === 0 && g[2] === 0 && g[3] === 0) // discard-only, 100::/64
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
