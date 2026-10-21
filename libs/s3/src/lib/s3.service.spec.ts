import { S3Service } from './s3.service';

describe('S3Service.addressOf', () => {
  const saved = { ...process.env };
  afterEach(() => {
    process.env = { ...saved };
  });
  const address = () => new S3Service().addressOf('media', 'triage/a.jpg');

  it('is the bucket address when nothing is set, as before', () => {
    delete process.env.S3_PUBLIC_BASE_URL;
    delete process.env.S3_ENDPOINT;
    expect(address()).toBe('https://media.s3.amazonaws.com/triage/a.jpg');
  });

  it('follows a compatible server, with the bucket in the path', () => {
    delete process.env.S3_PUBLIC_BASE_URL;
    process.env.S3_ENDPOINT = 'http://localhost:9090/';
    expect(address()).toBe('http://localhost:9090/media/triage/a.jpg');
  });

  it('prefers the public address when one is set', () => {
    process.env.S3_ENDPOINT = 'http://localhost:9090';
    process.env.S3_PUBLIC_BASE_URL = 'https://cdn.example.org/';
    expect(address()).toBe('https://cdn.example.org/triage/a.jpg');
  });
});
