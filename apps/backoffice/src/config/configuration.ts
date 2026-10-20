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
  /** The largest JSON request the API takes, in kilobytes (a page of stories to import is the biggest) */
  requestBodyLimitKb: number;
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
  /** The import of stories from another system */
  import: {
    /** Let the pictures be fetched from addresses inside this network (only for trying things locally) */
    allowPrivateImageHosts: boolean;
  };
  /** Where files such as story pictures are kept (an S3 bucket); with no bucket, no pictures can be stored */
  storage: {
    bucket?: string;
    region: string;
    /** For an S3-compatible server instead of AWS (S3Mock, LocalStack, ...) */
    endpoint?: string;
    /** Addresses like https://host/bucket/key instead of https://bucket.host/key; most compatible servers need it */
    forcePathStyle: boolean;
    /** Put in front of every key, so that several deployments can share one bucket, such as "cv/" */
    keyPrefix: string;
  };
  /** Outgoing email over SMTP; with no host, no email is sent */
  mail: {
    host?: string;
    port: number;
    /** True for a connection that is encrypted from the start (usually port 465) */
    secure: boolean;
    user?: string;
    password?: string;
    /** The address emails come from, such as "iVerify <no-reply@example.org>" */
    from?: string;
  };
  /** The tipline: how the back office talks to WhatsApp (the Meta Cloud API). With no settings, there is no tipline. */
  tipline: {
    whatsapp: {
      /** The permanent access token of the Meta app's system user */
      accessToken?: string;
      /** The ID of the WhatsApp business phone number (not the phone number itself) */
      phoneNumberId?: string;
      /** The word Meta sends when it checks the webhook address; chosen here and typed in the Meta app */
      verifyToken?: string;
      /** The Meta app's secret, which messages are signed with */
      appSecret?: string;
      apiVersion: string;
      /** Only changed to try things against a stand-in */
      graphUrl: string;
    };
  };
  /** The daily email to subscribers about what was fact-checked */
  digest: {
    /** The time of day it is sent, HH:MM */
    time: string;
    /** The time zone that time is in */
    timezone: string;
    /** The key the site's newsletter plugin wants for its list of subscribers */
    subscribersApiKey?: string;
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

const DIGEST_TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

const isTimeZone = (name: string): boolean => {
  try {
    new Intl.DateTimeFormat('en', { timeZone: name });
    return true;
  } catch {
    return false;
  }
};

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
  if (env['MAIL_HOST'] && !env['MAIL_FROM']) {
    problems.push('MAIL_FROM is required when MAIL_HOST is set');
  }
  if (env['MAIL_FROM'] && !String(env['MAIL_FROM']).includes('@')) {
    problems.push('MAIL_FROM must be an email address');
  }
  if (!env['MAIL_USER'] !== !env['MAIL_PASSWORD']) {
    problems.push('MAIL_USER and MAIL_PASSWORD must be set together');
  }
  const mailPort = env['MAIL_PORT'];
  if (
    mailPort !== undefined &&
    mailPort !== '' &&
    (!Number.isInteger(Number(mailPort)) ||
      Number(mailPort) < 1 ||
      Number(mailPort) > 65535)
  ) {
    problems.push('MAIL_PORT must be a port number');
  }
  const digestTime = env['DIGEST_TIME'];
  if (
    digestTime !== undefined &&
    digestTime !== '' &&
    !DIGEST_TIME.test(String(digestTime))
  ) {
    problems.push('DIGEST_TIME must be a time of day such as 00:00');
  }
  const digestZone = env['DIGEST_TIMEZONE'] || env['CRON_TIMEZONE'];
  if (digestZone && !isTimeZone(String(digestZone))) {
    problems.push('DIGEST_TIMEZONE must be a time zone such as UTC');
  }
  const whatsapp = [
    'WHATSAPP_ACCESS_TOKEN',
    'WHATSAPP_PHONE_NUMBER_ID',
    'WHATSAPP_VERIFY_TOKEN',
    'WHATSAPP_APP_SECRET',
  ];
  const whatsappGiven = whatsapp.filter((key) => env[key]);
  if (whatsappGiven.length && whatsappGiven.length < whatsapp.length) {
    problems.push(
      `${whatsapp.join(', ')} must all be set for the WhatsApp tipline (or none of them)`,
    );
  }
  if (
    env['WHATSAPP_API_VERSION'] &&
    !/^v\d+\.\d+$/.test(String(env['WHATSAPP_API_VERSION']))
  ) {
    problems.push('WHATSAPP_API_VERSION must look like v21.0');
  }
  if (env['WHATSAPP_GRAPH_URL']) {
    try {
      const { protocol } = new URL(String(env['WHATSAPP_GRAPH_URL']));
      if (protocol !== 'http:' && protocol !== 'https:') throw new Error();
    } catch {
      problems.push('WHATSAPP_GRAPH_URL must be a web address');
    }
  }
  if (env['S3_ENDPOINT']) {
    try {
      const { protocol } = new URL(String(env['S3_ENDPOINT']));
      if (protocol !== 'http:' && protocol !== 'https:') throw new Error();
    } catch {
      problems.push(
        'S3_ENDPOINT must be a web address such as https://s3.example.org',
      );
    }
  }
  if (env['S3_KEY_PREFIX'] && /^\/|\.\./.test(String(env['S3_KEY_PREFIX']))) {
    problems.push('S3_KEY_PREFIX must not start with / or contain ..');
  }
  const bodyLimit = env['REQUEST_BODY_LIMIT_KB'];
  if (
    bodyLimit !== undefined &&
    bodyLimit !== '' &&
    (!Number.isInteger(Number(bodyLimit)) ||
      Number(bodyLimit) < 100 ||
      Number(bodyLimit) > 51200)
  ) {
    problems.push(
      'REQUEST_BODY_LIMIT_KB must be a whole number from 100 to 51200',
    );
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
    requestBodyLimitKb: Number(process.env.REQUEST_BODY_LIMIT_KB) || 2048,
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
    import: {
      allowPrivateImageHosts: process.env.IMPORT_IMAGE_ALLOW_PRIVATE === 'true',
    },
    storage: {
      bucket: process.env.S3_BUCKET || undefined,
      region: process.env.S3_REGION || 'us-east-1',
      endpoint: process.env.S3_ENDPOINT?.replace(/\/+$/, '') || undefined,
      forcePathStyle: process.env.S3_FORCE_PATH_STYLE === 'true',
      keyPrefix: (process.env.S3_KEY_PREFIX || '')
        .replace(/\/*$/, '/')
        .replace(/^\/$/, ''),
    },
    mail: {
      host: process.env.MAIL_HOST || undefined,
      port: Number(process.env.MAIL_PORT) || 587,
      secure: process.env.MAIL_SECURE === 'true',
      user: process.env.MAIL_USER || undefined,
      password: process.env.MAIL_PASSWORD || undefined,
      from: process.env.MAIL_FROM || undefined,
    },
    tipline: {
      whatsapp: {
        accessToken: process.env.WHATSAPP_ACCESS_TOKEN || undefined,
        phoneNumberId: process.env.WHATSAPP_PHONE_NUMBER_ID || undefined,
        verifyToken: process.env.WHATSAPP_VERIFY_TOKEN || undefined,
        appSecret: process.env.WHATSAPP_APP_SECRET || undefined,
        apiVersion: process.env.WHATSAPP_API_VERSION || 'v21.0',
        graphUrl: (
          process.env.WHATSAPP_GRAPH_URL || 'https://graph.facebook.com'
        ).replace(/\/+$/, ''),
      },
    },
    digest: {
      time: process.env.DIGEST_TIME || '00:00',
      timezone:
        process.env.DIGEST_TIMEZONE || process.env.CRON_TIMEZONE || 'UTC',
      subscribersApiKey: process.env.SUBSCRIBE_API_KEY || undefined,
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
