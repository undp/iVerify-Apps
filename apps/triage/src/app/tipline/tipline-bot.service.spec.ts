import { createHash } from 'node:crypto';
import { fileFingerprint } from '@iverify/backoffice-db';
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
const pick = (id: string) =>
  webhook({
    type: 'interactive',
    interactive: { type: 'list_reply', list_reply: { id, title: 'x' } },
  });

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

    const [picked] = readMessages(pick('m1'), PHONE_ID);
    expect(picked.menuOptionId).toBe('m1');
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
  let state: string | null;
  let store: {
    defaultLanguage: jest.Mock;
    channelEnabled: jest.Mock;
    botTexts: jest.Mock;
    botMenu: jest.Mock;
    conversationState: jest.Mock;
    setConversationState: jest.Mock;
  };
  let intakes: { receive: jest.Mock };
  let media: { isConfigured: jest.Mock; put: jest.Mock };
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
    store = {
      defaultLanguage: jest.fn().mockResolvedValue('fr'),
      channelEnabled: jest.fn().mockResolvedValue(true),
      botTexts: jest.fn().mockResolvedValue(TEXTS),
      botMenu: jest.fn().mockResolvedValue(MENU),
      conversationState: jest.fn(() => Promise.resolve(state ?? 'idle')),
      setConversationState: jest.fn((_key: string, next: string) => {
        state = next;
        return Promise.resolve();
      }),
    };
    intakes = {
      receive: jest.fn().mockResolvedValue({ intake: {}, created: true }),
    };
    media = {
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
      { tipline: store, intakes } as never,
      media as never,
      whatsapp as never,
      { whatsapp: { phoneNumberId: PHONE_ID } } as never,
    );
  });

  it('makes one intake of each message when someone sends a text with links and then several photos and a video', async () => {
    // WhatsApp delivers every text and every file as a message of its own, here all in one call from Meta
    const message = (id: string, extra: Record<string, unknown>) => ({
      from: FROM,
      id,
      timestamp: '1760000000',
      ...extra,
    });
    const call = {
      entry: [
        {
          changes: [
            {
              value: {
                metadata: { phone_number_id: PHONE_ID },
                messages: [
                  message('wamid.t', {
                    type: 'text',
                    text: {
                      body: 'Is this true? https://example.org/a and also https://example.org/b',
                    },
                  }),
                  ...[1, 2, 3].map((n) =>
                    message(`wamid.p${n}`, {
                      type: 'image',
                      image: {
                        id: `media-p${n}`,
                        mime_type: 'image/jpeg',
                        caption: n === 1 ? 'Photo of the sign' : undefined,
                      },
                    }),
                  ),
                  message('wamid.v', {
                    type: 'video',
                    video: { id: 'media-v', mime_type: 'video/mp4' },
                  }),
                ],
              },
            },
          ],
        },
      ],
    };
    await run(call);

    expect(intakes.receive).toHaveBeenCalledTimes(5);
    const made = intakes.receive.mock.calls.map(([request]) => request);
    // the text: all of it is kept, and the first link is the one the intake is about
    expect(made[0]).toMatchObject({
      channel: 'whatsapp',
      externalReference: 'wamid.t',
      url: 'https://example.org/a',
      attachmentUrls: [],
    });
    expect(made[0].content).toContain('https://example.org/b');
    // each file is an intake of its own, with the caption as its text and its kind on its address
    expect(made.slice(1).map((r) => r.externalReference)).toEqual([
      'wamid.p1',
      'wamid.p2',
      'wamid.p3',
      'wamid.v',
    ]);
    expect(made[1]).toMatchObject({
      content: 'Photo of the sign',
      attachmentUrls: ['/tipline/media/wamid.p1?kind=image'],
      // the fingerprint of what was downloaded, so the same photo sent again is recognised
      attachmentHashes: [fileFingerprint(Buffer.from('jpeg'))],
    });
    expect(made[0].attachmentHashes).toEqual([]);
    expect(made[4].attachmentUrls).toEqual([
      '/tipline/media/wamid.v?kind=video',
    ]);
    expect(media.put).toHaveBeenCalledTimes(4);
    // and the person is thanked for each
    expect(sent().filter((text) => text === 'Thank you')).toHaveLength(5);
  });

  it('welcomes a person who writes with the menu, in the default language', async () => {
    await run(text('hello'));
    expect(store.botTexts).toHaveBeenCalledWith('fr');
    expect(store.botMenu).toHaveBeenCalledWith('fr');
    expect(sent()).toEqual(['Welcome']);
    expect(whatsapp.sendMenu).toHaveBeenCalledWith(FROM, 'Choose', 'Options', [
      { id: 'm1', title: 'Submit a claim' },
      { id: 'm2', title: 'About' },
    ]);
    expect(intakes.receive).not.toHaveBeenCalled();
  });

  it('asks for the claim when "Submit a claim" is picked, and takes the next message as it', async () => {
    await run(pick('m1'));
    expect(sent()).toEqual(['Send the claim']);
    expect(state).toBe('awaiting_claim');

    await run(text('The bridge fell down', { id: 'wamid.2' }));
    expect(intakes.receive).toHaveBeenCalledWith({
      channel: 'whatsapp',
      externalReference: 'wamid.2',
      content: 'The bridge fell down',
      url: null,
      attachmentUrls: [],
      attachmentHashes: [],
      receivedAt: new Date(1760000000 * 1000),
    });
    expect(sent().at(-1)).toBe('Thank you');
    expect(state).toBe('idle');
  });

  it('answers with the fixed text of a reply option', async () => {
    await run(pick('m2'));
    expect(sent()).toEqual(['About this tipline']);
    expect(state).toBe('idle');
  });

  it('shows the menu again for an option that no longer exists', async () => {
    await run(pick('gone'));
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

  it('keeps a photo in the bucket and refers to it from the intake', async () => {
    await run(
      webhook({
        type: 'image',
        id: 'wamid.photo',
        image: { id: 'media-9', mime_type: 'image/jpeg', caption: 'Flooding?' },
      }),
    );
    expect(whatsapp.downloadMedia).toHaveBeenCalledWith('media-9');
    expect(media.put).toHaveBeenCalledWith(
      'wamid.photo',
      Buffer.from('jpeg'),
      'image/jpeg',
    );
    expect(intakes.receive).toHaveBeenCalledWith(
      expect.objectContaining({
        content: 'Flooding?',
        attachmentUrls: ['/tipline/media/wamid.photo?kind=image'],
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

  it('does not download anything when there is no bucket', async () => {
    media.isConfigured.mockReturnValue(false);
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

  it('only says it is not taking claims while WhatsApp is switched off in the back office', async () => {
    store.channelEnabled.mockResolvedValue(false);
    await run(text('https://example.org/a'));
    expect(store.channelEnabled).toHaveBeenCalledWith('whatsapp');
    expect(sent()).toEqual(['Not taking claims']);
    expect(intakes.receive).not.toHaveBeenCalled();
    expect(store.setConversationState).not.toHaveBeenCalled();
  });

  it('keeps no phone number: a person is known by a hash', async () => {
    await run(text('hello'));
    expect(store.setConversationState).toHaveBeenCalledWith(userKey, 'idle');
    expect(JSON.stringify(store.setConversationState.mock.calls)).not.toContain(
      FROM,
    );
  });

  it('goes straight to asking for a claim when there is no menu', async () => {
    store.botMenu.mockResolvedValue([]);
    await run(text('hello'));
    expect(sent()).toEqual(['Welcome', 'Send the claim']);
    expect(state).toBe('awaiting_claim');
    expect(whatsapp.sendMenu).not.toHaveBeenCalled();
  });

  it('carries on with the other messages when one cannot be dealt with', async () => {
    whatsapp.sendText.mockRejectedValueOnce(new Error('WhatsApp is down'));
    const message = (from: string, id: string) => ({
      from,
      id,
      timestamp: '1',
      type: 'text',
      text: { body: 'hi' },
    });
    const payload = {
      entry: [
        {
          changes: [
            {
              value: {
                metadata: { phone_number_id: PHONE_ID },
                messages: [message(FROM, 'a'), message('999', 'b')],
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
