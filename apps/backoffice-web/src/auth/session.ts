/**
 * What the browser remembers of a sign-in. The access token is short-lived and only kept in memory. The
 * refresh token is what lets the person stay signed in: it goes to localStorage when "Keep me signed in on this
 * device" was ticked and to sessionStorage otherwise (gone when the tab closes). A page reload starts from the
 * refresh token.
 */
const KEY = 'iverify.refreshToken';

let accessToken: string | null = null;
const clearedListeners = new Set<() => void>();

const stores = (): Storage[] => {
  const found: Storage[] = [];
  for (const name of ['localStorage', 'sessionStorage'] as const) {
    try {
      found.push(window[name]);
    } catch {
      // Storage can be refused (a private window, blocked site data): the app then works until the page is closed
    }
  }
  return found;
};

const read = (storage: Storage): string | null => {
  try {
    return storage.getItem(KEY);
  } catch {
    return null;
  }
};

export interface Tokens {
  accessToken: string;
  refreshToken: string;
}

export const session = {
  accessToken: (): string | null => accessToken,

  refreshToken: (): string | null => {
    for (const storage of stores()) {
      const token = read(storage);
      if (token) return token;
    }
    return null;
  },

  /** A new sign-in. */
  start(tokens: Tokens, keepSignedIn: boolean): void {
    session.clearQuietly();
    accessToken = tokens.accessToken;
    const [local, tab] = [window.localStorage, window.sessionStorage];
    try {
      (keepSignedIn ? local : tab).setItem(KEY, tokens.refreshToken);
    } catch {
      // not kept across reloads
    }
  },

  /** New tokens after a refresh: the refresh token stays where it was. */
  renew(tokens: Tokens): void {
    accessToken = tokens.accessToken;
    const holder = stores().find((storage) => read(storage));
    try {
      (holder ?? window.sessionStorage).setItem(KEY, tokens.refreshToken);
    } catch {
      // not kept across reloads
    }
  },

  /** Signed out, or the refresh token was refused: forget everything and tell whoever is listening. */
  clear(): void {
    session.clearQuietly();
    clearedListeners.forEach((listener) => listener());
  },

  clearQuietly(): void {
    accessToken = null;
    for (const storage of stores()) {
      try {
        storage.removeItem(KEY);
      } catch {
        // nothing to do
      }
    }
  },

  /** Called when the session ends without the person asking for it. Gives how to stop listening. */
  onCleared(listener: () => void): () => void {
    clearedListeners.add(listener);
    return () => clearedListeners.delete(listener);
  },
};
