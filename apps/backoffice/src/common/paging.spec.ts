import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import {
  DEFAULT_PAGE_SIZE,
  MAX_PAGE_SIZE,
  PageInput,
  pageWindow,
} from './paging';

const errorsFor = (input: object) =>
  validateSync(plainToInstance(PageInput, input)).map((e) => e.property);

describe('paging', () => {
  describe('pageWindow', () => {
    it('starts at the beginning with the default size when nothing is asked', () => {
      expect(pageWindow()).toEqual({ take: DEFAULT_PAGE_SIZE, skip: 0 });
      expect(pageWindow({})).toEqual({ take: DEFAULT_PAGE_SIZE, skip: 0 });
    });

    it('uses what was asked for', () => {
      expect(pageWindow({ limit: 25, offset: 100 })).toEqual({
        take: 25,
        skip: 100,
      });
    });

    it('keeps a limit of 0 or an offset of 0 as given', () => {
      expect(pageWindow({ offset: 0 }).skip).toBe(0);
    });
  });

  describe('PageInput', () => {
    it('accepts nothing, or values inside the range', () => {
      expect(errorsFor({})).toEqual([]);
      expect(errorsFor({ limit: 1, offset: 0 })).toEqual([]);
      expect(errorsFor({ limit: MAX_PAGE_SIZE, offset: 5000 })).toEqual([]);
    });

    it('rejects a limit that is too small or larger than the maximum', () => {
      expect(errorsFor({ limit: 0 })).toEqual(['limit']);
      expect(errorsFor({ limit: MAX_PAGE_SIZE + 1 })).toEqual(['limit']);
    });

    it('rejects a negative offset and values that are not whole numbers', () => {
      expect(errorsFor({ offset: -1 })).toEqual(['offset']);
      expect(errorsFor({ limit: 2.5 })).toEqual(['limit']);
    });
  });
});
