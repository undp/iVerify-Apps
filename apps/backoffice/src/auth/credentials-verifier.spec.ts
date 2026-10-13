import { LocalCredentialsVerifier } from './credentials-verifier';
import { PasswordService } from './password.service';
import { User } from '../database/entities/user.entity';

describe('LocalCredentialsVerifier', () => {
  const passwords = new PasswordService();
  const findByEmail = jest.fn();
  const verifier = new LocalCredentialsVerifier(
    { findByEmail } as never,
    passwords,
  );
  let hash: string;

  beforeAll(async () => {
    hash = await passwords.hash('the-right-password');
  });

  beforeEach(() => findByEmail.mockReset());

  const buildUser = (overrides: Partial<User> = {}) =>
    ({
      id: 'user-1',
      passwordHash: hash,
      isActive: true,
      ...overrides,
    }) as User;

  it('returns the user for the right password', async () => {
    findByEmail.mockResolvedValue(buildUser());
    expect(
      await verifier.verify('a@example.org', 'the-right-password'),
    ).toMatchObject({ id: 'user-1' });
  });

  it('returns null for the wrong password', async () => {
    findByEmail.mockResolvedValue(buildUser());
    expect(
      await verifier.verify('a@example.org', 'a-wrong-password'),
    ).toBeNull();
  });

  it('returns null for an inactive user even with the right password', async () => {
    findByEmail.mockResolvedValue(buildUser({ isActive: false }));
    expect(
      await verifier.verify('a@example.org', 'the-right-password'),
    ).toBeNull();
  });

  it('returns null for an unknown email and still does the password work', async () => {
    findByEmail.mockResolvedValue(null);
    const spend = jest.spyOn(passwords, 'spendVerificationTime');

    expect(await verifier.verify('nobody@example.org', 'whatever')).toBeNull();
    expect(spend).toHaveBeenCalledTimes(1);
  });

  it('returns null for a user who has not set a password yet', async () => {
    findByEmail.mockResolvedValue(buildUser({ passwordHash: null }));
    expect(await verifier.verify('a@example.org', 'anything')).toBeNull();
  });
});
