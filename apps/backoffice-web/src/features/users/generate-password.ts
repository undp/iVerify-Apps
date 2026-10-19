const CHARACTERS = {
  lower: 'abcdefghijkmnpqrstuvwxyz',
  upper: 'ABCDEFGHJKLMNPQRSTUVWXYZ',
  digit: '23456789',
  symbol: '!#$%&*?@',
};

/** A temporary password with a letter of each kind (12 characters), made with the browser's own random numbers. */
export function generatePassword(): string {
  const pick = (set: string) => {
    const value = new Uint32Array(1);
    crypto.getRandomValues(value);
    return set[value[0] % set.length];
  };
  const all = Object.values(CHARACTERS).join('');
  const chars = [
    pick(CHARACTERS.lower),
    pick(CHARACTERS.upper),
    pick(CHARACTERS.digit),
    pick(CHARACTERS.symbol),
    ...Array.from({ length: 8 }, () => pick(all)),
  ];
  // Shuffle, so the four kinds are not always at the start
  for (let i = chars.length - 1; i > 0; i -= 1) {
    const j = Number(pick('0123456789')) % (i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join('');
}
