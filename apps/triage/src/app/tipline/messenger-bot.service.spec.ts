import { createHash } from 'node:crypto';
import { fileFingerprint } from '@iverify/backoffice-db';
import {
  MessengerBotService,
  readMessengerMessages,
} from './messenger-bot.service';

const PAGE_ID = '555';
const PSID = '7001';
const userKey = createHash('sha256').update(`messenger:${PSID}`).digest('hex');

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

/** What Meta sends for one event on the Page */
const webhook = (
  event: Record<string, unknown>,
  { recipient = PAGE_ID }: { recipient?: string } = {},
) => ({
  object: 'page',
  entry: [
    {
      id: PAGE_ID,
      time: 1760000000000,
      messaging: [
        {
          sender: { id: PSID },
          recipient: { id: recipient },
          timestamp: 1760000000000,
          ...event,
        },
      ],
    },
  ],
});
const text = (body: string, mid = 'm_1') =>
  webhook({ message: { mid, text: body } });
const tap = (payload: string) =>
  webhook({ message: { mid: 'm_tap', text: 'x', quick_reply: { payload } } });
const files = (...attachments: { type: string; url: string }[]) =>
  webhook({
    message: {
      mid: 'm_files',
      attachments: attachments.map(({ type, url }) => ({
        type,
        payload: { url },
      })),
    },
  });

describe('readMessengerMessages', () => {
  it('reads a text, the time it was sent and who sent it', () => {
    expect(readMessengerMessages(text('Is this true?'), PAGE_ID)).toEqual([
      {
        id: 'm_1',
        from: PSID,
        receivedAt: new Date(1760000000000),
        text: 'Is this true?',
        menuOptionId: null,
        attachments: [],
      },
    ]);
  });

  it('reads a tapped menu option, and the kinds of file Messenger names', () => {
    expect(readMessengerMessages(tap('m1'), PAGE_ID)[0].menuOptionId).toBe(
      'm1',
    );
    const [message] = readMessengerMessages(
      files(
        { type: 'image', url: 'https://cdn/a.jpg' },
        { type: 'file', url: 'https://cdn/b.pdf' },
        { type: 'audio', url: 'https://cdn/c.mp4' },
        { type: 'video', url: 'https://cdn/d.mp4' },
      ),
      PAGE_ID,
    );
    expect(message.attachments.map((a) => a.kind)).toEqual([
      'image',
      'document',
      'audio',
      'video',
    ]);
  });

  it('keeps the address of a link that was shared, as the text', () => {
    const [message] = readMessengerMessages(
      webhook({
        message: {
          mid: 'm_link',
          attachments: [
            { type: 'fallback', payload: { url: 'https://example.org/post' } },
          ],
        },
      }),
      PAGE_ID,
    );
    expect(message.text).toBe('https://example.org/post');
    expect(message.attachments).toEqual([]);
  });

  it('counts tapping Get Started as a message with nothing in it', () => {
    const [message] = readMessengerMessages(
      webhook({ postback: { payload: 'GET_STARTED' } }),
      PAGE_ID,
    );
    expect(message).toMatchObject({ from: PSID, text: '', menuOptionId: null });
    expect(message.id).toBe(`${PSID}.1760000000000`);
  });

  it("leaves out the Page's own answers, receipts, other Pages and calls that are not for a Page", () => {
    expect(
      readMessengerMessages(
        webhook({ message: { mid: 'm_e', text: 'Hi', is_echo: true } }),
        PAGE_ID,
      ),
    ).toEqual([]);
    expect(
      readMessengerMessages(webhook({ delivery: { mids: ['m_1'] } }), PAGE_ID),
    ).toEqual([]);
    expect(readMessengerMessages(text('Hi'), '999')).toEqual([]);
    expect(
      readMessengerMessages(
        { object: 'whatsapp_business_account', entry: [] },
        PAGE_ID,
      ),
    ).toEqual([]);
    expect(readMessengerMessages(null, PAGE_ID)).toEqual([]);
  });
});

