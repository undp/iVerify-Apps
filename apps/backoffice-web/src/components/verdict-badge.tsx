import { cx } from './cx';

/** The gauges the design draws for the delivered verdicts. A verdict made later brings its own icon. */
export type VerdictKind =
  'false' | 'misleading' | 'unverified' | 'partial' | 'correct' | 'baseless';

// The fill and where the needle points, in the 16 px box of the design's gauge. The first four are the design's own
// files; the amber "Unverified" and grey "Baseless" ones are not exported yet, so they follow the same shape.
const gauges: Record<VerdictKind, { fill: string; needle: string }> = {
  false: { fill: '#EF4444', needle: 'M8 8.66667L5.33333 6' },
  misleading: { fill: '#F59E0B', needle: 'M8 8.66667L6.66667 5.33333' },
  unverified: { fill: '#EAB308', needle: 'M8 8.66667V5.33333' },
  partial: { fill: '#65A30D', needle: 'M8 8.66667L9.33333 5.33333' },
  correct: { fill: '#059669', needle: 'M8 8.66667L10.6667 6' },
  baseless: { fill: '#64748B', needle: 'M8 8.66667L8 5.33333' },
};

const labelColour: Record<VerdictKind, string> = {
  false: 'text-verdict-false',
  misleading: 'text-verdict-misleading',
  unverified: 'text-verdict-unverified',
  partial: 'text-verdict-partial',
  correct: 'text-verdict-correct',
  baseless: 'text-verdict-baseless',
};

/**
 * The half-circle gauge with its needle. The design's file draws the gauge small inside a 16 px box with empty margins;
 * the view box here is cropped to the gauge itself (12 wide, centred in a square) so that `size-5` (20 px, the height of
 * the text line) shows it at the full width of that box.
 */
export function VerdictGauge({
  kind,
  className = 'size-5',
}: {
  kind: VerdictKind;
  className?: string;
}) {
  const gauge = gauges[kind];
  return (
    <svg
      aria-hidden="true"
      viewBox="2 -0.33 12 12"
      fill="none"
      className={cx('shrink-0', className)}
    >
      <path
        d="M8 2.66667C4.68851 2.66667 2 5.35518 2 8.66667H14C14 5.35518 11.3115 2.66667 8 2.66667"
        fill={gauge.fill}
      />
      <path
        d={gauge.needle}
        stroke="white"
        strokeWidth="1.33333"
        strokeLinecap="round"
      />
    </svg>
  );
}

/** A verdict: its gauge and its name in the verdict's colour. `null` is a story that has none yet. */
export function VerdictBadge({
  kind,
  children,
}: {
  kind: VerdictKind | null;
  children: string;
}) {
  if (!kind) {
    return <span className="text-sm text-text-muted">{children}</span>;
  }
  return (
    <span
      className={cx(
        'inline-flex items-center gap-2 text-sm leading-5 font-medium',
        labelColour[kind],
      )}
    >
      <VerdictGauge kind={kind} />
      {children}
    </span>
  );
}
