import { useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../auth/auth-context';
import { useToast } from '../../components/toast-context';
import { useMigrationUnlock } from './unlock';

/** Taps that show the Migration tab, and how many of them are left before the count is told */
export const TAPS_TO_SHOW = 7;
export const COUNT_FROM_TAP = 4;
/** Taps further apart than this start again from one */
export const TAP_WINDOW_MS = 2000;

const VERSION =
  typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : 'development';

/**
 * "Version 1.2.3" at the foot of the profile page. For a person who may import stories, tapping it seven times shows
 * the Migration tab in Configurations (like the build number in Android's developer options): from the fourth tap a
 * message says how many are left. For everyone else it is only text.
 */
export function VersionLine() {
  const { t } = useTranslation();
  const { user, can } = useAuth();
  const toast = useToast();
  const { unlocked, unlock } = useMigrationUnlock(user?.id);
  const taps = useRef({ count: 0, at: 0 });

  const tap = () => {
    if (unlocked) {
      toast.info(t('migration.unlock.already'));
      return;
    }
    const now = Date.now();
    const state = taps.current;
    state.count = now - state.at > TAP_WINDOW_MS ? 1 : state.count + 1;
    state.at = now;
    if (state.count >= TAPS_TO_SHOW) {
      state.count = 0;
      unlock();
      toast.success(t('migration.unlock.shown'));
    } else if (state.count >= COUNT_FROM_TAP) {
      toast.info(
        t('migration.unlock.remaining', {
          count: TAPS_TO_SHOW - state.count,
        }),
      );
    }
  };

  const text = t('profile.version', { version: VERSION });
  // For everyone else it is only text, not a control that does nothing
  if (!can('story.import')) {
    return <p className="text-sm text-text-muted">{text}</p>;
  }
  return (
    <button
      type="button"
      onClick={tap}
      className="cursor-default self-start text-left text-sm text-text-muted outline-none select-none focus-visible:ring-2 focus-visible:ring-primary/40"
    >
      {text}
    </button>
  );
}
