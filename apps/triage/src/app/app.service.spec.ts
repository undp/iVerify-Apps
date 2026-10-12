import { AppService } from './app.service';

describe('Triage AppService', () => {
  const unitedwaveClient = { getPostsCount: jest.fn(), getPosts: jest.fn() };
  const checkClient = { getLatestMeedanReport: jest.fn() };
  const translate = { get: jest.fn() };

  const buildService = (enableRadioMessages: string) =>
    new AppService(
      unitedwaveClient as any,
      checkClient as any,
      { enableRadioMessages } as any,
      translate as any
    );

  it('skips the radio import when the feature is switched off', async () => {
    const result = await buildService('false').pullRadioMessages();

    expect(result).toBeUndefined();
    expect(checkClient.getLatestMeedanReport).not.toHaveBeenCalled();
    expect(unitedwaveClient.getPostsCount).not.toHaveBeenCalled();
  });
});
