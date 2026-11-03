import { MessengerError } from './messenger-client';
import { TiplineStatusService } from './tipline-status.service';
import { WhatsAppError } from './whatsapp-client';

describe('TiplineStatusService', () => {
  let whatsapp: { isConfigured: jest.Mock; account: jest.Mock };
  let messenger: {
    isConfigured: jest.Mock;
    page: jest.Mock;
    subscribedFields: jest.Mock;
  };
  let tipline: { recordStatus: jest.Mock };
  let enabled: boolean;
  let service: TiplineStatusService;

  beforeEach(() => {
    enabled = true;
    whatsapp = {
      isConfigured: jest.fn().mockReturnValue(true),
      account: jest.fn().mockResolvedValue({
        displayPhoneNumber: '+232 30 968 702',
        verifiedName: 'iVerify',
      }),
    };
    messenger = {
      isConfigured: jest.fn().mockReturnValue(false),
      page: jest.fn().mockResolvedValue({
        id: '555',
        name: 'iVerify Tipline',
        entryPoint: 'https://m.me/iverify',
      }),
      subscribedFields: jest.fn().mockResolvedValue(['messages']),
    };
    tipline = { recordStatus: jest.fn() };
    service = new TiplineStatusService(
      whatsapp as never,
      messenger as never,
      {
        get enabled() {
          return enabled;
        },
        tipline,
      } as never,
    );
  });

  it('records that the number is online, with the address that opens a conversation', async () => {
    await service.record();
    expect(tipline.recordStatus).toHaveBeenCalledWith('whatsapp', {
      configured: true,
      online: true,
      displayPhoneNumber: '+232 30 968 702',
      verifiedName: 'iVerify',
      entryPoint: 'https://wa.me/23230968702',
      error: null,
    });
  });

  it('records why it is not online when Meta refuses', async () => {
    whatsapp.account.mockRejectedValue(
      new WhatsAppError('Invalid OAuth access token', 401),
    );
    await service.record();
    expect(tipline.recordStatus).toHaveBeenCalledWith(
      'whatsapp',
      expect.objectContaining({
        configured: true,
        online: false,
        error: 'Invalid OAuth access token',
      }),
    );
  });

  it('records that it is not set up, without asking Meta', async () => {
    whatsapp.isConfigured.mockReturnValue(false);
    await service.record();
    expect(whatsapp.account).not.toHaveBeenCalled();
    expect(tipline.recordStatus).toHaveBeenCalledWith(
      'whatsapp',
      expect.objectContaining({ configured: false, online: false }),
    );
  });

  it('does nothing when intakes do not go to the back office, and never throws', async () => {
    enabled = false;
    await service.record();
    expect(tipline.recordStatus).not.toHaveBeenCalled();

    enabled = true;
    tipline.recordStatus.mockRejectedValue(new Error('database down'));
    await expect(service.record()).resolves.toBeUndefined();
  });

  describe('the Messenger Page', () => {
    beforeEach(() => messenger.isConfigured.mockReturnValue(true));

    it('records that the Page is online, with the address that opens a conversation', async () => {
      await service.record();
      expect(tipline.recordStatus).toHaveBeenCalledWith('messenger', {
        configured: true,
        online: true,
        displayPhoneNumber: null,
        verifiedName: 'iVerify Tipline',
        entryPoint: 'https://m.me/iverify',
        error: null,
      });
    });

    it('says so when Meta does not send the messages of the Page to the app', async () => {
      messenger.subscribedFields.mockResolvedValue([]);
      await service.record();
      expect(tipline.recordStatus).toHaveBeenCalledWith(
        'messenger',
        expect.objectContaining({
          configured: true,
          online: false,
          error: expect.stringContaining('subscribe the app to the Page'),
        }),
      );
    });

    it('does not call it offline when Meta would not say what the Page is subscribed to', async () => {
      messenger.subscribedFields.mockResolvedValue(null);
      await service.record();
      expect(tipline.recordStatus).toHaveBeenCalledWith(
        'messenger',
        expect.objectContaining({ online: true }),
      );
    });

    it('records why it is not online when Meta refuses the token', async () => {
      messenger.page.mockRejectedValue(
        new MessengerError('Error validating access token', 400),
      );
      await service.record();
      expect(tipline.recordStatus).toHaveBeenCalledWith(
        'messenger',
        expect.objectContaining({
          configured: true,
          online: false,
          error: 'Error validating access token',
        }),
      );
    });

    it('is recorded as not set up, without asking Meta, when it has no settings', async () => {
      messenger.isConfigured.mockReturnValue(false);
      await service.record();
      expect(messenger.page).not.toHaveBeenCalled();
      expect(tipline.recordStatus).toHaveBeenCalledWith(
        'messenger',
        expect.objectContaining({ configured: false, online: false }),
      );
    });
  });
});
