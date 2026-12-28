/** Where the needle of a verdict gauge points: the scale from false (far left) to true (far right). */

/**
 * Where the needle of the verdict at `index` of `total` points. The list runs from the truest verdict to the least true,
 * so the first points furthest right, the last furthest left and the others are spread evenly between; the order an admin
 * gives the verdicts is the scale.
 */
export const needleAt = (index: number, total: number): number =>
  total <= 1 ? 0.5 : 1 - index / (total - 1);

/** The verdicts in the order of their position, each with the needle that goes with its place in the list. */
export function withNeedles<T extends { position: number }>(
  verdicts: T[],
): (T & { needle: number })[] {
  return [...verdicts]
    .sort((a, b) => a.position - b.position)
    .map((verdict, index, all) => ({
      ...verdict,
      needle: needleAt(index, all.length),
    }));
}

// The needle turns about the centre of the gauge, as far as 75 degrees to either side of upright
const NEEDLE_REACH = 75;
const NEEDLE_LENGTH = 3.33333;

/** The line of a needle in the 16 px box of the gauge: from its centre, towards `needle` (0 far left, 1 far right). */
export function needlePath(needle = 0.5): string {
  const angle = ((needle - 0.5) * 2 * NEEDLE_REACH * Math.PI) / 180;
  const x = 8 + NEEDLE_LENGTH * Math.sin(angle);
  const y = 8.66667 - NEEDLE_LENGTH * Math.cos(angle);
  return `M8 8.66667L${x.toFixed(2)} ${y.toFixed(2)}`;
}
