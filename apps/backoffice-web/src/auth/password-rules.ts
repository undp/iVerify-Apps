/** The rules a new password is shown against. The API itself only insists on the length; the others are advice it does not check. */
export const MIN_PASSWORD_LENGTH = 10;
export const MAX_PASSWORD_LENGTH = 128;

export type PasswordRule = 'length' | 'case' | 'number' | 'symbol';
export const PASSWORD_RULES: PasswordRule[] = [
  'length',
  'case',
  'number',
  'symbol',
];

export function checkPassword(password: string): Record<PasswordRule, boolean> {
  return {
    length:
      password.length >= MIN_PASSWORD_LENGTH &&
      password.length <= MAX_PASSWORD_LENGTH,
    case: /\p{Ll}/u.test(password) && /\p{Lu}/u.test(password),
    number: /\d/.test(password),
    symbol: /[^\p{L}\p{N}\s]/u.test(password),
  };
}

export type PasswordStrength = 'notSet' | 'weak' | 'fair' | 'good' | 'strong';

/** How many of the four bars to colour, and the word for it. */
export function passwordStrength(password: string): {
  level: PasswordStrength;
  bars: number;
} {
  if (password === '') return { level: 'notSet', bars: 0 };
  const met = PASSWORD_RULES.filter((rule) => checkPassword(password)[rule]);
  const bars = Math.max(1, met.length);
  return {
    level: (['weak', 'weak', 'fair', 'good', 'strong'] as const)[bars],
    bars,
  };
}

export const meetsAllRules = (password: string): boolean =>
  PASSWORD_RULES.every((rule) => checkPassword(password)[rule]);
