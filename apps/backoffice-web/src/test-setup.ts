import '@testing-library/jest-dom/vitest';
import { cleanup, configure } from '@testing-library/react';
import { afterEach } from 'vitest';
import './i18n';

// Screens load their code and their data before they show: give a query for what is shown time to find it. The first
// screen with the editor in it can take several seconds to load when the machine is busy (CI runs every project's tests at
// once), so this is generous: it only costs time when something is really wrong.
configure({ asyncUtilTimeout: 15000 });

afterEach(() => cleanup());

// jsdom lacks what Radix's select and menus ask the browser for
window.HTMLElement.prototype.hasPointerCapture ??= () => false;
window.HTMLElement.prototype.setPointerCapture ??= () => undefined;
window.HTMLElement.prototype.releasePointerCapture ??= () => undefined;
window.HTMLElement.prototype.scrollIntoView ??= () => undefined;
// ... and what the text editor asks for when it keeps the cursor in view after text is written into it
Range.prototype.getClientRects ??= () =>
  ({
    length: 0,
    item: () => null,
    [Symbol.iterator]: [][Symbol.iterator],
  }) as never;
Range.prototype.getBoundingClientRect ??= () => new DOMRect();
globalThis.ResizeObserver ??= class {
  observe() {
    /* nothing to measure in jsdom */
  }
  unobserve() {
    /* nothing to measure in jsdom */
  }
  disconnect() {
    /* nothing to measure in jsdom */
  }
};
