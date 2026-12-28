import { useRef, useState } from 'react';
import { useCriteria, useDefaultCriteria } from '../../api/lookups';

interface Line {
  text: string;
  checked: boolean;
}

/**
 * A checklist of a story (the editorial review or the final quality check): the items an admin set up, which of them
 * are ticked, and ticking one. A story keeps the text of each ticked item, so the items are found by it.
 */
export function useChecklist(
  kind: 'REVIEW' | 'FINAL',
  recordedLines: Line[],
  save: (
    checks: { criterionId: string; checked: boolean }[],
  ) => Promise<unknown>,
) {
  const criteria = useCriteria(kind);
  const recorded = useDefaultCriteria(kind);

  const serverTicks = Object.fromEntries(
    (recorded.data ?? []).map((item) => [
      item.id,
      recordedLines.some((line) => line.checked && line.text === item.text),
    ]),
  );
  const [ticks, setTicks] = useState<Record<string, boolean>>(serverTicks);
  // While ticks are being saved, the latest ones, updated at once: two clicks before the screen is drawn again must
  // both count
  const latest = useRef(ticks);
  const inFlight = useRef(0);
  const serverKey = JSON.stringify(serverTicks);
  const [seenKey, setSeenKey] = useState(serverKey);
  // The ticks are saved one after the other, each with the whole set, so a quick run of clicks ends as it looks
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const [saving, setSaving] = useState(0);
  // The ticks the server now has replace the ones shown (after a refetch, or another person ticking)
  // (not while a tick is being saved: the server does not have it yet)
  if (saving === 0 && serverKey !== seenKey) {
    setSeenKey(serverKey);
    setTicks(JSON.parse(serverKey) as Record<string, boolean>);
  }

  const items = criteria.data ?? [];
  const count = items.filter((item) => ticks[item.id]).length;
  const total = items.length;

  const tick = (id: string, checked: boolean) => {
    const next = {
      ...(inFlight.current > 0 ? latest.current : ticks),
      [id]: checked,
    };
    latest.current = next;
    inFlight.current += 1;
    setTicks(next);
    setSaving((current) => current + 1);
    queue.current = queue.current
      .then(() =>
        save(
          items.map((item) => ({
            criterionId: item.id,
            checked: !!next[item.id],
          })),
        ),
      )
      .catch(() => undefined)
      .finally(() => {
        inFlight.current -= 1;
        setSaving((current) => current - 1);
      });
  };

  return {
    items,
    ticks,
    count,
    total,
    // An empty list asks for nothing, but only once the list is known
    all: criteria.isSuccess && recorded.isSuccess && count === total,
    saving,
    tick,
  };
}
