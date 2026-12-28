import { IntakeValidationError } from './intake-rules';
import { IntakeRecorder } from './intake-recorder';

const NOW = new Date('2026-10-22T12:00:00Z');
const now = () => NOW;

/** An entity manager that answers like TypeORM: the counter from `query`, the saved row from `save`. */
function fakeManager() {
  const repository = { findOne: jest.fn().mockResolvedValue(null) };
  const inner = {
    query: jest.fn().mockResolvedValue([{ value: 412 }]),
    create: jest.fn((_entity: unknown, data: object) => data),
    save: jest.fn((data: object) => Promise.resolve({ id: 'new-id', ...data })),
  };
  const manager = {
    getRepository: jest.fn(() => repository),
    transaction: jest.fn((work: (m: typeof inner) => unknown) => work(inner)),
  };
  return { manager, inner, repository };
}

describe('IntakeRecorder', () => {
  it('reserves the next number of the year and saves the intake in one transaction', async () => {
    const { manager, inner } = fakeManager();

    const result = await new IntakeRecorder(manager as never).receive(
      { channel: 'Website', url: 'https://example.com/p', email: 'A@B.org' },
      now,
    );

    expect(result).toEqual({
      intake: { id: 'new-id', intakeId: 'INTAKE-2026-0412', state: 'new' },
      created: true,
    });
    expect(manager.transaction).toHaveBeenCalledTimes(1);
    expect(inner.query.mock.calls[0][1]).toEqual(['intake-2026']);
    expect(inner.save.mock.calls[0][0]).toMatchObject({
      channel: 'website',
      url: 'https://example.com/p',
      normalisedUrl: 'example.com/p',
      senderEmail: 'a@b.org',
      intakeId: 'INTAKE-2026-0412',
      state: 'new',
    });
  });

  it('connects only when first asked, through the function it was given', async () => {
    const { manager } = fakeManager();
    const connect = jest.fn().mockResolvedValue(manager);
    const recorder = new IntakeRecorder(connect);
    expect(connect).not.toHaveBeenCalled();
    await recorder.receive({ channel: 'radio', content: 'x' }, now);
    expect(connect).toHaveBeenCalledTimes(1);
  });

  it('answers a retry with the intake it already created, without a new number', async () => {
    const { manager, repository } = fakeManager();
    const first = { id: 'first', intakeId: 'INTAKE-2026-0001', state: 'new' };
    repository.findOne.mockResolvedValue(first);

    const result = await new IntakeRecorder(manager as never).receive(
      { channel: 'whatsapp', content: 'x', externalReference: 'wamid.123' },
      now,
    );

    expect(result).toEqual({ intake: first, created: false });
    expect(repository.findOne.mock.calls[0][0]).toMatchObject({
      where: { channel: 'whatsapp', externalReference: 'wamid.123' },
    });
    expect(manager.transaction).not.toHaveBeenCalled();
  });

  it('recognises a copy that arrived at the same moment through the unique key', async () => {
    const { manager, inner, repository } = fakeManager();
    const winner = { id: 'winner', intakeId: 'INTAKE-2026-0002', state: 'new' };
    repository.findOne
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(winner);
    inner.save.mockRejectedValue({ driverError: { code: '23505' } });

    const result = await new IntakeRecorder(manager as never).receive(
      { channel: 'whatsapp', content: 'x', externalReference: 'wamid.123' },
      now,
    );
    expect(result).toEqual({ intake: winner, created: false });
  });

  it('passes on other database errors, and refuses an invalid submission before connecting', async () => {
    const { manager, inner } = fakeManager();
    inner.save.mockRejectedValue(new Error('disk full'));
    await expect(
      new IntakeRecorder(manager as never).receive(
        { channel: 'website', content: 'x' },
        now,
      ),
    ).rejects.toThrow('disk full');

    const connect = jest.fn();
    await expect(
      new IntakeRecorder(connect).receive({ channel: 'website' }, now),
    ).rejects.toThrow(IntakeValidationError);
    expect(connect).not.toHaveBeenCalled();
  });

  it('says when the newest intake of a channel was received, or null', async () => {
    const { manager, repository } = fakeManager();
    const when = new Date('2026-10-01T08:00:00Z');
    repository.findOne.mockResolvedValueOnce({ id: 'i1', receivedAt: when });
    const recorder = new IntakeRecorder(manager as never);
    await expect(recorder.latestReceivedAt(' Radio ')).resolves.toBe(when);
    expect(repository.findOne.mock.calls[0][0]).toMatchObject({
      where: { channel: 'radio' },
      order: { receivedAt: 'DESC' },
    });
    await expect(recorder.latestReceivedAt('radio')).resolves.toBeNull();
  });
});
