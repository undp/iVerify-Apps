import { BadRequestException, NotFoundException } from '@nestjs/common';
import { Caller } from '../common/caller';
import { TiplineMenuItem } from '../database/entities/tipline.entity';
import { TiplineService } from './tipline.service';
import { WhatsAppError } from './whatsapp-client';

const by: Caller = {
  user: {
    id: 'admin-1',
    email: 'admin@example.org',
    name: 'Admin',
    roleId: 'admin-role',
    roleName: 'Admin',
    permissions: ['config.manage'],
    mustChangePassword: false,
  },
  ip: '203.0.113.7',
};

const item = (id: string, position: number, kind = 'submit_claim') =>
  ({ id, position, kind }) as TiplineMenuItem;

describe('TiplineService', () => {
  let settings: {
    findOne: jest.Mock;
    save: jest.Mock;
    create: jest.Mock;
    manager: object;
  };
  let menu: { find: jest.Mock; findOne: jest.Mock; manager: object };
  let messages: { find: jest.Mock; findOne: jest.Mock; manager: object };
  let manager: {
    update: jest.Mock;
    count: jest.Mock;
    maximum: jest.Mock;
    create: jest.Mock;
    save: jest.Mock;
    delete: jest.Mock;
    query: jest.Mock;
  };
  let translations: {
    resolve: jest.Mock;
    forAdmin: jest.Mock;
    ownTexts: jest.Mock;
    apply: jest.Mock;
    removeAll: jest.Mock;
  };
  let audit: { record: jest.Mock };
  let whatsapp: { isConfigured: jest.Mock; account: jest.Mock };
  let stored: TiplineMenuItem[];
  let paused: boolean;
  let service: TiplineService;

  beforeEach(() => {
    stored = [item('a', 1), item('b', 2, 'reply')];
    paused = false;
    manager = {
      update: jest.fn(),
      count: jest.fn().mockResolvedValue(2),
      maximum: jest.fn().mockResolvedValue(2),
      create: jest.fn((_e: unknown, data: object) => data),
      save: jest.fn((data: object) => {
        const saved = { id: 'new', ...data } as TiplineMenuItem;
        stored.push(saved);
        return Promise.resolve(saved);
      }),
      delete: jest.fn(),
      query: jest.fn(),
    };
    const transaction = {
      transaction: jest.fn((work: (m: object) => unknown) => work(manager)),
    };
    settings = {
      findOne: jest.fn(() => Promise.resolve({ id: 1, botPaused: paused })),
      save: jest.fn(),
      create: jest.fn(),
      manager: transaction,
    };
    menu = {
      find: jest.fn(() => Promise.resolve(stored)),
      findOne: jest.fn(({ where }: { where: { id: string } }) =>
        Promise.resolve(stored.find((i) => i.id === where.id) ?? null),
      ),
      manager: transaction,
    };
    messages = {
      find: jest.fn().mockResolvedValue([
        { id: 'w', key: 'welcome' },
        { id: 'i', key: 'inactive' },
      ]),
      findOne: jest.fn(({ where }: { where: { id: string } }) =>
        Promise.resolve(where.id === 'w' ? { id: 'w', key: 'welcome' } : null),
      ),
      manager: transaction,
    };
    translations = {
      resolve: jest.fn((_t: string, ids: string[]) =>
        Promise.resolve(
          new Map(
            ids.map((id) => [
              id,
              { label: `label ${id}`, reply: '', text: `text ${id}` },
            ]),
          ),
        ),
      ),
      forAdmin: jest.fn(() => Promise.resolve(new Map())),
      ownTexts: jest
        .fn()
        .mockResolvedValue({ en: { label: 'Old', text: 'Old' } }),
      apply: jest.fn(),
      removeAll: jest.fn(),
    };
    audit = { record: jest.fn() };
    whatsapp = {
      isConfigured: jest.fn().mockReturnValue(true),
      account: jest.fn().mockResolvedValue({
        displayPhoneNumber: '+232 30 968 702',
        verifiedName: 'iVerify',
      }),
    };
    service = new TiplineService(
      settings as never,
      menu as never,
      messages as never,
      translations as never,
      audit as never,
      whatsapp as never,
    );
  });

  describe('the bot being paused', () => {
    it('pauses and resumes, recording each, and does nothing when nothing changes', async () => {
      await service.setPaused(true, by);
      expect(manager.update).toHaveBeenCalledWith(
        expect.anything(),
        { id: 1 },
        { botPaused: true },
      );
      expect(audit.record.mock.calls[0][0]).toMatchObject({
        action: 'tipline.bot_paused',
      });
      manager.update.mockClear();
      audit.record.mockClear();
      await service.setPaused(false, by);
      expect(manager.update).not.toHaveBeenCalled();
      expect(audit.record).not.toHaveBeenCalled();
    });

    it('says whether it is paused', async () => {
      paused = true;
      await expect(service.isPaused()).resolves.toBe(true);
    });
  });

  describe('the WhatsApp platform', () => {
    it('is online, with the number and the address that opens a conversation', async () => {
      await expect(service.whatsappPlatform()).resolves.toEqual({
        configured: true,
        online: true,
        displayPhoneNumber: '+232 30 968 702',
        verifiedName: 'iVerify',
        entryPoint: 'https://wa.me/23230968702',
        error: null,
      });
    });

    it('says why it is not online when Meta refuses', async () => {
      whatsapp.account.mockRejectedValue(
        new WhatsAppError('Invalid OAuth access token', 401),
      );
      await expect(service.whatsappPlatform()).resolves.toMatchObject({
        configured: true,
        online: false,
        error: 'Invalid OAuth access token',
      });
    });

    it('asks Meta nothing when it is not set up', async () => {
      whatsapp.isConfigured.mockReturnValue(false);
      await expect(service.whatsappPlatform()).resolves.toMatchObject({
        configured: false,
        online: false,
        error: null,
      });
      expect(whatsapp.account).not.toHaveBeenCalled();
    });
  });

  describe('the menu', () => {
    it('adds an option at the end', async () => {
      await service.createMenuItem(
        'submit_claim',
        [{ languageCode: 'en', label: 'Submit a claim' }],
        by,
      );
      expect(manager.create).toHaveBeenCalledWith(TiplineMenuItem, {
        kind: 'submit_claim',
        position: 3,
      });
      expect(translations.apply).toHaveBeenCalledWith(
        'tipline_menu_item',
        'new',
        [
          {
            languageCode: 'en',
            fields: { label: 'Submit a claim', reply: undefined },
          },
        ],
        expect.objectContaining({ requiredInEnglish: ['label'] }),
        manager,
      );
      expect(audit.record.mock.calls[0][0]).toMatchObject({
        action: 'tipline.menu_item_created',
      });
    });

    it('wants the reply text in English for an option that replies', async () => {
      await expect(
        service.createMenuItem(
          'reply',
          [{ languageCode: 'en', label: 'About' }],
          by,
        ),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(manager.save).not.toHaveBeenCalled();
    });

    it('refuses an eleventh option', async () => {
      manager.count.mockResolvedValue(10);
      await expect(
        service.createMenuItem(
          'submit_claim',
          [{ languageCode: 'en', label: 'More' }],
          by,
        ),
      ).rejects.toThrow(/at most 10 options/);
    });

    it('saves only what changed, and nothing when nothing did', async () => {
      await service.updateMenuItem(
        'a',
        [{ languageCode: 'en', label: 'Old' }],
        by,
      );
      expect(translations.apply).not.toHaveBeenCalled();
      await service.updateMenuItem(
        'a',
        [{ languageCode: 'en', label: 'New' }],
        by,
      );
      expect(translations.apply).toHaveBeenCalledTimes(1);
      expect(audit.record.mock.calls[0][0]).toMatchObject({
        action: 'tipline.menu_item_updated',
      });
    });

    it('says an option that is not there is not there', async () => {
      await expect(
        service.updateMenuItem('zzz', [{ languageCode: 'en', label: 'x' }], by),
      ).rejects.toBeInstanceOf(NotFoundException);
    });

    it('puts the options in the order given', async () => {
      await service.reorderMenu(['b', 'a'], by);
      expect(manager.update).toHaveBeenCalledWith(
        TiplineMenuItem,
        { id: 'b' },
        { position: 1 },
      );
      expect(manager.update).toHaveBeenCalledWith(
        TiplineMenuItem,
        { id: 'a' },
        { position: 2 },
      );
    });

    it('removes an option with its texts and closes the gap', async () => {
      await service.removeMenuItem('a', by);
      expect(translations.removeAll).toHaveBeenCalledWith(
        'tipline_menu_item',
        'a',
        manager,
      );
      expect(manager.delete).toHaveBeenCalledWith(TiplineMenuItem, { id: 'a' });
      expect(manager.query).toHaveBeenCalled();
    });
  });

  describe('the messages', () => {
    it('lists them with their text', async () => {
      const list = await service.listMessages();
      expect(list.map((view) => [view.message.key, view.text])).toEqual([
        ['welcome', 'text w'],
        ['inactive', 'text i'],
      ]);
    });

    it('changes the text of one, with a shorter limit for the menu button', async () => {
      messages.findOne.mockResolvedValueOnce({ id: 'btn', key: 'menu_button' });
      await service.updateMessage(
        'btn',
        [{ languageCode: 'en', text: 'Pick one' }],
        by,
      );
      expect(translations.apply).toHaveBeenCalledWith(
        'tipline_message',
        'btn',
        expect.anything(),
        { requiredInEnglish: ['text'], maxLength: { text: 20 } },
        manager,
      );
    });

    it('says a message that is not there is not there', async () => {
      await expect(
        service.updateMessage('zzz', [{ languageCode: 'en', text: 'x' }], by),
      ).rejects.toBeInstanceOf(NotFoundException);
    });

    it('gives the bot the texts by key', async () => {
      await expect(service.botTexts('fr')).resolves.toEqual({
        welcome: 'text w',
        inactive: 'text i',
      });
      expect(translations.resolve).toHaveBeenCalledWith(
        'tipline_message',
        ['w', 'i'],
        'fr',
      );
    });
  });
});
