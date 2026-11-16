import { isHexColour, PALETTE } from '../lib/colour';
import { cx } from './cx';
import { FormField } from './form-field';
import { TextField } from './text-field';

/**
 * A colour to type as hex, beside a swatch of it, with the palette to pick from. `error` is the message when what is typed
 * is not a colour.
 */
export function ColourField({
  label,
  hint,
  error,
  paletteLabel,
  value,
  onChange,
  required,
}: {
  label: string;
  hint?: string;
  error?: string;
  /** Names the group of palette colours for screen readers */
  paletteLabel: string;
  value: string;
  onChange: (colour: string) => void;
  required?: boolean;
}) {
  return (
    <FormField label={label} hint={hint} error={error} required={required}>
      {(control) => (
        <div className="flex flex-col gap-3">
          <div className="flex items-center gap-2">
            <span
              aria-hidden="true"
              className="size-10 shrink-0 rounded-md border border-line"
              style={{
                backgroundColor: isHexColour(value) ? value : 'transparent',
              }}
            />
            <TextField
              {...control}
              className="w-36 font-mono"
              maxLength={7}
              value={value}
              onChange={(event) => onChange(event.target.value)}
            />
          </div>
          <div
            role="radiogroup"
            aria-label={paletteLabel}
            className="flex flex-wrap gap-2.5"
          >
            {PALETTE.map((colour) => (
              <button
                key={colour}
                type="button"
                role="radio"
                aria-checked={value.toLowerCase() === colour.toLowerCase()}
                aria-label={colour}
                onClick={() => onChange(colour)}
                style={{ backgroundColor: colour }}
                className={cx(
                  'size-5 rounded-full',
                  value.toLowerCase() === colour.toLowerCase() &&
                    'ring-2 ring-text ring-offset-2',
                )}
              />
            ))}
          </div>
        </div>
      )}
    </FormField>
  );
}
