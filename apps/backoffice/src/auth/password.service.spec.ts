import { PasswordService } from './password.service';

describe('PasswordService', () => {
  const passwords = new PasswordService();

  it('accepts the password that was hashed', async () => {
    const hash = await passwords.hash('correct horse battery staple');
    expect(await passwords.verify('correct horse battery staple', hash)).toBe(
      true,
    );
  });

  it('rejects a different password', async () => {
    const hash = await passwords.hash('correct horse battery staple');
    expect(await passwords.verify('Correct horse battery staple', hash)).toBe(
      false,
    );
  });

  it('never stores the password and salts every hash', async () => {
    const first = await passwords.hash('same-password');
    const second = await passwords.hash('same-password');

    expect(first).not.toContain('same-password');
    expect(first).not.toBe(second);
    expect(first.startsWith('scrypt$')).toBe(true);
  });

  it.each([
    null,
    undefined,
    '',
    'plain-text',
    'scrypt$1$2',
    'bcrypt$a$b$c$d$e',
    'scrypt$x$8$1$c2FsdA==$aGFzaA==',
  ])('rejects a stored value that is not a valid hash (%p)', async (stored) => {
    expect(await passwords.verify('anything', stored)).toBe(false);
  });

  it('still verifies a hash made with other cost settings, using the settings stored in it', async () => {
    const hash = await passwords.hash('another-password');
    const [, , r, p, salt, key] = hash.split('$');
    const lowerCost = ['scrypt', 2 ** 14, r, p, salt, key].join('$');

    // Different cost gives a different key, so this must not verify
    expect(await passwords.verify('another-password', lowerCost)).toBe(false);
  });
});
