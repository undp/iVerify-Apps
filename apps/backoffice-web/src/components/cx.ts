/** Joins class names, leaving out whatever is falsy, so a component can add a class only when it applies. */
export const cx = (...parts: (string | false | null | undefined)[]): string =>
  parts.filter(Boolean).join(' ');
