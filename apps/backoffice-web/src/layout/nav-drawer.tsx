import { ChevronRight } from 'lucide-react';
import {
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { useLocation } from 'react-router';
import { cx } from '../components/cx';
import { NavigationLinks } from './sidebar';

/** How far a finger has to move before it is a drag and not a tap */
const DRAG_FROM = 8;

/**
 * The navigation on a phone: out of the way until it is wanted, with a small handle on the left edge. Tap the handle,
 * or drag it to the right, and the panel slides out over the page (drag the panel back, tap the dark area or press
 * Escape to put it away; choosing a page does too).
 */
export function NavDrawer() {
  const { t } = useTranslation();
  const location = useLocation();
  // The page it was opened on: choosing a page (a new location) puts the panel away without anything having to close it
  const [openOn, setOpenOn] = useState<string | null>(null);
  const open = openOn === location.key;
  const setOpen = (value: boolean) => setOpenOn(value ? location.key : null);
  // While a finger drags it: how much of the panel shows, in pixels; otherwise nothing
  const [shown, setShown] = useState<number | null>(null);
  // How wide the panel is, measured when a finger goes down on it
  const [size, setSize] = useState(288);
  const panel = useRef<HTMLElement>(null);
  const gesture = useRef<{
    x: number;
    start: number;
    moved: boolean;
    last: number;
  } | null>(null);
  const dragged = useRef(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) =>
      event.key === 'Escape' && setOpenOn(null);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  const width = () => panel.current?.offsetWidth ?? 240;
  const begin = (event: ReactPointerEvent, start: number) => {
    gesture.current = { x: event.clientX, start, moved: false, last: start };
    setSize(width());
  };
  const move = (event: ReactPointerEvent) => {
    const g = gesture.current;
    if (!g) return;
    const dx = event.clientX - g.x;
    if (!g.moved) {
      if (Math.abs(dx) < DRAG_FROM) return;
      g.moved = true;
      // From here the panel follows the finger, wherever the finger goes
      event.currentTarget.setPointerCapture?.(event.pointerId);
    }
    g.last = Math.min(Math.max(g.start + dx, 0), width());
    setShown(g.last);
  };
  const end = () => {
    const g = gesture.current;
    gesture.current = null;
    if (!g?.moved) return;
    dragged.current = true;
    setOpen(g.last > width() / 2);
    setShown(null);
  };

  const dragging = shown !== null;
  const revealed = dragging ? shown / size : open ? 1 : 0;
  // Drawn straight in the page, outside the layout, so that nothing around it can move it: it stays where it is put
  // while the page scrolls
  return createPortal(
    <>
      <button
        type="button"
        aria-label={t('nav.open')}
        aria-expanded={open}
        aria-controls="nav-drawer"
        onClick={() => {
          // A drag that ended on the handle is not also a tap
          if (dragged.current) dragged.current = false;
          else setOpen(true);
        }}
        onPointerDown={(event) => {
          begin(event, 0);
          // The handle is narrow: without this a drag leaves it at once and it stops hearing the finger or the mouse
          event.currentTarget.setPointerCapture?.(event.pointerId);
        }}
        onPointerMove={move}
        onPointerUp={end}
        onPointerCancel={end}
        className={cx(
          'fixed top-[50dvh] left-0 z-30 flex h-16 w-4 -translate-y-1/2 touch-none items-center justify-center rounded-r-lg bg-primary text-white shadow-primary transition-opacity',
          (open || dragging) && 'pointer-events-none opacity-0',
        )}
      >
        <ChevronRight aria-hidden="true" className="size-4" strokeWidth={3} />
      </button>

      {/* The dark area that puts the panel away when it is tapped */}
      <div
        aria-hidden="true"
        onClick={() => setOpen(false)}
        style={{ opacity: revealed }}
        className={cx(
          'fixed inset-0 z-40 bg-slate-900/40',
          !dragging && 'transition-opacity duration-200',
          !open && !dragging && 'pointer-events-none',
        )}
      />

      <aside
        ref={panel}
        id="nav-drawer"
        aria-label={t('nav.label')}
        inert={!open}
        onPointerDown={(event) => begin(event, width())}
        onPointerMove={move}
        onPointerUp={end}
        onPointerCancel={end}
        style={{
          transform: dragging
            ? `translateX(${shown - size}px)`
            : open
              ? 'translateX(0)'
              : 'translateX(-100%)',
        }}
        className={cx(
          // pan-y: the list inside still scrolls up and down, and a sideways swipe is left for closing it
          'fixed inset-y-0 left-0 z-50 flex h-dvh w-72 max-w-[85%] touch-pan-y flex-col justify-between gap-4 border-r border-gray-200 bg-white px-3 py-6 shadow-menu motion-reduce:transition-none',
          !dragging &&
            'transition-[transform,visibility] duration-200 ease-out',
          !open && !dragging && 'invisible',
        )}
      >
        <NavigationLinks />
      </aside>
    </>,
    document.body,
  );
}
