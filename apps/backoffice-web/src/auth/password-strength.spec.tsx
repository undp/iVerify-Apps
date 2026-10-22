import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import '../test/render-app';
import { PasswordStrength } from './password-strength';

/** The four bars under the box, as the classes that decide their colour. */
const bars = (password: string) => {
  const { container } = render(<PasswordStrength password={password} />);
  return [...container.querySelectorAll('[aria-hidden="true"] > span')].map(
    (bar) => bar.className,
  );
};

describe('PasswordStrength bars', () => {
  it('lights none for no password, and every bar grey', () => {
    expect(bars('').every((c) => c.includes('bg-slate-200'))).toBe(true);
  });

  it('lights one red bar for a weak password and two amber ones for a fair one', () => {
    const weak = bars('a');
    expect(weak[0]).toContain('bg-error');
    expect(weak.slice(1).every((c) => c.includes('bg-slate-200'))).toBe(true);
    const fair = bars('Ab1');
    expect(fair.slice(0, 2).every((c) => c.includes('bg-warning'))).toBe(true);
  });

  it('lights three blue bars for a good password, with no grey on them', () => {
    const good = bars('Abcdefghij1');
    expect(good.slice(0, 3).every((c) => c.includes('bg-azure-400'))).toBe(
      true,
    );
    // one background only, so the grey of an unlit bar cannot win over the blue
    expect(good.slice(0, 3).some((c) => c.includes('bg-slate-200'))).toBe(
      false,
    );
    expect(good[3]).toContain('bg-slate-200');
  });

  it('lights all four green bars for a strong password', () => {
    expect(bars('Abcdefghij1!').every((c) => c.includes('bg-success'))).toBe(
      true,
    );
  });
});
