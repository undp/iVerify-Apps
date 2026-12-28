import { X } from 'lucide-react';
import { useId, useState, type KeyboardEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { cx } from './cx';
import { fieldBox } from './text-field';

/** The shape a tag has once it is kept: lower case, no spaces at the ends, no repeats. */
const cleanTag = (text: string): string =>
  text.trim().replace(/\s+/g, ' ').toLowerCase();

interface Suggestion {
  tag: string;
  count: number;
}

/**
 * Chips for the tags a thing has and a box to add more. Enter or a comma adds what was typed, Backspace in the empty box
 * takes the last one off, and the tags already in use elsewhere are offered below so the same word is not spelled two
 * ways. `max` and `maxLength` are the limits the API keeps.
 */
export function TagInput({
  id,
  value,
  onChange,
  suggestions = [],
  disabled,
  max = 20,
  maxLength = 50,
  'aria-describedby': describedBy,
}: {
  id?: string;
  value: string[];
  onChange: (tags: string[]) => void;
  suggestions?: Suggestion[];
  disabled?: boolean;
  max?: number;
  maxLength?: number;
  'aria-describedby'?: string;
}) {
  const { t } = useTranslation();
  const [text, setText] = useState('');
  const listId = useId();
  const full = value.length >= max;

  // Adds what was typed or pasted; a comma ends a tag, so "a, b" adds two
  const add = (raw: string) => {
    const next = [...value];
    for (const part of raw.split(',')) {
      const tag = cleanTag(part).slice(0, maxLength);
      if (tag && next.length < max && !next.includes(tag)) next.push(tag);
    }
    setText('');
    if (next.length !== value.length) onChange(next);
  };
  const remove = (tag: string) =>
    onChange(value.filter((item) => item !== tag));

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter' || event.key === ',') {
      // Enter must not submit a form around the field
      event.preventDefault();
      add(text);
    } else if (event.key === 'Backspace' && !text && value.length) {
      remove(value[value.length - 1]);
    }
  };

  const typed = cleanTag(text);
  const offered = suggestions
    .filter(
      (item) =>
        !value.includes(item.tag) && (!typed || item.tag.includes(typed)),
    )
    .slice(0, 8);

  return (
    <div className="flex flex-col gap-2">
      <div
        className={cx(
          fieldBox,
          'flex min-h-10 flex-wrap items-center gap-1.5 p-1.5',
          disabled && 'bg-surface',
        )}
      >
        <ul className="contents" aria-label={t('tags.current')}>
          {value.map((tag) => (
            <li
              key={tag}
              className="inline-flex items-center gap-1 rounded-full bg-ui-blue-soft py-0.5 pr-1 pl-2.5 text-xs leading-5 text-ui-blue"
            >
              {tag}
              {!disabled && (
                <button
                  type="button"
                  aria-label={t('tags.remove', { tag })}
                  onClick={() => remove(tag)}
                  className="flex size-4 items-center justify-center rounded-full hover:bg-azure-100"
                >
                  <X aria-hidden="true" className="size-3" />
                </button>
              )}
            </li>
          ))}
        </ul>
        {!disabled && (
          <input
            id={id}
            aria-describedby={describedBy}
            aria-controls={offered.length ? listId : undefined}
            value={text}
            maxLength={maxLength}
            disabled={full}
            placeholder={
              full
                ? t('tags.full', { max })
                : value.length
                  ? ''
                  : t('tags.placeholder')
            }
            onChange={(event) =>
              event.target.value.includes(',')
                ? add(event.target.value)
                : setText(event.target.value)
            }
            onKeyDown={onKeyDown}
            onBlur={() => add(text)}
            className="min-w-24 flex-1 bg-transparent px-1.5 py-1 text-sm outline-none placeholder:text-text-subtle"
          />
        )}
        {disabled && !value.length && (
          <span className="px-1.5 text-sm text-text-subtle">
            {t('tags.none')}
          </span>
        )}
      </div>
      {!disabled && offered.length > 0 && (
        <ul
          id={listId}
          aria-label={t('tags.suggestions')}
          className="flex flex-wrap gap-1.5"
        >
          {offered.map((item) => (
            <li key={item.tag}>
              <button
                type="button"
                onClick={() => add(item.tag)}
                className="rounded-full border border-line-strong bg-white px-2.5 py-0.5 text-xs leading-5 text-text hover:border-primary hover:text-primary"
              >
                + {item.tag}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
