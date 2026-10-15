/** Too many failed attempts inside the window blocks further attempts for `lockSeconds`. */
export interface FailureLimit {
  maxFailures: number;
  windowSeconds: number;
  lockSeconds: number;
}

/** At most `maxRequests` inside the window. */
export interface RequestLimit {
  maxRequests: number;
  windowSeconds: number;
}

export interface AppConfig {
  nodeEnv: string;
  isProduction: boolean;
  port: number;
  corsOrigins: string[];
  /** Security log entries older than this are deleted; the audit log is kept */
  securityLogRetentionDays: number;
  database: {
    host: string;
    port: number;
    user: string;
    password: string;
    name: string;
    runMigrations: boolean;
  };
  jwt: {
    accessSecret: string;
    refreshSecret: string;
    accessTtl: string;
    refreshTtl: string;
  };
  bootstrapAdmin: {
    email?: string;
    password?: string;
  };
  /** Publishing stories to the public site, whichever bridge does it */
  publishing: {
    /** The language the site is published in (names of verdicts and categories come in this language) */
    language: string;
    /** How often the worker looks for publications to send */
    pollSeconds: number;
    /** A publication that keeps failing is given up on after this many attempts */
    maxAttempts: number;
  };
  /** Only the WordPress bridge reads these */
  wordpress: {
    url?: string;
    username?: string;
    /** An application password of a dedicated service user, not a personal account */
    applicationPassword?: string;
    timeoutSeconds: number;
  };
  rateLimit: {
    /** How many proxies sit in front of the app (a load balancer is one); 0 when it is reached directly */
    trustProxyHops: number;
    /** Failed logins for one email from one IP address */
    loginPair: FailureLimit;
    /** Failed logins for one email from any IP address */
    loginEmail: FailureLimit;
    /** Wrong current passwords in changePassword, per user */
    passwordChange: FailureLimit;
    /** Login requests per IP address */
    loginIp: RequestLimit;
    /** All requests per IP address */
    apiIp: RequestLimit;
  };
}

/** Each setting and the value used when it is not set. */
const RATE_LIMIT_DEFAULTS = {
  LOGIN_PAIR_MAX_FAILURES: 5,
  LOGIN_PAIR_WINDOW_SECONDS: 15 * 60,
  LOGIN_PAIR_LOCK_SECONDS: 15 * 60,
  LOGIN_EMAIL_MAX_FAILURES: 20,
  LOGIN_EMAIL_WINDOW_SECONDS: 60 * 60,
  LOGIN_EMAIL_LOCK_SECONDS: 15 * 60,
  PASSWORD_CHANGE_MAX_FAILURES: 5,
  PASSWORD_CHANGE_WINDOW_SECONDS: 15 * 60,
  PASSWORD_CHANGE_LOCK_SECONDS: 15 * 60,
  LOGIN_IP_MAX_REQUESTS: 30,
  LOGIN_IP_WINDOW_SECONDS: 60,
  API_IP_MAX_REQUESTS: 300,
  API_IP_WINDOW_SECONDS: 60,
} as const;

const rateLimitSetting = (name: keyof typeof RATE_LIMIT_DEFAULTS): number =>
  process.env[name] === undefined || process.env[name] === ''
    ? RATE_LIMIT_DEFAULTS[name]
    : Number(process.env[name]);

const PUBLISHING_DEFAULTS = {
  PUBLISHING_POLL_SECONDS: 5,
  PUBLISHING_MAX_ATTEMPTS: 5,
  WORDPRESS_TIMEOUT_SECONDS: 30,
} as const;

const publishingSetting = (name: keyof typeof PUBLISHING_DEFAULTS): number =>
  process.env[name] === undefined || process.env[name] === ''
    ? PUBLISHING_DEFAULTS[name]
    : Number(process.env[name]);

const REQUIRED = [
  'DATABASE_HOST',
  'DATABASE_USER',
  'DATABASE_PASSWORD',
  'DATABASE_NAME',
  'JWT_ACCESS_SECRET',
  'JWT_REFRESH_SECRET',
] as const;

const MIN_SECRET_LENGTH = 32;

