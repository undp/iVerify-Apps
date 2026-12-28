import { apiAddress } from '../graphql/transport';
import { needlePath } from '../lib/verdict-needle';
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

/** A verdict as the API describes it: the name, the colour an admin chose and the icon they uploaded, if any. */
export interface VerdictInfo {
  name: string;
  colour: string;
  iconUrl?: string | null;
  /** Where its needle points on the scale, from 0 (far left, false) to 1 (far right, true); upright when not given */
  needle?: number;
}

/** A half-circle gauge in any colour, for a verdict that has no icon of its own. */
function ColourGauge({ colour, needle }: { colour: string; needle?: number }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="2 -0.33 12 12"
      fill="none"
      className="size-5 shrink-0"
    >
      <path
        d="M8 2.66667C4.68851 2.66667 2 5.35518 2 8.66667H14C14 5.35518 11.3115 2.66667 8 2.66667"
        fill={colour}
      />
      <path
        d={needlePath(needle)}
        stroke="white"
        strokeWidth="1.33333"
        strokeLinecap="round"
      />
    </svg>
  );
}

/** The icon of a verdict: the picture uploaded for it, or a gauge in its colour with its needle at its place on the scale. */
export function VerdictIcon({
  verdict,
  className = 'size-5',
}: {
  verdict: VerdictInfo;
  className?: string;
}) {
  return verdict.iconUrl ? (
    <img
      src={apiAddress(verdict.iconUrl)}
      alt=""
      className={cx('shrink-0', className)}
    />
  ) : (
    <ColourGauge colour={verdict.colour} needle={verdict.needle} />
  );
}

/** A verdict from the API: its icon and name in the colour it was given. `null` is a story that has none yet. */
export function VerdictLabel({
  verdict,
  fallback,
}: {
  verdict: VerdictInfo | null | undefined;
  /** What to say for a story with no verdict ("Not rated yet") */
  fallback: string;
}) {
  if (!verdict)
    return <span className="text-sm text-text-muted">{fallback}</span>;
  return (
    <span
      className="inline-flex items-center gap-1.5 text-sm leading-5 font-medium"
      style={{ color: verdict.colour }}
    >
      <VerdictIcon verdict={verdict} />
      {verdict.name}
    </span>
  );
}
