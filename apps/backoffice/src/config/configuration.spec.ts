import configuration, { validateEnv } from './configuration';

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

describe('rate limit settings', () => {
  const NAMES = [
    'TRUST_PROXY_HOPS',
    'LOGIN_PAIR_MAX_FAILURES',
    'LOGIN_PAIR_WINDOW_SECONDS',
    'LOGIN_PAIR_LOCK_SECONDS',
    'LOGIN_EMAIL_MAX_FAILURES',
    'LOGIN_EMAIL_WINDOW_SECONDS',
    'LOGIN_EMAIL_LOCK_SECONDS',
    'PASSWORD_CHANGE_MAX_FAILURES',
    'PASSWORD_CHANGE_WINDOW_SECONDS',
    'PASSWORD_CHANGE_LOCK_SECONDS',
    'LOGIN_IP_MAX_REQUESTS',
    'LOGIN_IP_WINDOW_SECONDS',
    'API_IP_MAX_REQUESTS',
    'API_IP_WINDOW_SECONDS',
  ];
  const saved: Record<string, string | undefined> = {};

  beforeEach(() => {
    for (const name of NAMES) {
      saved[name] = process.env[name];
      delete process.env[name];
    }
  });

  afterEach(() => {
    for (const name of NAMES) {
      if (saved[name] === undefined) delete process.env[name];
      else process.env[name] = saved[name];
    }
  });

  it('uses the agreed limits when nothing is set', () => {
    expect(configuration().rateLimit).toEqual({
      trustProxyHops: 0,
      loginPair: { maxFailures: 5, windowSeconds: 900, lockSeconds: 900 },
      loginEmail: { maxFailures: 20, windowSeconds: 3600, lockSeconds: 900 },
      passwordChange: { maxFailures: 5, windowSeconds: 900, lockSeconds: 900 },
      loginIp: { maxRequests: 30, windowSeconds: 60 },
      apiIp: { maxRequests: 300, windowSeconds: 60 },
    });
  });

  it('takes every limit from the environment', () => {
    process.env.TRUST_PROXY_HOPS = '1';
    process.env.LOGIN_PAIR_MAX_FAILURES = '3';
    process.env.LOGIN_PAIR_WINDOW_SECONDS = '120';
    process.env.LOGIN_PAIR_LOCK_SECONDS = '30';
    process.env.LOGIN_EMAIL_MAX_FAILURES = '10';
    process.env.LOGIN_EMAIL_WINDOW_SECONDS = '600';
    process.env.LOGIN_EMAIL_LOCK_SECONDS = '60';
    process.env.PASSWORD_CHANGE_MAX_FAILURES = '2';
    process.env.PASSWORD_CHANGE_WINDOW_SECONDS = '300';
    process.env.PASSWORD_CHANGE_LOCK_SECONDS = '45';
    process.env.LOGIN_IP_MAX_REQUESTS = '7';
    process.env.LOGIN_IP_WINDOW_SECONDS = '10';
    process.env.API_IP_MAX_REQUESTS = '99';
    process.env.API_IP_WINDOW_SECONDS = '20';

    expect(configuration().rateLimit).toEqual({
      trustProxyHops: 1,
      loginPair: { maxFailures: 3, windowSeconds: 120, lockSeconds: 30 },
      loginEmail: { maxFailures: 10, windowSeconds: 600, lockSeconds: 60 },
      passwordChange: { maxFailures: 2, windowSeconds: 300, lockSeconds: 45 },
      loginIp: { maxRequests: 7, windowSeconds: 10 },
      apiIp: { maxRequests: 99, windowSeconds: 20 },
    });
  });

  it('treats an empty value like a missing one', () => {
    process.env.LOGIN_PAIR_MAX_FAILURES = '';
    expect(configuration().rateLimit.loginPair.maxFailures).toBe(5);
  });

  it.each(NAMES.filter((name) => name !== 'TRUST_PROXY_HOPS'))(
    'rejects %s when it is not a whole number of at least 1',
    (name) => {
      for (const bad of ['0', '-3', '2.5', 'many']) {
        expect(() => validateEnv({ ...validEnv, [name]: bad })).toThrow(
          new RegExp(`${name} must be a whole number of at least 1`),
        );
      }
    },
  );

  it('accepts 0 for TRUST_PROXY_HOPS but not a negative or non-numeric value', () => {
    expect(() =>
      validateEnv({ ...validEnv, TRUST_PROXY_HOPS: '0' }),
    ).not.toThrow();
    expect(() =>
      validateEnv({ ...validEnv, TRUST_PROXY_HOPS: '2' }),
    ).not.toThrow();
    expect(() => validateEnv({ ...validEnv, TRUST_PROXY_HOPS: '-1' })).toThrow(
      /TRUST_PROXY_HOPS/,
    );
    expect(() => validateEnv({ ...validEnv, TRUST_PROXY_HOPS: 'one' })).toThrow(
      /TRUST_PROXY_HOPS/,
    );
  });

  it('accepts a valid custom value', () => {
    expect(() =>
      validateEnv({ ...validEnv, LOGIN_PAIR_MAX_FAILURES: '10' }),
    ).not.toThrow();
  });
});