/** Checks the environment once at start-up so a bad deployment fails fast with a clear message. */
export function validateEnv(
  env: Record<string, unknown>,
): Record<string, unknown> {
  const problems: string[] = [];

  for (const key of REQUIRED) {
    if (!env[key]) problems.push(`${key} is required`);
  }
  for (const key of ['JWT_ACCESS_SECRET', 'JWT_REFRESH_SECRET']) {
    const value = env[key];
    if (typeof value === 'string' && value.length < MIN_SECRET_LENGTH) {
      problems.push(`${key} must be at least ${MIN_SECRET_LENGTH} characters`);
    }
  }
  if (
    env['JWT_ACCESS_SECRET'] &&
    env['JWT_ACCESS_SECRET'] === env['JWT_REFRESH_SECRET']
  ) {
    problems.push('JWT_ACCESS_SECRET and JWT_REFRESH_SECRET must be different');
  }
  for (const key of ['PORT', 'DATABASE_PORT']) {
    if (env[key] !== undefined && !Number.isInteger(Number(env[key]))) {
      problems.push(`${key} must be a number`);
    }
  }
  const retention = env['SECURITY_LOG_RETENTION_DAYS'];
  if (
    retention !== undefined &&
    retention !== '' &&
    (!Number.isInteger(Number(retention)) || Number(retention) < 1)
  ) {
    problems.push(
      'SECURITY_LOG_RETENTION_DAYS must be a whole number of at least 1',
    );
  }
  for (const key of Object.keys(RATE_LIMIT_DEFAULTS)) {
    const value = env[key];
    if (value === undefined || value === '') continue;
    if (!Number.isInteger(Number(value)) || Number(value) < 1) {
      problems.push(`${key} must be a whole number of at least 1`);
    }
  }
  for (const key of Object.keys(PUBLISHING_DEFAULTS)) {
    const value = env[key];
    if (value === undefined || value === '') continue;
    if (!Number.isInteger(Number(value)) || Number(value) < 1) {
      problems.push(`${key} must be a whole number of at least 1`);
    }
  }
  const language = env['PUBLISHING_LANGUAGE'];
  if (
    typeof language === 'string' &&
    language !== '' &&
    !/^[a-z]{2,3}(-[a-z0-9]{2,8}){0,2}$/i.test(language)
  ) {
    problems.push('PUBLISHING_LANGUAGE must be a language code such as "en"');
  }
  const wordpress = [
    'WORDPRESS_URL',
    'WORDPRESS_USERNAME',
    'WORDPRESS_APP_PASSWORD',
  ];
  const given = wordpress.filter((key) => env[key]);
  if (given.length && given.length < wordpress.length) {
    problems.push(
      `${wordpress.join(', ')} must all be set to publish to WordPress (or none of them)`,
    );
  }
  if (env['WORDPRESS_URL']) {
    try {
      const { protocol } = new URL(String(env['WORDPRESS_URL']));
      if (protocol !== 'http:' && protocol !== 'https:') throw new Error();
    } catch {
      problems.push(
        'WORDPRESS_URL must be a web address such as https://example.org',
      );
    }
  }
  const hops = env['TRUST_PROXY_HOPS'];
  if (
    hops !== undefined &&
    hops !== '' &&
    (!Number.isInteger(Number(hops)) || Number(hops) < 0)
  ) {
    problems.push('TRUST_PROXY_HOPS must be a whole number, 0 or more');
  }

  if (problems.length) {
    throw new Error(`Invalid environment:\n - ${problems.join('\n - ')}`);
  }
  return env;
}

export default (): AppConfig => {
  const nodeEnv = process.env.NODE_ENV || 'development';
  return {
    nodeEnv,
    isProduction: nodeEnv === 'production',
    port: Number(process.env.PORT) || 3336,
    corsOrigins: (process.env.CORS_ORIGINS || '')
      .split(',')
      .map((origin) => origin.trim())
      .filter(Boolean),
    securityLogRetentionDays:
      Number(process.env.SECURITY_LOG_RETENTION_DAYS) || 180,
    database: {
      host: process.env.DATABASE_HOST,
      port: Number(process.env.DATABASE_PORT) || 5432,
      user: process.env.DATABASE_USER,
      password: process.env.DATABASE_PASSWORD,
      name: process.env.DATABASE_NAME,
      runMigrations: process.env.DATABASE_RUN_MIGRATIONS !== 'false',
    },
    jwt: {
      accessSecret: process.env.JWT_ACCESS_SECRET,
      refreshSecret: process.env.JWT_REFRESH_SECRET,
      accessTtl: process.env.JWT_ACCESS_TTL || '15m',
      refreshTtl: process.env.JWT_REFRESH_TTL || '7d',
    },
    bootstrapAdmin: {
      email: process.env.BOOTSTRAP_ADMIN_EMAIL,
      password: process.env.BOOTSTRAP_ADMIN_PASSWORD,
    },
    publishing: {
      language: (process.env.PUBLISHING_LANGUAGE || 'en').toLowerCase(),
      pollSeconds: publishingSetting('PUBLISHING_POLL_SECONDS'),
      maxAttempts: publishingSetting('PUBLISHING_MAX_ATTEMPTS'),
    },
    wordpress: {
      url: process.env.WORDPRESS_URL?.replace(/\/+$/, ''),
      username: process.env.WORDPRESS_USERNAME,
      applicationPassword: process.env.WORDPRESS_APP_PASSWORD,
      timeoutSeconds: publishingSetting('WORDPRESS_TIMEOUT_SECONDS'),
    },
    rateLimit: {
      trustProxyHops: Number(process.env.TRUST_PROXY_HOPS) || 0,
      loginPair: {
        maxFailures: rateLimitSetting('LOGIN_PAIR_MAX_FAILURES'),
        windowSeconds: rateLimitSetting('LOGIN_PAIR_WINDOW_SECONDS'),
        lockSeconds: rateLimitSetting('LOGIN_PAIR_LOCK_SECONDS'),
      },
      loginEmail: {
        maxFailures: rateLimitSetting('LOGIN_EMAIL_MAX_FAILURES'),
        windowSeconds: rateLimitSetting('LOGIN_EMAIL_WINDOW_SECONDS'),
        lockSeconds: rateLimitSetting('LOGIN_EMAIL_LOCK_SECONDS'),
      },
      passwordChange: {
        maxFailures: rateLimitSetting('PASSWORD_CHANGE_MAX_FAILURES'),
        windowSeconds: rateLimitSetting('PASSWORD_CHANGE_WINDOW_SECONDS'),
        lockSeconds: rateLimitSetting('PASSWORD_CHANGE_LOCK_SECONDS'),
      },
      loginIp: {
        maxRequests: rateLimitSetting('LOGIN_IP_MAX_REQUESTS'),
        windowSeconds: rateLimitSetting('LOGIN_IP_WINDOW_SECONDS'),
      },
      apiIp: {
        maxRequests: rateLimitSetting('API_IP_MAX_REQUESTS'),
        windowSeconds: rateLimitSetting('API_IP_WINDOW_SECONDS'),
      },
    },
  };
};
