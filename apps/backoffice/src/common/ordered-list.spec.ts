import { BadRequestException } from '@nestjs/common';
import { planReorder } from './ordered-list';

describe('planReorder', () => {
  it('numbers the items from 1 in the requested order', () => {
    expect(planReorder(['a', 'b', 'c'], ['c', 'a', 'b'])).toEqual([
      { id: 'c', position: 1 },
      { id: 'a', position: 2 },
      { id: 'b', position: 3 },
    ]);
  });

  it('returns null when the order is already the requested one', () => {
    expect(planReorder(['a', 'b'], ['a', 'b'])).toBeNull();
    expect(planReorder([], [])).toBeNull();
  });

  it('refuses an order that leaves an item out', () => {
    expect(() => planReorder(['a', 'b', 'c'], ['a', 'b'])).toThrow(
      BadRequestException,
    );
  });

  it('refuses an order that repeats an item', () => {
    expect(() => planReorder(['a', 'b'], ['a', 'a'])).toThrow(
      BadRequestException,
    );
  });

  it('refuses an order with an item that is not in the list', () => {
    expect(() => planReorder(['a', 'b'], ['a', 'x'])).toThrow(
      BadRequestException,
    );
  });
});
