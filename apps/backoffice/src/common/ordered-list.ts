import { BadRequestException } from '@nestjs/common';

/**
 * For a list the admins put in order (verdicts, checklist items): works out the new positions.
 * `requestedIds` must hold every id of `currentIds` exactly once. Returns null when the order is
 * already what was asked for, so nothing needs saving.
 */
export function planReorder(
  currentIds: string[],
  requestedIds: string[],
): { id: string; position: number }[] | null {
  const unique = new Set(requestedIds);
  const current = new Set(currentIds);
  if (
    unique.size !== requestedIds.length ||
    requestedIds.length !== currentIds.length ||
    requestedIds.some((id) => !current.has(id))
  ) {
    throw new BadRequestException(
      'The new order must list every item exactly once',
    );
  }
  if (requestedIds.every((id, index) => id === currentIds[index])) return null;
  return requestedIds.map((id, index) => ({ id, position: index + 1 }));
}
