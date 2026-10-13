import { Injectable } from '@nestjs/common';
import {
  randomBytes,
  scrypt,
  ScryptOptions,
  timingSafeEqual,
} from 'node:crypto';

const KEY_LENGTH = 64;
const SALT_LENGTH = 16;
// scrypt cost parameters (about 32 MiB of memory per hash); stored with every hash so they can be raised later
const COST = 2 ** 15;
const BLOCK_SIZE = 8;
const PARALLELISM = 1;

const derive = (
  password: string,
  salt: Buffer,
  options: ScryptOptions,
): Promise<Buffer> =>
  new Promise((resolve, reject) =>
    scrypt(password, salt, KEY_LENGTH, options, (error, key) =>
      error ? reject(error) : resolve(key),
    ),
  );

const maxMemory = (cost: number, blockSize: number): number =>
  128 * cost * blockSize * 2;

/** Password hashing with scrypt from Node's crypto module. Hash format: scrypt$N$r$p$salt$hash (base64). */
@Injectable()
export class PasswordService {
  private dummyHash?: Promise<string>;

  async hash(password: string): Promise<string> {
    const salt = randomBytes(SALT_LENGTH);
    const key = await derive(password, salt, {
      N: COST,
      r: BLOCK_SIZE,
      p: PARALLELISM,
      maxmem: maxMemory(COST, BLOCK_SIZE),
    });
    return [
      'scrypt',
      COST,
      BLOCK_SIZE,
      PARALLELISM,
      salt.toString('base64'),
      key.toString('base64'),
    ].join('$');
  }

  async verify(
    password: string,
    stored: string | null | undefined,
  ): Promise<boolean> {
    const parts = (stored ?? '').split('$');
    if (parts.length !== 6 || parts[0] !== 'scrypt') return false;

    const [N, r, p] = parts.slice(1, 4).map(Number);
    if (![N, r, p].every(Number.isInteger)) return false;

    const salt = Buffer.from(parts[4], 'base64');
    const expected = Buffer.from(parts[5], 'base64');
    if (!salt.length || expected.length !== KEY_LENGTH) return false;

    const actual = await derive(password, salt, {
      N,
      r,
      p,
      maxmem: maxMemory(N, r),
    });
    return timingSafeEqual(actual, expected);
  }

  /**
   * Does the same work as a real check against a throw-away hash, so a login for an
   * unknown email takes as long as one for a known email.
   */
  async spendVerificationTime(password: string): Promise<void> {
    this.dummyHash ??= this.hash(randomBytes(16).toString('hex'));
    await this.verify(password, await this.dummyHash);
  }
}
