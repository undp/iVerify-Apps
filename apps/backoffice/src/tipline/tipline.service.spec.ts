import { BadRequestException, NotFoundException } from '@nestjs/common';
import { Caller } from '../common/caller';
import { TiplineMenuItem, TiplineSettings } from '@iverify/backoffice-db';
import { TiplineService } from './tipline.service';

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
  let stored: TiplineMenuItem[];
  let row: Partial<TiplineSettings>;
  let service: TiplineService;

  beforeEach(() => {
    stored = [item('a', 1), item('b', 2, 'reply')];
    row = {
      id: 1,
      whatsappEnabled: true,
      messengerEnabled: false,
      whatsappStatus: null,
      whatsappCheckedAt: null,
      messengerStatus: null,
      messengerCheckedAt: null,
    };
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
      findOne: jest.fn(() => Promise.resolve({ ...row })),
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
    service = new TiplineService(
      settings as never,
      menu as never,
      messages as never,
      translations as never,
      audit as never,
    );
  });

  describe('the channels being switched on and off', () => {
    it('switches a channel off and on, recording each, and does nothing when nothing changes', async () => {
      await service.setChannelEnabled('whatsapp', false, by);
      expect(manager.update).toHaveBeenCalledWith(
        expect.anything(),
        { id: 1 },
        { whatsappEnabled: false },
      );
      expect(audit.record.mock.calls[0][0]).toMatchObject({
        action: 'tipline.channel_disabled',
        changes: { channel: 'whatsapp', enabled: [true, false] },
      });

      manager.update.mockClear();
      audit.record.mockClear();
      await service.setChannelEnabled('messenger', true, by);
      expect(manager.update).toHaveBeenCalledWith(
        expect.anything(),
        { id: 1 },
        { messengerEnabled: true },
      );
      expect(audit.record.mock.calls[0][0]).toMatchObject({
        action: 'tipline.channel_enabled',
      });

      manager.update.mockClear();
      audit.record.mockClear();
      await service.setChannelEnabled('whatsapp', true, by);
      expect(manager.update).not.toHaveBeenCalled();
      expect(audit.record).not.toHaveBeenCalled();
    });

    it('refuses a channel it does not know', async () => {
      await expect(
        service.setChannelEnabled('telegram' as never, true, by),
      ).rejects.toBeInstanceOf(BadRequestException);
    });
  });

  describe('the WhatsApp platform', () => {
    it('is what the triage service last recorded, with when it checked', async () => {
      const checkedAt = new Date('2026-10-22T09:00:00Z');
      row.whatsappStatus = {
        configured: true,
        online: true,
        displayPhoneNumber: '+232 30 968 702',
        verifiedName: 'iVerify',
        entryPoint: 'https://wa.me/23230968702',
        error: null,
      };
      row.whatsappCheckedAt = checkedAt;
      await expect(service.whatsappPlatform()).resolves.toEqual({
        configured: true,
        online: true,
        displayPhoneNumber: '+232 30 968 702',
        verifiedName: 'iVerify',
        entryPoint: 'https://wa.me/23230968702',
        error: null,
        checkedAt,
      });
    });

    it('is not set up and never checked until triage has looked', async () => {
      await expect(service.whatsappPlatform()).resolves.toEqual({
        configured: false,
        online: false,
        displayPhoneNumber: null,
        verifiedName: null,
        entryPoint: null,
        error: null,
        checkedAt: null,
      });
    });
  });

  describe('the Messenger platform', () => {
    it('is what the triage service last recorded for the Page, apart from WhatsApp', async () => {
      const checkedAt = new Date('2026-11-02T09:00:00Z');
      row.messengerStatus = {
        configured: true,
        online: true,
        displayPhoneNumber: null,
        verifiedName: 'iVerify Tipline',
        entryPoint: 'https://m.me/iverify',
        error: null,
      };
      row.messengerCheckedAt = checkedAt;
      await expect(service.messengerPlatform()).resolves.toEqual({
        configured: true,
        online: true,
        displayPhoneNumber: null,
        verifiedName: 'iVerify Tipline',
        entryPoint: 'https://m.me/iverify',
        error: null,
        checkedAt,
      });
      await expect(service.whatsappPlatform()).resolves.toMatchObject({
        configured: false,
        checkedAt: null,
      });
    });

    it('is not set up and never checked until triage has looked', async () => {
      await expect(service.messengerPlatform()).resolves.toMatchObject({
        configured: false,
        online: false,
        checkedAt: null,
      });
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
  });
});
