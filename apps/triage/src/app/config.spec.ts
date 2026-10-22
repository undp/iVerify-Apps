import { TriageConfig } from './config';

describe('TriageConfig', () => {
  const saved = { ...process.env };
  afterEach(() => {
    process.env = { ...saved };
  });

  describe('intakeTarget', () => {
    const target = () => new TriageConfig().intakeTarget;

    it('is Meedan Check when nothing is set, so countries that have not cut over keep working', () => {
      delete process.env.DATABASE_HOST;
      delete process.env.INTAKE_TARGET;
      expect(target()).toBe('meedan');
    });

    it('is the back office once its database is set', () => {
      delete process.env.INTAKE_TARGET;
      process.env.DATABASE_HOST = 'backoffice-db';
      expect(target()).toBe('backoffice');
    });

    it('follows INTAKE_TARGET over everything else', () => {
      process.env.DATABASE_HOST = 'backoffice-db';
      process.env.INTAKE_TARGET = 'Meedan';
      expect(target()).toBe('meedan');
      process.env.INTAKE_TARGET = 'backoffice';
      expect(target()).toBe('backoffice');
    });
  });

  it('names the database settings that are missing', () => {
    process.env.DATABASE_HOST = 'backoffice-db';
    process.env.DATABASE_USER = 'triage';
    delete process.env.DATABASE_PASSWORD;
    delete process.env.DATABASE_NAME;
    expect(new TriageConfig().missingDatabaseSettings).toEqual([
      'DATABASE_PASSWORD',
      'DATABASE_NAME',
    ]);
  });

  it('reads the WhatsApp settings, with the Graph API and version by default', () => {
    process.env.WHATSAPP_PHONE_NUMBER_ID = '1055';
    delete process.env.WHATSAPP_GRAPH_URL;
    delete process.env.WHATSAPP_API_VERSION;
    expect(new TriageConfig().whatsapp).toMatchObject({
      phoneNumberId: '1055',
      apiVersion: 'v21.0',
      graphUrl: 'https://graph.facebook.com',
    });
    process.env.WHATSAPP_GRAPH_URL = 'http://localhost:4040/';
    expect(new TriageConfig().whatsapp.graphUrl).toBe('http://localhost:4040');
  });
});
