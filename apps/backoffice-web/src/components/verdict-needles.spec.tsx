import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { needleAt, needlePath, withNeedles } from '../lib/verdict-needle';
import { VerdictIcon } from './verdict-badge';

describe('The needle of a verdict gauge', () => {
  it('runs from far right for the first (truest) verdict to far left for the last, evenly between', () => {
    expect([0, 1, 2, 3, 4].map((i) => needleAt(i, 5))).toEqual([
      1, 0.75, 0.5, 0.25, 0,
    ]);
    expect(needleAt(0, 1)).toBe(0.5);
  });

  it('follows the order of the list, whatever order it arrives in', () => {
    const verdicts = withNeedles([
      { id: 'false', position: 3 },
      { id: 'true', position: 1 },
      { id: 'mixed', position: 2 },
    ]);
    expect(verdicts.map((v) => [v.id, v.needle])).toEqual([
      ['true', 1],
      ['mixed', 0.5],
      ['false', 0],
    ]);
  });

  it('points up for the middle, right for the truth and left for the false', () => {
    const [, middleX, middleY] =
      /L([\d.]+) ([\d.-]+)/.exec(needlePath(0.5)) ?? [];
    expect(Number(middleX)).toBeCloseTo(8, 1);
    expect(Number(middleY)).toBeLessThan(8.66667 - 3);
    const end = (needle: number) => {
      const [, x, y] = /L([\d.]+) ([\d.-]+)/.exec(needlePath(needle)) ?? [];
      return { x: Number(x), y: Number(y) };
    };
    expect(end(1).x).toBeGreaterThan(10);
    expect(end(0).x).toBeLessThan(6);
    // far left and far right are mirror images
    expect(end(1).x - 8).toBeCloseTo(8 - end(0).x, 1);
    expect(end(1).y).toBeCloseTo(end(0).y, 1);
  });

  it('draws a different needle for each verdict, not only a different colour', () => {
    const needle = (n: number) =>
      render(
        <VerdictIcon verdict={{ name: 'x', colour: '#c62828', needle: n }} />,
      )
        .container.querySelectorAll('path')[1]
        .getAttribute('d');
    expect(new Set([0, 0.25, 0.5, 0.75, 1].map(needle)).size).toBe(5);
  });
});
