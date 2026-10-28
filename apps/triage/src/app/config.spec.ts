import { TriageConfig } from './config';

describe('TriageConfig', () => {
  const saved = { ...process.env };
  afterEach(() => {
    process.env = { ...saved };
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
