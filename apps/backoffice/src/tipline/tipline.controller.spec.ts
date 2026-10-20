import { createHmac } from 'node:crypto';
import {
  ForbiddenException,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { signatureMatches, TiplineController } from './tipline.controller';

const SECRET = 'app-secret';
const sign = (body: Buffer, secret = SECRET) =>
  `sha256=${createHmac('sha256', secret).update(body).digest('hex')}`;

describe('signatureMatches', () => {
  const body = Buffer.from('{"entry":[]}');

  it('accepts the signature made with the secret', () => {
    expect(signatureMatches(body, sign(body), SECRET)).toBe(true);
  });

  it('refuses another secret, a changed body, a missing or malformed header', () => {
    expect(signatureMatches(body, sign(body, 'other'), SECRET)).toBe(false);
    expect(
      signatureMatches(Buffer.from('{"entry":[1]}'), sign(body), SECRET),
    ).toBe(false);
    expect(signatureMatches(body, undefined, SECRET)).toBe(false);
    expect(signatureMatches(body, 'sha1=abc', SECRET)).toBe(false);
    expect(signatureMatches(body, 'sha256=zz', SECRET)).toBe(false);
    expect(signatureMatches(undefined, sign(body), SECRET)).toBe(false);
  });
});

describe('TiplineController', () => {
  let configured: boolean;
  let bot: { handlePayload: jest.Mock };
  let storage: { get: jest.Mock };
  let controller: TiplineController;
  const response = () => {
    const sent: { code?: number; type?: string; body?: string } = {};
    const r = {
      status: (code: number) => {
        sent.code = code;
        return r;
      },
      type: (type: string) => {
        sent.type = type;
        return r;
      },
      send: (body: string) => {
        sent.body = body;
      },
    };
    return { r, sent };
  };

  beforeEach(() => {
    configured = true;
    bot = { handlePayload: jest.fn() };
    storage = { get: jest.fn() };
    controller = new TiplineController(
      bot as never,
      { isConfigured: () => configured } as never,
      storage as never,
      {
        get: () => ({
          whatsapp: { verifyToken: 'verify-me', appSecret: SECRET },
        }),
      } as never,
    );
  });

  describe('verifying the address', () => {
    it('answers Meta with its challenge when the token is right', () => {
      const { r, sent } = response();
      controller.verify('subscribe', 'verify-me', '12345', r);
      expect(sent).toEqual({ code: 200, type: 'text/plain', body: '12345' });
    });

    it('refuses a wrong token or mode', () => {
      expect(() =>
        controller.verify('subscribe', 'nope', '1', response().r),
      ).toThrow(ForbiddenException);
      expect(() =>
        controller.verify('unsubscribe', 'verify-me', '1', response().r),
      ).toThrow(ForbiddenException);
      expect(() =>
        controller.verify('subscribe', undefined, '1', response().r),
      ).toThrow(ForbiddenException);
    });

    it('is not there when WhatsApp is not set up', () => {
      configured = false;
      expect(() =>
        controller.verify('subscribe', 'verify-me', '1', response().r),
      ).toThrow(NotFoundException);
    });
  });

  describe('receiving messages', () => {
    const body = { entry: [] };
    const raw = Buffer.from(JSON.stringify(body));

    it('hands a signed call to the bot and answers 200', async () => {
      await expect(
        controller.receive({ rawBody: raw }, sign(raw), body),
      ).resolves.toEqual({ received: true });
      expect(bot.handlePayload).toHaveBeenCalledWith(body);
    });

    it('refuses an unsigned or wrongly signed call and tells the bot nothing', async () => {
      await expect(
        controller.receive({ rawBody: raw }, undefined, body),
      ).rejects.toBeInstanceOf(UnauthorizedException);
      await expect(
        controller.receive({ rawBody: raw }, sign(raw, 'other'), body),
      ).rejects.toBeInstanceOf(UnauthorizedException);
      await expect(
        controller.receive({}, sign(raw), body),
      ).rejects.toBeInstanceOf(UnauthorizedException);
      expect(bot.handlePayload).not.toHaveBeenCalled();
    });

    it('is not there when WhatsApp is not set up', async () => {
      configured = false;
      await expect(
        controller.receive({ rawBody: raw }, sign(raw), body),
      ).rejects.toBeInstanceOf(NotFoundException);
    });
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
