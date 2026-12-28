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

  it('accepts a Meedan address that is a web address, and refuses the rest', () => {
    expect(() =>
      validateEnv({ ...validEnv, MEEDAN_URL: 'http://localhost:4040/graphql' }),
    ).not.toThrow();
    for (const url of ['check-api.example.org', 'ftp://example.org', 'nope']) {
      expect(() => validateEnv({ ...validEnv, MEEDAN_URL: url })).toThrow(
        /MEEDAN_URL must be a web address/,
      );
    }
    expect(() =>
      validateEnv({ ...validEnv, MEEDAN_URL: 'https://check.example.org/x' }),
    ).not.toThrow();
  });

  it('sends the Meedan key in clear only to a stand-in on this machine', () => {
    expect(() =>
      validateEnv({ ...validEnv, MEEDAN_URL: 'http://check.example.org/x' }),
    ).toThrow(/MEEDAN_URL must start with https/);
    expect(() =>
      validateEnv({ ...validEnv, MEEDAN_URL: 'http://127.0.0.1:4040/x' }),
    ).not.toThrow();
  });

  it('reads the Meedan address, from Meedan Check itself unless told otherwise', () => {
    const saved = { ...process.env };
    try {
      delete process.env.MEEDAN_URL;
      expect(configuration().import.meedanUrl).toBe(
        'https://check-api.checkmedia.org/api/graphql',
      );
      process.env.MEEDAN_URL = 'http://localhost:4040/graphql';
      expect(configuration().import.meedanUrl).toBe(
        'http://localhost:4040/graphql',
      );
    } finally {
      process.env = saved;
    }
  });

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

describe('mail and digest settings', () => {
  const mail = {
    MAIL_HOST: 'smtp.example.org',
    MAIL_FROM: 'iVerify <no-reply@example.org>',
  };

  it('accepts mail being set up, or not at all', () => {
    expect(() => validateEnv({ ...validEnv, ...mail })).not.toThrow();
    expect(() =>
      validateEnv({
        ...validEnv,
        ...mail,
        MAIL_USER: 'user',
        MAIL_PASSWORD: 'secret',
        MAIL_PORT: '465',
      }),
    ).not.toThrow();
    expect(() => validateEnv(validEnv)).not.toThrow();
  });

  it('refuses a mail host with no sender address, and a sender that is not an address', () => {
    expect(() =>
      validateEnv({ ...validEnv, MAIL_HOST: 'smtp.example.org' }),
    ).toThrow(/MAIL_FROM is required when MAIL_HOST is set/);
    expect(() =>
      validateEnv({ ...validEnv, ...mail, MAIL_FROM: 'nobody' }),
    ).toThrow(/MAIL_FROM must be an email address/);
  });

  it('wants the user and the password together, and a real port', () => {
    expect(() =>
      validateEnv({ ...validEnv, ...mail, MAIL_USER: 'user' }),
    ).toThrow(/MAIL_USER and MAIL_PASSWORD must be set together/);
    expect(() =>
      validateEnv({ ...validEnv, ...mail, MAIL_PORT: '70000' }),
    ).toThrow(/MAIL_PORT must be a port number/);
  });

  it('checks the time of the digest and its time zone', () => {
    expect(() => validateEnv({ ...validEnv, DIGEST_TIME: '24:00' })).toThrow(
      /DIGEST_TIME must be a time of day/,
    );
    expect(() => validateEnv({ ...validEnv, DIGEST_TIME: '7:5' })).toThrow(
      /DIGEST_TIME/,
    );
    expect(() =>
      validateEnv({ ...validEnv, DIGEST_TIMEZONE: 'Mars/Olympus' }),
    ).toThrow(/DIGEST_TIMEZONE must be a time zone/);
    expect(() =>
      validateEnv({
        ...validEnv,
        DIGEST_TIME: '06:30',
        DIGEST_TIMEZONE: 'Africa/Johannesburg',
      }),
    ).not.toThrow();
  });

  it('reads the settings with their defaults', () => {
    const saved = { ...process.env };
    try {
      for (const key of Object.keys(process.env)) {
        if (/^(MAIL_|DIGEST_|CRON_TIMEZONE|SUBSCRIBE_)/.test(key)) {
          delete process.env[key];
        }
      }
      expect(configuration().mail).toEqual({
        host: undefined,
        port: 587,
        secure: false,
        user: undefined,
        password: undefined,
        from: undefined,
      });
      expect(configuration().digest).toEqual({
        time: '00:00',
        timezone: 'UTC',
        subscribersApiKey: undefined,
      });

      process.env.MAIL_SECURE = 'true';
      process.env.CRON_TIMEZONE = 'Asia/Colombo';
      process.env.SUBSCRIBE_API_KEY = 'key';
      expect(configuration().mail.secure).toBe(true);
      expect(configuration().digest.timezone).toBe('Asia/Colombo');
      expect(configuration().digest.subscribersApiKey).toBe('key');
    } finally {
      process.env = saved;
    }
  });
});

