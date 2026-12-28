import { MigrationInterface, QueryRunner } from 'typeorm';

type Texts = { en: string; fr: string; es: string };

/**
 * A few saved filters to start with, as examples of what the folders under Intake and Stories are for. They are ordinary
 * saved filters: an admin can rename, recolour or remove them under Configurations.
 */
const EXAMPLES: {
  scope: 'intake' | 'story';
  colour: string;
  filters: Record<string, string>;
  name: Texts;
}[] = [
  {
    scope: 'story',
    colour: '#0385ca',
    filters: { status: 'in_progress' },
    name: { en: 'In progress', fr: 'En cours', es: 'En curso' },
  },
  {
    scope: 'story',
    colour: '#d97706',
    filters: { status: 'ready_for_review' },
    name: {
      en: 'Ready for review',
      fr: 'Prêt pour relecture',
      es: 'Lista para revisión',
    },
  },
  {
    scope: 'story',
    colour: '#059669',
    filters: { status: 'published', period: 'week' },
    name: {
      en: 'Published this week',
      fr: 'Publié cette semaine',
      es: 'Publicada esta semana',
    },
  },
  {
    scope: 'intake',
    colour: '#25d366',
    filters: { channel: 'whatsapp' },
    name: {
      en: 'WhatsApp tips',
      fr: 'Signalements WhatsApp',
      es: 'Avisos de WhatsApp',
    },
  },
  {
    scope: 'intake',
    colour: '#0385ca',
    filters: { channel: 'website' },
    name: {
      en: 'Website form',
      fr: 'Formulaire du site',
      es: 'Formulario del sitio',
    },
  },
  {
    scope: 'intake',
    colour: '#8b5cf6',
    filters: { period: 'week' },
    name: {
      en: 'Received this week',
      fr: 'Reçus cette semaine',
      es: 'Recibidos esta semana',
    },
  },
];

export class SeedExampleSavedFilters1792151000000 implements MigrationInterface {
  name = 'SeedExampleSavedFilters1792151000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // The built-in languages; one a database does not have is skipped (a text then falls back to English)
    const rows: { id: string; code: string }[] = await queryRunner.query(
      `SELECT "id", "code" FROM "languages" WHERE "code" IN ('en', 'fr', 'es')`,
    );
    const languages = new Map(rows.map((row) => [row.code, row.id]));
    const position = { intake: 0, story: 0 };

    for (const example of EXAMPLES) {
      position[example.scope] += 1;
      const [{ id }] = await queryRunner.query(
        `INSERT INTO "saved_filters" ("scope", "colour", "filters", "position") VALUES ($1, $2, $3::jsonb, $4) RETURNING "id"`,
        [
          example.scope,
          example.colour,
          JSON.stringify(example.filters),
          position[example.scope],
        ],
      );
      for (const code of ['en', 'fr', 'es'] as const) {
        const languageId = languages.get(code);
        if (!languageId) continue;
        await queryRunner.query(
          `INSERT INTO "translations" ("languageId", "entityType", "entityId", "field", "value") VALUES ($1, 'saved_filter', $2, 'name', $3)`,
          [languageId, id, example.name[code]],
        );
      }
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DELETE FROM "translations" WHERE "entityType" = 'saved_filter'`,
    );
    await queryRunner.query(`DELETE FROM "saved_filters"`);
  }
}
