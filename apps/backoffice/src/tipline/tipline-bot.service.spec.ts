import { createHash } from 'node:crypto';
import { TiplineBotService, readMessages } from './tipline-bot.service';

const PHONE_ID = '1055';
const FROM = '23230968702';
const userKey = createHash('sha256').update(FROM).digest('hex');

const TEXTS = {
  welcome: 'Welcome',
  menu_prompt: 'Choose',
  menu_button: 'Options',
  claim_prompt: 'Send the claim',
  acknowledgement: 'Thank you',
  inactive: 'Not taking claims',
};
const MENU = [
  { id: 'm1', kind: 'submit_claim', label: 'Submit a claim', reply: '' },
  { id: 'm2', kind: 'reply', label: 'About', reply: 'About this tipline' },
];

/** What Meta sends for one message to the tipline's number */
const webhook = (message: Record<string, unknown>, phoneId = PHONE_ID) => ({
  object: 'whatsapp_business_account',
  entry: [
    {
      changes: [
        {
          value: {
            metadata: { phone_number_id: phoneId },
            messages: [
              {
                from: FROM,
                id: 'wamid.1',
                timestamp: '1760000000',
                ...message,
              },
            ],
          },
        },
      ],
    },
  ],
});
const text = (body: string, extra: Record<string, unknown> = {}) =>
  webhook({ type: 'text', text: { body }, ...extra });

describe('readMessages', () => {
  it('reads texts, captions, files and menu picks, and the time they were sent', () => {
    const [one] = readMessages(text('Is this true?'), PHONE_ID);
    expect(one).toMatchObject({
      id: 'wamid.1',
      from: FROM,
      text: 'Is this true?',
      menuOptionId: null,
      media: null,
    });
    expect(one.receivedAt).toEqual(new Date(1760000000 * 1000));

    const [photo] = readMessages(
      webhook({
        type: 'image',
        image: { id: 'media-1', mime_type: 'image/jpeg', caption: 'Look' },
      }),
      PHONE_ID,
    );
    expect(photo.text).toBe('Look');
    expect(photo.media).toEqual({
      id: 'media-1',
      kind: 'image',
      mimeType: 'image/jpeg',
    });

    const [pick] = readMessages(
      webhook({
        type: 'interactive',
        interactive: {
          type: 'list_reply',
          list_reply: { id: 'm1', title: 'x' },
        },
      }),
      PHONE_ID,
    );
    expect(pick.menuOptionId).toBe('m1');
  });

  it('leaves out other numbers, delivery receipts and messages without a sender', () => {
    expect(readMessages(text('hi'), 'another-number')).toEqual([]);
    expect(
      readMessages(
        {
          entry: [
            {
              changes: [{ value: { statuses: [{ id: 'x', status: 'sent' }] } }],
            },
          ],
        },
        PHONE_ID,
      ),
    ).toEqual([]);
    expect(readMessages(webhook({ from: '' }), PHONE_ID)).toEqual([]);
    expect(readMessages({}, PHONE_ID)).toEqual([]);
    expect(readMessages(null, PHONE_ID)).toEqual([]);
  });
});

