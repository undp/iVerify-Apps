import { useCallback, useSyncExternalStore } from 'react';

/**
 * The Migration tab is hidden until a person who may import stories shows it (seven taps on the version line of the
 * profile page). Showing it is remembered in a cookie that ends after a day, and only for the person who showed it:
 * someone else signing in on the same browser does not get it. It only keeps the tab out of sight; the API checks the permission on every call.
 */
export const UNLOCK_COOKIE = 'iverify_migration_tab';
export const UNLOCK_SECONDS = 24 * 60 * 60;

const listeners = new Set<() => void>();
const changed = () => listeners.forEach((listener) => listener());

function readCookie(): string | null {
  const found = document.cookie
    .split('; ')
    .find((part) => part.startsWith(`${UNLOCK_COOKIE}=`));
  return found
    ? decodeURIComponent(found.slice(UNLOCK_COOKIE.length + 1))
    : null;
}

/** Whether this person has shown the tab in this browser during the last day */
export const isUnlocked = (userId: string | undefined): boolean =>
  !!userId && readCookie() === userId;

export function unlock(userId: string): void {
  const secure = window.location.protocol === 'https:' ? '; Secure' : '';
  document.cookie = `${UNLOCK_COOKIE}=${encodeURIComponent(userId)}; Max-Age=${UNLOCK_SECONDS}; Path=/; SameSite=Strict${secure}`;
  changed();
}

export function lock(): void {
  document.cookie = `${UNLOCK_COOKIE}=; Max-Age=0; Path=/; SameSite=Strict`;
  changed();
}

/** Whether the tab is shown for this person now, kept in step when it is shown or hidden anywhere in the app */
export function useMigrationUnlock(userId: string | undefined) {
  const subscribe = useCallback((listener: () => void) => {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  }, []);
  const unlocked = useSyncExternalStore(subscribe, () => isUnlocked(userId));
  return {
    unlocked,
    unlock: () => userId && unlock(userId),
    lock,
  };
}