describe('publishing settings', () => {
  const wordpress = {
    WORDPRESS_URL: 'https://example.org',
    WORDPRESS_USERNAME: 'publisher',
    WORDPRESS_APP_PASSWORD: 'abcd efgh ijkl',
  };

  it('accepts WordPress being set up completely, or not at all', () => {
    expect(() => validateEnv({ ...validEnv, ...wordpress })).not.toThrow();
    expect(() => validateEnv(validEnv)).not.toThrow();
  });

  it('refuses a half set up WordPress bridge, naming all three settings', () => {
    expect(() =>
      validateEnv({ ...validEnv, WORDPRESS_URL: 'https://example.org' }),
    ).toThrow(
      /WORDPRESS_URL, WORDPRESS_USERNAME, WORDPRESS_APP_PASSWORD must all be set/,
    );
  });

  it.each(['example.org', 'ftp://example.org', 'not a url'])(
    'refuses the WordPress address %p',
    (url) => {
      expect(() =>
        validateEnv({ ...validEnv, ...wordpress, WORDPRESS_URL: url }),
      ).toThrow(/WORDPRESS_URL must be a web address/);
    },
  );

  it('checks the numbers and the language', () => {
    expect(() =>
      validateEnv({ ...validEnv, PUBLISHING_MAX_ATTEMPTS: '0' }),
    ).toThrow(/PUBLISHING_MAX_ATTEMPTS must be a whole number of at least 1/);
    expect(() =>
      validateEnv({ ...validEnv, PUBLISHING_LANGUAGE: 'english!' }),
    ).toThrow(/PUBLISHING_LANGUAGE must be a language code/);
    expect(() =>
      validateEnv({ ...validEnv, PUBLISHING_LANGUAGE: 'pt-cv' }),
    ).not.toThrow();
  });

  it('reads the settings with their defaults, and drops a trailing slash from the address', () => {
    const saved = { ...process.env };
    try {
      for (const key of Object.keys(process.env)) {
        if (/^(PUBLISHING_|WORDPRESS_)/.test(key)) delete process.env[key];
      }
      expect(configuration().publishing).toEqual({
        language: 'en',
        pollSeconds: 5,
        maxAttempts: 5,
      });
      expect(configuration().wordpress.url).toBeUndefined();

      process.env.WORDPRESS_URL = 'https://example.org///';
      process.env.PUBLISHING_LANGUAGE = 'FR';
      expect(configuration().wordpress.url).toBe('https://example.org');
      expect(configuration().publishing.language).toBe('fr');
    } finally {
      process.env = saved;
    }
  });
});
