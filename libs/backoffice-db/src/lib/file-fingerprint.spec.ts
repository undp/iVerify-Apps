import { Readable } from 'node:stream';
import {
  FILE_FINGERPRINT,
  fileFingerprint,
  fileFingerprintOfStream,
} from './file-fingerprint';

describe('fileFingerprint', () => {
  it('is the same for the same content and different for any change', () => {
    const photo = Buffer.from('a photo');
    expect(fileFingerprint(photo)).toBe(fileFingerprint(Buffer.from(photo)));
    expect(fileFingerprint(photo)).not.toBe(
      fileFingerprint(Buffer.from('a photo.')),
    );
  });

  it('is the SHA-256 of the content, as 64 lower case hexadecimal digits', () => {
    expect(fileFingerprint(Buffer.from('abc'))).toBe(
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
    );
    expect(FILE_FINGERPRINT.test(fileFingerprint(Buffer.from('')))).toBe(true);
    expect(FILE_FINGERPRINT.test('')).toBe(false);
  });

  it('is the same when the file is read as a stream, in pieces', async () => {
    const pieces = [Buffer.from('a ph'), Buffer.from('oto')];
    await expect(fileFingerprintOfStream(Readable.from(pieces))).resolves.toBe(
      fileFingerprint(Buffer.concat(pieces)),
    );
  });
});
