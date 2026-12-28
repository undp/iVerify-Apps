import { Transporter } from 'nodemailer';
import { MailService } from './mail.service';

const settings = {
  host: 'smtp.example.org',
  port: 587,
  secure: false,
  user: 'user',
  password: 'secret',
  from: 'iVerify <no-reply@example.org>',
};

class TestMailService extends MailService {
  readonly sendMail = jest.fn().mockResolvedValue({});
  opened = 0;

  protected override open(): Transporter {
    this.opened += 1;
    return { sendMail: this.sendMail } as unknown as Transporter;
  }
}

const service = (mail: object = settings) =>
  new TestMailService({ get: () => mail } as never);

describe('MailService', () => {
  it.each([
    ['a host and a sender', settings, true],
    ['no host', { ...settings, host: undefined }, false],
    ['no sender', { ...settings, from: undefined }, false],
  ])('is set up with %s: %p', (_name, mail, expected) => {
    expect(service(mail).isConfigured()).toBe(expected);
  });

  it('sends from the configured address', async () => {
    const mail = service();
    await mail.send({
      to: 'a@example.org',
      subject: 'Hello',
      html: '<p>Hi</p>',
      text: 'Hi',
    });
    expect(mail.sendMail).toHaveBeenCalledWith({
      from: 'iVerify <no-reply@example.org>',
      to: 'a@example.org',
      bcc: undefined,
      subject: 'Hello',
      html: '<p>Hi</p>',
      text: 'Hi',
    });
  });

  it('can send to people who must not see each other', async () => {
    const mail = service();
    await mail.send({
      bcc: ['a@example.org', 'b@example.org'],
      subject: 'S',
      html: 'h',
      text: 't',
    });
    expect(mail.sendMail.mock.calls[0][0]).toMatchObject({
      to: undefined,
      bcc: ['a@example.org', 'b@example.org'],
    });
  });

  it('refuses to send when it is not set up, without opening a connection', async () => {
    const mail = service({ ...settings, host: undefined });
    await expect(
      mail.send({ to: 'a@example.org', subject: 'S', html: 'h', text: 't' }),
    ).rejects.toThrow('Email is not set up');
    expect(mail.opened).toBe(0);
  });

  it('passes on a failure of the server', async () => {
    const mail = service();
    mail.sendMail.mockRejectedValue(new Error('550 mailbox unavailable'));
    await expect(
      mail.send({ to: 'a@example.org', subject: 'S', html: 'h', text: 't' }),
    ).rejects.toThrow('550 mailbox unavailable');
  });
});
