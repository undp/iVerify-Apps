import { ConfigService } from '@nestjs/config';
import { LoginAttemptsService } from './login-attempts.service';
import { TooManyRequestsError } from './too-many-requests.error';

const rateLimit = {
  loginPair: { maxFailures: 5, windowSeconds: 900, lockSeconds: 900 },
  loginEmail: { maxFailures: 20, windowSeconds: 3600, lockSeconds: 900 },
  passwordChange: { maxFailures: 5, windowSeconds: 900, lockSeconds: 600 },
};

describe('LoginAttemptsService', () => {
  const consume = jest.fn();
  const reset = jest.fn();
  const resetPrefix = jest.fn();
  const service = new LoginAttemptsService(
    { consume, reset, resetPrefix } as never,
    new ConfigService({ rateLimit }) as never,
  );

  beforeEach(() => {
    jest.resetAllMocks();
    consume.mockResolvedValue(0);
  });

  describe('consumeLogin', () => {
    it('counts the attempt for the email from this address, then for the email from anywhere', async () => {
      await service.consumeLogin('person@example.org', '203.0.113.7');

      expect(consume).toHaveBeenCalledTimes(2);
      expect(consume.mock.calls[0][0]).toMatch(
        /^login:pair:[0-9a-f]{64}:[0-9a-f]{64}$/,
      );
      expect(consume.mock.calls[0][1]).toBe(rateLimit.loginPair);
      expect(consume.mock.calls[1][0]).toMatch(/^login:email:[0-9a-f]{64}$/);
      expect(consume.mock.calls[1][1]).toBe(rateLimit.loginEmail);
    });

    it('keeps neither the email nor the address in the keys', async () => {
      await service.consumeLogin('person@example.org', '203.0.113.7');

      for (const [key] of consume.mock.calls) {
        expect(key).not.toContain('person');
        expect(key).not.toContain('203.0.113.7');
      }
    });

    it('treats upper and lower case and spaces in the email as the same account', async () => {
      await service.consumeLogin('Person@Example.org ', '203.0.113.7');
      await service.consumeLogin('person@example.org', '203.0.113.7');

      expect(consume.mock.calls[0][0]).toBe(consume.mock.calls[2][0]);
      expect(consume.mock.calls[1][0]).toBe(consume.mock.calls[3][0]);
    });

    it('counts different addresses separately, but the email once across all of them', async () => {
      await service.consumeLogin('person@example.org', '203.0.113.7');
      await service.consumeLogin('person@example.org', '198.51.100.9');

      expect(consume.mock.calls[0][0]).not.toBe(consume.mock.calls[2][0]);
      expect(consume.mock.calls[1][0]).toBe(consume.mock.calls[3][0]);
    });

    it('blocks when this address has made too many attempts, and does not touch the count for the email', async () => {
      consume.mockResolvedValueOnce(840);

      const error = await service
        .consumeLogin('person@example.org', '203.0.113.7')
        .catch((e: unknown) => e);

      expect(error).toBeInstanceOf(TooManyRequestsError);
      expect((error as TooManyRequestsError).retryAfterSeconds).toBe(840);
      expect(consume).toHaveBeenCalledTimes(1);
    });

    it('blocks when the email has had too many attempts from anywhere', async () => {
      consume.mockResolvedValueOnce(0).mockResolvedValueOnce(300);

      await expect(
        service.consumeLogin('person@example.org', '203.0.113.7'),
      ).rejects.toMatchObject({
        retryAfterSeconds: 300,
        extensions: { code: 'TOO_MANY_REQUESTS' },
      });
    });
  });

  describe('clearLogin', () => {
    it('forgets the counters of the email for this address and overall', async () => {
      await service.consumeLogin('person@example.org', '203.0.113.7');
      const [pairKey] = consume.mock.calls[0];
      const [emailKey] = consume.mock.calls[1];

      await service.clearLogin('person@example.org', '203.0.113.7');

      expect(reset).toHaveBeenCalledWith([pairKey, emailKey]);
    });
  });

  describe('password change', () => {
    it('counts attempts per user against the password change limit', async () => {
      await service.consumePasswordChange('user-1');

      expect(consume).toHaveBeenCalledWith(
        'password-change:user-1',
        rateLimit.passwordChange,
      );
    });

    it('blocks the user when they have tried too often', async () => {
      consume.mockResolvedValue(120);

      await expect(
        service.consumePasswordChange('user-1'),
      ).rejects.toMatchObject({
        retryAfterSeconds: 120,
      });
    });

    it('forgets the counter once the password was changed', async () => {
      await service.clearPasswordChange('user-1');

      expect(reset).toHaveBeenCalledWith(['password-change:user-1']);
    });
  });

  describe('clearForUser', () => {
    it('forgets every login and password change counter of the user', async () => {
      await service.consumeLogin('person@example.org', '203.0.113.7');
      const [emailKey] = consume.mock.calls[1];
      const hashedEmail = emailKey.replace('login:email:', '');

      await service.clearForUser('Person@Example.org', 'user-1');

      expect(resetPrefix).toHaveBeenCalledWith(`login:pair:${hashedEmail}:`);
      expect(reset).toHaveBeenCalledWith([emailKey, 'password-change:user-1']);
    });
  });
});
