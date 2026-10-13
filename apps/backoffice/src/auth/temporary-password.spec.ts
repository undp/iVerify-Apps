import {
  generateTemporaryPassword,
  TEMPORARY_PASSWORD_LENGTH,
} from './temporary-password';

describe('generateTemporaryPassword', () => {
  it('makes a password of the expected length', () => {
    expect(generateTemporaryPassword()).toHaveLength(TEMPORARY_PASSWORD_LENGTH);
    expect(generateTemporaryPassword(24)).toHaveLength(24);
  });

  it('never uses characters that are easy to mix up', () => {
    const many = Array.from({ length: 500 }, () =>
      generateTemporaryPassword(),
    ).join('');
    expect(many).not.toMatch(/[01OIl]/);
    expect(many).toMatch(/^[A-Za-z0-9]+$/);
  });

  it('gives a different password every time', () => {
    const passwords = new Set(
      Array.from({ length: 200 }, () => generateTemporaryPassword()),
    );
    expect(passwords.size).toBe(200);
  });

  it('uses lower case, upper case and digits', () => {
    const many = Array.from({ length: 50 }, () =>
      generateTemporaryPassword(),
    ).join('');
    expect(many).toMatch(/[a-z]/);
    expect(many).toMatch(/[A-Z]/);
    expect(many).toMatch(/[2-9]/);
  });
});
