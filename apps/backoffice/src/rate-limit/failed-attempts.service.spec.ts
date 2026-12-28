import { FailedAttemptsService, hashKeyPart } from './failed-attempts.service';

describe('FailedAttemptsService', () => {
  const query = jest.fn();
  const service = new FailedAttemptsService({ query } as never);
  const limit = { maxFailures: 5, windowSeconds: 900, lockSeconds: 600 };

  beforeEach(() => query.mockReset());

  describe('consume', () => {
    it('lets an attempt through while the count is within the limit', async () => {
      query.mockResolvedValue([{ failures: 3, retryAfter: 0 }]);

      expect(await service.consume('some-key', limit)).toEqual({
        wait: 0,
        blockStarted: false,
      });
      expect(query).toHaveBeenCalledTimes(1);
    });

    it('lets the last allowed attempt through', async () => {
      query.mockResolvedValue([{ failures: 5, retryAfter: 0 }]);

      expect(await service.consume('some-key', limit)).toEqual({
        wait: 0,
        blockStarted: false,
      });
    });

    it('counts the attempt for the key using the window from the limit', async () => {
      query.mockResolvedValue([{ failures: 1, retryAfter: 0 }]);

      await service.consume('some-key', limit);

      expect(query.mock.calls[0][1]).toEqual(['some-key', 900]);
    });

    it('blocks the key when the limit is passed and says how long to wait', async () => {
      query
        .mockResolvedValueOnce([{ failures: 6, retryAfter: 0 }])
        .mockResolvedValueOnce([{ retryAfter: 600 }]);

      expect(await service.consume('some-key', limit)).toEqual({
        wait: 600,
        blockStarted: true,
      });
      expect(query.mock.calls[1][1]).toEqual(['some-key', 600]);
    });

    it('reports the time left on a block that is already in place, without extending it', async () => {
      query.mockResolvedValue([{ failures: 9, retryAfter: 420 }]);

      expect(await service.consume('some-key', limit)).toEqual({
        wait: 420,
        blockStarted: false,
      });
      expect(query).toHaveBeenCalledTimes(1);
    });

    it('still blocks for the full time if the lock row cannot be read back', async () => {
      query
        .mockResolvedValueOnce([{ failures: 6, retryAfter: 0 }])
        .mockResolvedValueOnce([]);

      expect(await service.consume('some-key', limit)).toEqual({
        wait: 600,
        blockStarted: true,
      });
    });
  });

  describe('reset', () => {
    it('deletes the counters for the given keys', async () => {
      await service.reset(['a', 'b']);

      expect(query).toHaveBeenCalledWith(expect.stringContaining('ANY($1)'), [
        ['a', 'b'],
      ]);
    });

    it('deletes every counter under a prefix', async () => {
      await service.resetPrefix('login:pair:abc:');

      expect(query).toHaveBeenCalledWith(expect.stringContaining('LIKE $1'), [
        'login:pair:abc:%',
      ]);
    });
  });

  describe('hashKeyPart', () => {
    it('gives the same 64 character hex text every time and never contains the input', () => {
      const hashed = hashKeyPart('person@example.org');

      expect(hashed).toBe(hashKeyPart('person@example.org'));
      expect(hashed).toMatch(/^[0-9a-f]{64}$/);
      expect(hashed).not.toContain('person');
    });

    it('differs for different input', () => {
      expect(hashKeyPart('203.0.113.7')).not.toBe(hashKeyPart('203.0.113.8'));
    });
  });
});