describe('MessengerBotService', () => {
  let store: Record<string, jest.Mock>;
  let intakes: { receive: jest.Mock };
  let media: { isConfigured: jest.Mock; put: jest.Mock };
  let messenger: {
    sendText: jest.Mock;
    sendMenu: jest.Mock;
    download: jest.Mock;
  };
  let state: string | null;
  let service: MessengerBotService;
  const sent = () => messenger.sendText.mock.calls.map((call) => call[1]);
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
    media = { isConfigured: jest.fn().mockReturnValue(true), put: jest.fn() };
    messenger = {
      sendText: jest.fn(),
      sendMenu: jest.fn(),
      download: jest.fn().mockResolvedValue({
        data: Buffer.from('jpeg'),
        mimeType: 'image/jpeg',
      }),
    };
    service = new MessengerBotService(
      { tipline: store, intakes } as never,
      media as never,
      messenger as never,
      { messenger: { pageId: PAGE_ID } } as never,
    );
  });

  it('welcomes a person who writes with the menu, as the WhatsApp bot does', async () => {
    await run(text('hello'));
    expect(sent()).toEqual(['Welcome']);
    expect(messenger.sendMenu).toHaveBeenCalledWith(PSID, 'Choose', 'Options', [
      { id: 'm1', title: 'Submit a claim' },
      { id: 'm2', title: 'About' },
    ]);
    expect(intakes.receive).not.toHaveBeenCalled();
  });

  it('keeps each person under a hash of their id for this channel, never the id', async () => {
    await run(text('hello'));
    expect(store.conversationState).toHaveBeenCalledWith(userKey);
    expect(JSON.stringify(store.setConversationState.mock.calls)).not.toContain(
      PSID,
    );
  });

  it('asks for the claim when "Submit a claim" is tapped, and takes the next message as an intake of the messenger channel', async () => {
    await run(tap('m1'));
    expect(sent()).toEqual(['Send the claim']);
    expect(state).toBe('awaiting_claim');

    await run(text('The bridge fell down', 'm_2'));
    expect(intakes.receive).toHaveBeenCalledWith({
      channel: 'messenger',
      externalReference: 'm_2',
      content: 'The bridge fell down',
      url: null,
      attachmentUrls: [],
      attachmentHashes: [],
      receivedAt: new Date(1760000000000),
    });
    expect(sent().at(-1)).toBe('Thank you');
    expect(state).toBe('idle');
  });

  it('answers a tapped option that is only text with that text', async () => {
    await run(tap('m2'));
    expect(sent()).toEqual(['About this tipline']);
  });

  it('takes a link as a claim at once, and its first address is what the intake is about', async () => {
    await run(text('see https://example.org/post and more'));
    expect(intakes.receive).toHaveBeenCalledWith(
      expect.objectContaining({
        channel: 'messenger',
        url: 'https://example.org/post',
      }),
    );
  });

  it('keeps every file of one message with one intake, named from a hash of the message id', async () => {
    messenger.download
      .mockResolvedValueOnce({
        data: Buffer.from('first file'),
        mimeType: 'image/jpeg',
      })
      .mockResolvedValueOnce({
        data: Buffer.from('second file'),
        mimeType: 'video/mp4',
      });
    await run(
      files(
        { type: 'image', url: 'https://cdn/a.jpg' },
        { type: 'video', url: 'https://cdn/b.mp4' },
      ),
    );
    const hash = createHash('sha256')
      .update('m_files')
      .digest('hex')
      .slice(0, 32);
    expect(messenger.download).toHaveBeenCalledWith('https://cdn/a.jpg');
    expect(media.put).toHaveBeenCalledTimes(2);
    expect(media.put.mock.calls[0][0]).toBe(`messenger.${hash}.0`);
    expect(intakes.receive).toHaveBeenCalledTimes(1);
    expect(intakes.receive.mock.calls[0][0].attachmentUrls).toEqual([
      `/tipline/media/messenger.${hash}.0?kind=image`,
      `/tipline/media/messenger.${hash}.1?kind=video`,
    ]);
    // each file's fingerprint, in the same order, so the same file sent again is recognised
    expect(intakes.receive.mock.calls[0][0].attachmentHashes).toEqual([
      fileFingerprint(Buffer.from('first file')),
      fileFingerprint(Buffer.from('second file')),
    ]);
    expect(sent()).toEqual(['Thank you']);
  });

  it('keeps the fingerprints in step with the files when only one of two could be kept', async () => {
    messenger.download
      .mockRejectedValueOnce(new Error('expired'))
      .mockResolvedValueOnce({
        data: Buffer.from('second file'),
        mimeType: 'video/mp4',
      });
    await run(
      files(
        { type: 'image', url: 'https://cdn/a.jpg' },
        { type: 'video', url: 'https://cdn/b.mp4' },
      ),
    );
    const sent = intakes.receive.mock.calls[0][0];
    expect(sent.attachmentUrls).toHaveLength(1);
    expect(sent.attachmentUrls[0]).toMatch(/\.1\?kind=video$/);
    expect(sent.attachmentHashes).toEqual([
      fileFingerprint(Buffer.from('second file')),
    ]);
  });

  it('still records the claim when a file cannot be kept, and says what came', async () => {
    messenger.download.mockRejectedValue(new Error('expired'));
    await run(files({ type: 'audio', url: 'https://cdn/c.mp4' }));
    expect(intakes.receive).toHaveBeenCalledWith(
      expect.objectContaining({
        content: '[audio received, but it could not be saved]',
        attachmentUrls: [],
        attachmentHashes: [],
      }),
    );
  });

  it('thanks the person once when Meta sends the same message again', async () => {
    intakes.receive.mockResolvedValue({ intake: {}, created: false });
    await run(text('see https://example.org/post'));
    expect(sent()).toEqual([]);
  });

  it('only says it is not taking claims while Messenger is switched off', async () => {
    store['channelEnabled'].mockResolvedValue(false);
    await run(text('see https://example.org/post'));
    expect(store['channelEnabled']).toHaveBeenCalledWith('messenger');
    expect(sent()).toEqual(['Not taking claims']);
    expect(intakes.receive).not.toHaveBeenCalled();
  });

  it('goes on with the other messages when one cannot be dealt with', async () => {
    intakes.receive
      .mockRejectedValueOnce(new Error('database down'))
      .mockResolvedValue({ intake: {}, created: true });
    const call = text('one https://example.org/1', 'm_a');
    call.entry[0].messaging.push(
      ...text('two https://example.org/2', 'm_b').entry[0].messaging,
    );
    await run(call);
    expect(intakes.receive).toHaveBeenCalledTimes(2);
  });
});
