import { TiplineMedia } from './tipline-media';

describe('TiplineMedia', () => {
  it('keeps a file privately in the bucket, under the name the back office looks it up by', async () => {
    const s3 = { uploadFile: jest.fn() };
    const media = new TiplineMedia(
      s3 as never,
      { submissionsBucket: 'media', submissionsKeyPrefix: 'cv/' } as never,
    );
    await media.put('wamid.HBg=/x', Buffer.from('x'), 'image/jpeg');
    expect(s3.uploadFile).toHaveBeenCalledWith(
      'media',
      Buffer.from('x'),
      'image/jpeg',
      'cv/tipline/wamid.HBg=_x',
      { acl: null },
    );
  });
});
