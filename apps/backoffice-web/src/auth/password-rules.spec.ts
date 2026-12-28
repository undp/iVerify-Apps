import { describe, expect, it } from 'vitest';
import {
  checkPassword,
  meetsAllRules,
  passwordStrength,
} from './password-rules';

describe('checkPassword', () => {
  it('checks each rule on its own', () => {
    expect(checkPassword('short')).toEqual({
      length: false,
      case: false,
      number: false,
      symbol: false,
    });
    expect(checkPassword('abcdefghijkl')).toMatchObject({
      length: true,
      case: false,
    });
    expect(checkPassword('Abc')).toMatchObject({ case: true, length: false });
    expect(checkPassword('a1')).toMatchObject({ number: true });
    expect(checkPassword('a!')).toMatchObject({ symbol: true });
  });

  it('does not count a space or a letter with an accent as a symbol', () => {
    expect(checkPassword('é a').symbol).toBe(false);
  });

  it('counts accented capitals as upper case', () => {
    expect(checkPassword('Éa').case).toBe(true);
  });

  it('refuses a password longer than the API takes', () => {
    expect(checkPassword('a'.repeat(129)).length).toBe(false);
  });
});

describe('passwordStrength', () => {
  it('is not set while empty', () => {
    expect(passwordStrength('')).toEqual({ level: 'notSet', bars: 0 });
  });

  it('grows with the rules met, and is at least weak once something is typed', () => {
    expect(passwordStrength('a')).toEqual({ level: 'weak', bars: 1 });
    expect(passwordStrength('Ab')).toEqual({ level: 'weak', bars: 1 });
    expect(passwordStrength('Ab1')).toEqual({ level: 'fair', bars: 2 });
    expect(passwordStrength('Abcdefghij1')).toEqual({ level: 'good', bars: 3 });
    expect(passwordStrength('Abcdefghij1!')).toEqual({
      level: 'strong',
      bars: 4,
    });
  });
});

describe('meetsAllRules', () => {
  it('needs all four', () => {
    expect(meetsAllRules('Abcdefghij1!')).toBe(true);
    expect(meetsAllRules('Abcdefghij1')).toBe(false);
  });
});
