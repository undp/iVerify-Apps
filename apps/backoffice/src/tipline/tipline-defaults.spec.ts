import { MESSAGE_KEYS } from '@iverify/backoffice-db';
import { TIPLINE_LIMITS } from './tipline.service';
import { MESSAGE_DEFAULTS } from './tipline-defaults';

describe('the delivered texts of the bot messages', () => {
  it('has English, French and Spanish for every message the bot sends', () => {
    for (const key of MESSAGE_KEYS) {
      expect(Object.keys(MESSAGE_DEFAULTS[key] ?? {}).sort()).toEqual([
        'en',
        'es',
        'fr',
      ]);
    }
  });

  it('keeps each text within what an admin could write for that message', () => {
    for (const key of MESSAGE_KEYS) {
      const limits = TIPLINE_LIMITS.message as Record<string, number>;
      const max = limits[key] ?? TIPLINE_LIMITS.defaultMessage;
      for (const text of Object.values(MESSAGE_DEFAULTS[key])) {
        expect(text.trim().length).toBeGreaterThan(0);
        expect(text.length).toBeLessThanOrEqual(max);
      }
    }
  });
});