describe('storage settings', () => {
  it('checks the endpoint and the prefix', () => {
    expect(() =>
      validateEnv({ ...validEnv, S3_ENDPOINT: 'ftp://s3.example.org' }),
    ).toThrow(/S3_ENDPOINT must be a web address/);
    expect(() =>
      validateEnv({ ...validEnv, S3_KEY_PREFIX: '../other' }),
    ).toThrow(/S3_KEY_PREFIX/);
    expect(() => validateEnv({ ...validEnv, S3_KEY_PREFIX: '/root' })).toThrow(
      /S3_KEY_PREFIX/,
    );
    expect(() =>
      validateEnv({
        ...validEnv,
        S3_ENDPOINT: 'http://localhost:9000',
        S3_KEY_PREFIX: 'cv/',
      }),
    ).not.toThrow();
  });

  it('reads the settings with their defaults, and ends a prefix with one slash', () => {
    const saved = { ...process.env };
    try {
      for (const key of Object.keys(process.env)) {
        if (/^S3_/.test(key)) delete process.env[key];
      }
      expect(configuration().storage).toEqual({
        bucket: undefined,
        region: 'us-east-1',
        endpoint: undefined,
        forcePathStyle: false,
        keyPrefix: '',
      });

      process.env.S3_BUCKET = 'iverify-media';
      process.env.S3_ENDPOINT = 'http://localhost:9000///';
      process.env.S3_FORCE_PATH_STYLE = 'true';
      process.env.S3_KEY_PREFIX = 'cv';
      expect(configuration().storage).toMatchObject({
        bucket: 'iverify-media',
        endpoint: 'http://localhost:9000',
        forcePathStyle: true,
        keyPrefix: 'cv/',
      });
      process.env.S3_KEY_PREFIX = 'cv//';
      expect(configuration().storage.keyPrefix).toBe('cv/');
    } finally {
      process.env = saved;
    }
  });
});

describe('request body limit', () => {
  it('defaults to 2 MB and can be changed', () => {
    const saved = { ...process.env };
    try {
      delete process.env.REQUEST_BODY_LIMIT_KB;
      expect(configuration().requestBodyLimitKb).toBe(2048);
      process.env.REQUEST_BODY_LIMIT_KB = '5000';
      expect(configuration().requestBodyLimitKb).toBe(5000);
    } finally {
      process.env = saved;
    }
  });

  it.each(['50', '60000', 'big', '1.5'])('refuses %p', (value) => {
    expect(() =>
      validateEnv({ ...validEnv, REQUEST_BODY_LIMIT_KB: value }),
    ).toThrow(/REQUEST_BODY_LIMIT_KB/);
  });

  it('accepts a sensible value', () => {
    expect(() =>
      validateEnv({ ...validEnv, REQUEST_BODY_LIMIT_KB: '4096' }),
    ).not.toThrow();
  });
});

describe('app address and invitation settings', () => {
  it('accepts a web address and a number of days, or neither', () => {
    expect(() => validateEnv(validEnv)).not.toThrow();
    expect(() =>
      validateEnv({
        ...validEnv,
        APP_URL: 'https://backoffice.example.org',
        INVITATION_TTL_DAYS: '14',
      }),
    ).not.toThrow();
  });

  it('refuses an address that is not one, and days that make no sense', () => {
    expect(() =>
      validateEnv({ ...validEnv, APP_URL: 'backoffice.example.org' }),
    ).toThrow(/APP_URL must be a web address/);
    for (const days of ['0', '31', '2.5', 'soon']) {
      expect(() =>
        validateEnv({ ...validEnv, INVITATION_TTL_DAYS: days }),
      ).toThrow(/INVITATION_TTL_DAYS/);
    }
  });

  it('reads them with their defaults: 7 days, and the first allowed origin when there is no address', () => {
    const saved = { ...process.env };
    try {
      delete process.env.APP_URL;
      delete process.env.INVITATION_TTL_DAYS;
      delete process.env.CORS_ORIGINS;
      expect(configuration().app).toEqual({
        publicUrl: undefined,
        invitationTtlDays: 7,
      });

      process.env.CORS_ORIGINS =
        'https://a.example.org/, https://b.example.org';
      expect(configuration().app.publicUrl).toBe('https://a.example.org');

      process.env.APP_URL = 'https://backoffice.example.org///';
      process.env.INVITATION_TTL_DAYS = '14';
      expect(configuration().app).toEqual({
        publicUrl: 'https://backoffice.example.org',
        invitationTtlDays: 14,
      });
    } finally {
      process.env = saved;
    }
  });
});
