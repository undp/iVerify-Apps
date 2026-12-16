import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { TiplineController } from './tipline.controller';

describe('TiplineController', () => {
  let storage: { get: jest.Mock };
  let stories: { seesClaimFile: jest.Mock };
  let controller: TiplineController;
  const user = (...permissions: string[]) =>
    ({ id: 'u1', permissions }) as never;
  const response = () => ({ setHeader: jest.fn(), end: jest.fn() });

  beforeEach(() => {
    storage = { get: jest.fn() };
    stories = { seesClaimFile: jest.fn() };
    controller = new TiplineController(storage as never, stories as never);
  });

  describe('a file someone sent', () => {
    it('is sent with its type, and is not found when there is none', async () => {
      storage.get.mockResolvedValueOnce({
        data: Buffer.from('x'),
        mimeType: 'image/jpeg',
      });
      const headers: Record<string, string> = {};
      let ended: Buffer | undefined;
      await controller.media('wamid.1', user('intake.view'), {
        setHeader: (name: string, value: string) => {
          headers[name] = value;
        },
        end: (data: Buffer) => {
          ended = data;
        },
      });
      expect(storage.get).toHaveBeenCalledWith('tipline/wamid.1');
      expect(headers['Content-Type']).toBe('image/jpeg');
      expect(headers['Cache-Control']).toBe('private, no-store');
      expect(ended).toEqual(Buffer.from('x'));

      storage.get.mockResolvedValueOnce(null);
      await expect(
        controller.media('wamid.2', user('intake.view'), response()),
      ).rejects.toBeInstanceOf(NotFoundException);
      // Someone who sees intakes is not asked about stories
      expect(stories.seesClaimFile).not.toHaveBeenCalled();
    });

    it('is sent without the intake permission only when it came with a story the person may see', async () => {
      const checker = user('story.view', 'story.edit');
      stories.seesClaimFile.mockResolvedValueOnce(false);
      await expect(
        controller.media('wamid.1', checker, response()),
      ).rejects.toBeInstanceOf(ForbiddenException);
      expect(storage.get).not.toHaveBeenCalled();

      stories.seesClaimFile.mockResolvedValueOnce(true);
      storage.get.mockResolvedValueOnce({
        data: Buffer.from('x'),
        mimeType: 'image/jpeg',
      });
      const sent = response();
      await controller.media('wamid.1', checker, sent);
      expect(sent.end).toHaveBeenCalled();
      expect(stories.seesClaimFile).toHaveBeenLastCalledWith(
        'wamid.1',
        checker,
      );
    });
  });
});
