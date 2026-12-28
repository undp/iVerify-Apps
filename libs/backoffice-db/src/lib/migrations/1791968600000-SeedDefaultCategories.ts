import { MigrationInterface, QueryRunner } from 'typeorm';

type Texts = { en: string; fr: string; es: string };

// The starting list of story categories. A country can rename, reorder, remove or add to it; some
// countries use no categories at all, so a story never needs one.
const CATEGORIES: Texts[] = [
  { en: 'Politics', fr: 'Politique', es: 'Política' },
  { en: 'Economy', fr: 'Économie', es: 'Economía' },
  { en: 'Security', fr: 'Sécurité', es: 'Seguridad' },
  {
    en: 'Gender and Society',
    fr: 'Genre et société',
    es: 'Género y sociedad',
  },
  {
    en: 'Environment and Health',
    fr: 'Environnement et santé',
    es: 'Medio ambiente y salud',
  },
];

/**
 * Starting content for a new installation: the five delivered story categories, named in English,
 * French and Spanish. It runs once per database; after that the list belongs to the admins and is
 * never put back.
 */
export class SeedDefaultCategories1791968600000 implements MigrationInterface {
  name = 'SeedDefaultCategories1791968600000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    const languages: Record<string, string> = Object.fromEntries(
      (
        await queryRunner.query(
          `SELECT "id", "code" FROM "languages" WHERE "code" IN ('en', 'fr', 'es')`,
        )
      ).map((row: { id: string; code: string }) => [row.code, row.id]),
    );

    for (const [index, texts] of CATEGORIES.entries()) {
      const [{ id }] = await queryRunner.query(
        `INSERT INTO "categories" ("position") VALUES ($1) RETURNING "id"`,
        [index + 1],
      );
      for (const code of ['en', 'fr', 'es'] as const) {
        await queryRunner.query(
          `INSERT INTO "translations" ("languageId", "entityType", "entityId", "field", "value") VALUES ($1, 'category', $2, 'name', $3)`,
          [languages[code], id, texts[code]],
        );
      }
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DELETE FROM "translations" WHERE "entityType" = 'category'`,
    );
    await queryRunner.query(`DELETE FROM "categories"`);
  }
}
