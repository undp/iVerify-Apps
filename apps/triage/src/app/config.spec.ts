import { TriageConfig } from './config';

describe('TriageConfig.intakeTarget', () => {
  const saved = { ...process.env };
  afterEach(() => {
    process.env = { ...saved };
  });
  const target = () => new TriageConfig().intakeTarget;

  it('is Meedan Check when nothing is set, so countries that have not cut over keep working', () => {
    delete process.env.BACKOFFICE_URL;
    delete process.env.INTAKE_TARGET;
    expect(target()).toBe('meedan');
  });

  it('is the back office once its address is set', () => {
    delete process.env.INTAKE_TARGET;
    process.env.BACKOFFICE_URL = 'http://backoffice:3336';
    expect(target()).toBe('backoffice');
  });

  it('follows INTAKE_TARGET over everything else', () => {
    process.env.BACKOFFICE_URL = 'http://backoffice:3336';
    process.env.INTAKE_TARGET = 'Meedan';
    expect(target()).toBe('meedan');
    process.env.INTAKE_TARGET = 'backoffice';
    expect(target()).toBe('backoffice');
  });
});
