import { validateEnv } from './configuration';

const validEnv = {
  DATABASE_HOST: 'localhost',
  DATABASE_USER: 'iverify',
  DATABASE_PASSWORD: 'secret',
  DATABASE_NAME: 'iverify_backoffice',
  JWT_ACCESS_SECRET: 'a'.repeat(32),
  JWT_REFRESH_SECRET: 'b'.repeat(32),
};

describe('validateEnv', () => {
  it('accepts a complete environment', () => {
    expect(validateEnv(validEnv)).toBe(validEnv);
  });

  it('lists every missing required variable', () => {
    expect(() => validateEnv({})).toThrow(
      /DATABASE_HOST is required[\s\S]*JWT_REFRESH_SECRET is required/,
    );
  });

  it('rejects short secrets', () => {
    expect(() =>
      validateEnv({ ...validEnv, JWT_ACCESS_SECRET: 'short' }),
    ).toThrow(/JWT_ACCESS_SECRET must be at least 32/);
  });

  it('rejects using the same secret for both token types', () => {
    expect(() =>
      validateEnv({
        ...validEnv,
        JWT_REFRESH_SECRET: validEnv.JWT_ACCESS_SECRET,
      }),
    ).toThrow(/must be different/);
  });

  it('rejects ports that are not numbers', () => {
    expect(() => validateEnv({ ...validEnv, DATABASE_PORT: 'abc' })).toThrow(
      /DATABASE_PORT must be a number/,
    );
  });
});
