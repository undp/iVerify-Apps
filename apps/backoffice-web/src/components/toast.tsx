import { AlertTriangle, CheckCircle2, Info, X, XCircle } from 'lucide-react';
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { useTranslation } from 'react-i18next';
import { cx } from './cx';
import { ToastContext, type ToastApi } from './toast-context';

type ToastKind = 'success' | 'error' | 'info' | 'warning';
interface ToastItem {
  id: number;
  kind: ToastKind;
  message: string;
  /** Playing its exit animation; removed when that is over */
  leaving?: boolean;
}

// What each kind looks like and how long it stays: a warning or an error stays longer so it can be read
const KINDS = {
  success: {
    Icon: CheckCircle2,
    icon: 'text-success',
    border: 'border-emerald-200',
    lifetime: 4000,
  },
  info: {
    Icon: Info,
    icon: 'text-info',
    border: 'border-sky-200',
    lifetime: 4000,
  },
  warning: {
    Icon: AlertTriangle,
    icon: 'text-warning',
    border: 'border-amber-200',
    lifetime: 6000,
  },
  error: {
    Icon: XCircle,
    icon: 'text-danger',
    border: 'border-red-200',
    lifetime: 8000,
  },
} satisfies Record<ToastKind, object>;
/** How long the exit animation runs (theme.css) before the toast is taken out */
const EXIT = 200;

function Toast({
  item,
  onDismiss,
}: {
  item: ToastItem;
  onDismiss: (id: number) => void;
}) {
  const { t } = useTranslation();
  useEffect(() => {
    const timer = setTimeout(
      () => onDismiss(item.id),
      KINDS[item.kind].lifetime,
    );
    return () => clearTimeout(timer);
    // Not `item` itself: it changes when the toast starts leaving, and the timer must not start again
  }, [item.id, item.kind, onDismiss]);
  const { Icon, icon, border } = KINDS[item.kind];
  return (
    // The slot collapses to nothing while the toast leaves, so the ones below glide up instead of jumping
    <div
      className={cx(
        'grid transition-[grid-template-rows] duration-200 ease-in-out motion-reduce:transition-none',
        item.leaving ? 'grid-rows-[0fr]' : 'grid-rows-[1fr]',
      )}
    >
      {/* The padding leaves room for the shadow, which the clipping would cut off */}
      <div className="min-h-0 overflow-hidden p-1.5">
        <div
          role={item.kind === 'error' ? 'alert' : 'status'}
          className={cx(
            'flex w-80 items-start gap-3 rounded-lg border bg-white p-4 text-sm shadow-menu',
            item.leaving
              ? 'motion-safe:animate-toast-out'
              : 'motion-safe:animate-toast-in',
            border,
          )}
        >
          <Icon
            aria-hidden="true"
            className={cx('mt-0.5 size-4 shrink-0', icon)}
          />
          <p className="min-w-0 flex-1 [overflow-wrap:anywhere] text-text">
            {item.message}
          </p>
          <button
            type="button"
            aria-label={t('common.dismiss')}
            onClick={() => onDismiss(item.id)}
            className="text-slate-400 hover:text-text"
          >
            <X aria-hidden="true" className="size-4" />
          </button>
        </div>
      </div>
    </div>
  );
}

/** Holds the short messages ("User added", "Could not save") in the top-right corner. Put it once, near the root. */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const next = useRef(0);
  const dismiss = useCallback((id: number) => {
    setItems((all) =>
      all.map((item) => (item.id === id ? { ...item, leaving: true } : item)),
    );
    setTimeout(
      () => setItems((all) => all.filter((item) => item.id !== id)),
      EXIT,
    );
  }, []);
  const add = useCallback((kind: ToastKind, message: string) => {
    next.current += 1;
    const id = next.current;
    setItems((all) => [...all.slice(-3), { id, kind, message }]);
  }, []);
  const api = useMemo<ToastApi>(
    () => ({
      success: (message) => add('success', message),
      error: (message) => add('error', message),
      info: (message) => add('info', message),
      warning: (message) => add('warning', message),
    }),
    [add],
  );
  return (
    <ToastContext.Provider value={api}>
      {children}
      <div className="fixed top-4.5 right-4.5 z-[60] flex flex-col">
        {items.map((item) => (
          <Toast key={item.id} item={item} onDismiss={dismiss} />
        ))}
      </div>
    </ToastContext.Provider>
  );
}
