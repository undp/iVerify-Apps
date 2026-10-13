import { randomInt } from 'node:crypto';

// No 0/O, 1/l/I: an admin may have to read the password out or type it from a screen
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';

export const TEMPORARY_PASSWORD_LENGTH = 16;

/** A random password for an admin to hand over once; about 93 bits of randomness. */
export function generateTemporaryPassword(
  length = TEMPORARY_PASSWORD_LENGTH,
): string {
  let password = '';
  for (let i = 0; i < length; i++) {
    password += ALPHABET[randomInt(ALPHABET.length)];
  }
  return password;
}
