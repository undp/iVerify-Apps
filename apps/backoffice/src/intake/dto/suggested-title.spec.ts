import { Intake } from '../../database/entities/intake.entity';
import { suggestedTitle } from './intake.types';

const intake = (overrides: Partial<Intake>): Intake =>
  ({
    intakeId: 'INTAKE-2026-0001',
    title: null,
    description: '',
    url: null,
    ...overrides,
  }) as Intake;

describe('suggestedTitle', () => {
  it('uses the title that came with the intake', () => {
    expect(suggestedTitle(intake({ title: 'Radio 12 Oct' }))).toBe(
      'Radio 12 Oct',
    );
  });

  it('marks a title made from the first non-empty line as [TEMP]', () => {
    expect(
      suggestedTitle(
        intake({ description: '\r\n  \n  Is the water safe?  \nMore' }),
      ),
    ).toBe('[TEMP] Is the water safe?');
  });

  it('shortens a long first line', () => {
    const title = suggestedTitle(intake({ description: 'word '.repeat(40) }));
    expect(title.startsWith('[TEMP] word word')).toBe(true);
    expect(title.endsWith('…')).toBe(true);
    expect(title.length).toBeLessThanOrEqual('[TEMP] '.length + 80);
  });

  it('falls back to the link, then to the Intake ID', () => {
    expect(suggestedTitle(intake({ url: 'https://example.com/a' }))).toBe(
      '[TEMP] https://example.com/a',
    );
    expect(suggestedTitle(intake({}))).toBe('[TEMP] INTAKE-2026-0001');
  });
});
