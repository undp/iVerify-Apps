import { MigrationInterface, QueryRunner } from 'typeorm';

type Texts = { en: string; fr: string; es: string };

// The last quality check before publishing; a starting point that admins change in the settings
const FINAL_CRITERIA: Texts[] = [
  {
    en: 'The verdict is supported by the evidence',
    fr: 'Le verdict est étayé par les preuves',
    es: 'El veredicto está respaldado por las pruebas',
  },
  {
    en: 'The headline, summary and verdict say the same thing',
    fr: 'Le titre, le résumé et le verdict disent la même chose',
    es: 'El titular, el resumen y el veredicto dicen lo mismo',
  },
  {
    en: 'Images are cleared for use and have alt text',
    fr: 'Les images sont libres de droits et ont un texte alternatif',
    es: 'Las imágenes tienen autorización de uso y texto alternativo',
  },
  {
    en: 'No spelling errors or broken links',
    fr: 'Aucune faute d’orthographe ni lien cassé',
    es: 'Sin errores ortográficos ni enlaces rotos',
  },
  {
    en: 'Meta cards and share text look right',
    fr: 'Les cartes de partage et le texte de partage sont corrects',
    es: 'Las tarjetas y el texto para compartir se ven bien',
  },
];

export class AddFinalCheck1792140000000 implements MigrationInterface {
  name = 'AddFinalCheck1792140000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "story_review_checks" ADD "kind" character varying(20) NOT NULL DEFAULT 'review'`,
    );
    const languages: { id: string; code: string }[] = await queryRunner.query(
      `SELECT "id", "code" FROM "languages" WHERE "code" IN ('en', 'fr', 'es')`,
    );
    if (!languages.some((language) => language.code === 'en')) return;
    for (const [index, texts] of FINAL_CRITERIA.entries()) {
      const created: { id: string }[] = await queryRunner.query(
        `INSERT INTO "criteria" ("kind", "position") VALUES ('final', $1) RETURNING "id"`,
        [index + 1],
      );
      for (const language of languages) {
        await queryRunner.query(
          `INSERT INTO "translations" ("languageId", "entityType", "entityId", "field", "value") VALUES ($1, 'criterion', $2, 'text', $3)`,
          [language.id, created[0].id, texts[language.code as keyof Texts]],
        );
      }
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DELETE FROM "translations" WHERE "entityType" = 'criterion' AND "entityId" IN (SELECT "id"::text FROM "criteria" WHERE "kind" = 'final')`,
    );
    await queryRunner.query(`DELETE FROM "criteria" WHERE "kind" = 'final'`);
    await queryRunner.query(
      `ALTER TABLE "story_review_checks" DROP COLUMN "kind"`,
    );
  }
}