describe('TiplineBotService', () => {
  let conversations: { findOne: jest.Mock; save: jest.Mock };
  let state: string | null;
  let tipline: { isPaused: jest.Mock; botTexts: jest.Mock; botMenu: jest.Mock };
  let intakes: { receive: jest.Mock };
  let languages: { findAll: jest.Mock };
  let storage: { isConfigured: jest.Mock; put: jest.Mock };
  let whatsapp: {
    sendText: jest.Mock;
    sendMenu: jest.Mock;
    downloadMedia: jest.Mock;
  };
  let service: TiplineBotService;

  const sent = () => whatsapp.sendText.mock.calls.map((call) => call[1]);
  const run = (payload: unknown) => service.handlePayload(payload);

  beforeEach(() => {
    state = null;
    conversations = {
      findOne: jest.fn(() =>
        Promise.resolve(state ? { userKey, state } : null),
      ),
      save: jest.fn((row: { state: string }) => {
        state = row.state;
        return Promise.resolve(row);
      }),
    };
    tipline = {
      isPaused: jest.fn().mockResolvedValue(false),
      botTexts: jest.fn().mockResolvedValue(TEXTS),
      botMenu: jest.fn().mockResolvedValue(MENU),
    };
    intakes = {
      receive: jest.fn().mockResolvedValue({ intake: {}, created: true }),
    };
    languages = {
      findAll: jest.fn().mockResolvedValue([
        { code: 'en', isDefault: false },
        { code: 'fr', isDefault: true },
      ]),
    };
    storage = {
      isConfigured: jest.fn().mockReturnValue(true),
      put: jest.fn(),
    };
    whatsapp = {
      sendText: jest.fn(),
      sendMenu: jest.fn(),
      downloadMedia: jest.fn().mockResolvedValue({
        data: Buffer.from('jpeg'),
        mimeType: 'image/jpeg',
      }),
    };
    service = new TiplineBotService(
      conversations as never,
      tipline as never,
      intakes as never,
      languages as never,
      storage as never,
      whatsapp as never,
      { get: () => ({ whatsapp: { phoneNumberId: PHONE_ID } }) } as never,
    );
  });

  it('welcomes a person who writes with the menu, in the default language', async () => {
    await run(text('hello'));
    expect(tipline.botTexts).toHaveBeenCalledWith('fr');
    expect(sent()).toEqual(['Welcome']);
    expect(whatsapp.sendMenu).toHaveBeenCalledWith(FROM, 'Choose', 'Options', [
      { id: 'm1', title: 'Submit a claim' },
      { id: 'm2', title: 'About' },
    ]);
    expect(intakes.receive).not.toHaveBeenCalled();
  });

  it('asks for the claim when "Submit a claim" is picked, and takes the next message as it', async () => {
    await run(
      webhook({
        type: 'interactive',
        interactive: {
          type: 'list_reply',
          list_reply: { id: 'm1', title: 'x' },
        },
      }),
    );
    expect(sent()).toEqual(['Send the claim']);
    expect(state).toBe('awaiting_claim');

    await run(text('The bridge fell down', { id: 'wamid.2' }));
    expect(intakes.receive).toHaveBeenCalledWith({
      channel: 'whatsapp',
      externalReference: 'wamid.2',
      content: 'The bridge fell down',
      url: null,
      attachmentUrls: [],
      receivedAt: new Date(1760000000 * 1000),
    });
    expect(sent().at(-1)).toBe('Thank you');
    expect(state).toBe('idle');
  });

  it('answers with the fixed text of a reply option', async () => {
    await run(
      webhook({
        type: 'interactive',
        interactive: {
          type: 'list_reply',
          list_reply: { id: 'm2', title: 'x' },
        },
      }),
    );
    expect(sent()).toEqual(['About this tipline']);
    expect(state).toBe('idle');
  });

  it('shows the menu again for an option that no longer exists', async () => {
    await run(
      webhook({
        type: 'interactive',
        interactive: {
          type: 'list_reply',
          list_reply: { id: 'gone', title: 'x' },
        },
      }),
    );
    expect(whatsapp.sendMenu).toHaveBeenCalled();
  });

  it('takes a message with a link as a claim at once, keeping the link', async () => {
    await run(text('Is https://example.org/post/1 real?'));
    expect(intakes.receive).toHaveBeenCalledWith(
      expect.objectContaining({
        content: 'Is https://example.org/post/1 real?',
        url: 'https://example.org/post/1',
      }),
    );
    expect(sent()).toEqual(['Thank you']);
  });

  it('keeps a photo in storage and refers to it from the intake', async () => {
    await run(
      webhook({
        type: 'image',
        id: 'wamid.photo',
        image: { id: 'media-9', mime_type: 'image/jpeg', caption: 'Flooding?' },
      }),
    );
    expect(whatsapp.downloadMedia).toHaveBeenCalledWith('media-9');
    expect(storage.put).toHaveBeenCalledWith(
      'tipline/wamid.photo',
      Buffer.from('jpeg'),
      'image/jpeg',
    );
    expect(intakes.receive).toHaveBeenCalledWith(
      expect.objectContaining({
        content: 'Flooding?',
        attachmentUrls: ['/tipline/media/wamid.photo'],
      }),
    );
  });

  it('still records the claim when the file cannot be kept, and says so', async () => {
    whatsapp.downloadMedia.mockRejectedValue(new Error('gone'));
    await run(
      webhook({
        type: 'video',
        id: 'wamid.v',
        video: { id: 'media-2', mime_type: 'video/mp4' },
      }),
    );
    expect(intakes.receive).toHaveBeenCalledWith(
      expect.objectContaining({
        content: '[video received, but it could not be saved]',
        attachmentUrls: [],
      }),
    );
    expect(sent()).toEqual(['Thank you']);
  });

  it('does not download anything when there is no storage', async () => {
    storage.isConfigured.mockReturnValue(false);
    await run(
      webhook({
        type: 'image',
        id: 'wamid.p',
        image: { id: 'media-3', mime_type: 'image/png', caption: 'See' },
      }),
    );
    expect(whatsapp.downloadMedia).not.toHaveBeenCalled();
    expect(intakes.receive).toHaveBeenCalledWith(
      expect.objectContaining({ content: 'See', attachmentUrls: [] }),
    );
  });

  it('thanks a person only once when Meta sends the same message again', async () => {
    intakes.receive.mockResolvedValue({ intake: {}, created: false });
    await run(text('https://example.org/a'));
    expect(sent()).toEqual([]);
  });

  it('only says it is not taking claims while paused', async () => {
    tipline.isPaused.mockResolvedValue(true);
    await run(text('https://example.org/a'));
    expect(sent()).toEqual(['Not taking claims']);
    expect(intakes.receive).not.toHaveBeenCalled();
    expect(conversations.save).not.toHaveBeenCalled();
  });

  it('keeps no phone number: a person is known by a hash', async () => {
    await run(text('hello'));
    expect(conversations.save).toHaveBeenCalledWith({
      userKey,
      state: 'idle',
    });
    expect(JSON.stringify(conversations.save.mock.calls)).not.toContain(FROM);
  });

  it('goes straight to asking for a claim when there is no menu', async () => {
    tipline.botMenu.mockResolvedValue([]);
    await run(text('hello'));
    expect(sent()).toEqual(['Welcome', 'Send the claim']);
    expect(state).toBe('awaiting_claim');
    expect(whatsapp.sendMenu).not.toHaveBeenCalled();
  });

  it('carries on with the other messages when one cannot be dealt with', async () => {
    whatsapp.sendText.mockRejectedValueOnce(new Error('WhatsApp is down'));
    const payload = {
      entry: [
        {
          changes: [
            {
              value: {
                metadata: { phone_number_id: PHONE_ID },
                messages: [
                  {
                    from: FROM,
                    id: 'a',
                    timestamp: '1',
                    type: 'text',
                    text: { body: 'hi' },
                  },
                  {
                    from: '999',
                    id: 'b',
                    timestamp: '1',
                    type: 'text',
                    text: { body: 'hi' },
                  },
                ],
              },
            },
          ],
        },
      ],
    };
    await expect(run(payload)).resolves.toBeUndefined();
    expect(whatsapp.sendText).toHaveBeenCalledTimes(2);
  });
});
