import { TiplineStatusService } from './tipline-status.service';
import { WhatsAppError } from './whatsapp-client';

describe('TiplineStatusService', () => {
  let whatsapp: { isConfigured: jest.Mock; account: jest.Mock };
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
    tipline = { recordStatus: jest.fn() };
    service = new TiplineStatusService(
      whatsapp as never,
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
});
