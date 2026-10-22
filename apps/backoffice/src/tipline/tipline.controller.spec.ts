import { NotFoundException } from '@nestjs/common';
import { TiplineController } from './tipline.controller';

describe('TiplineController', () => {
  let storage: { get: jest.Mock };
  let controller: TiplineController;

  beforeEach(() => {
    storage = { get: jest.fn() };
    controller = new TiplineController(storage as never);
  });

  describe('a file someone sent', () => {
    it('is sent with its type, and is not found when there is none', async () => {
      storage.get.mockResolvedValueOnce({
        data: Buffer.from('x'),
        mimeType: 'image/jpeg',
      });
      const headers: Record<string, string> = {};
      let ended: Buffer | undefined;
      await controller.media('wamid.1', {
        setHeader: (name: string, value: string) => {
          headers[name] = value;
        },
        end: (data: Buffer) => {
          ended = data;
        },
      });
      expect(storage.get).toHaveBeenCalledWith('tipline/wamid.1');
      expect(headers['Content-Type']).toBe('image/jpeg');
      expect(headers['Cache-Control']).toContain('private');
      expect(ended).toEqual(Buffer.from('x'));

      storage.get.mockResolvedValueOnce(null);
      await expect(
        controller.media('wamid.2', { setHeader: jest.fn(), end: jest.fn() }),
      ).rejects.toBeInstanceOf(NotFoundException);
    });
  });
});
