import { MigrationInterface, QueryRunner } from 'typeorm';

type Texts = { en: string; fr: string; es: string };

// The delivered roles, in the three delivered languages. Admins change them, and add other languages, in User roles.
const ROLES: Record<string, { name: Texts; description: Texts }> = {
  ADMIN: {
    name: { en: 'Admin', fr: 'Administrateur', es: 'Administrador' },
    description: {
      en: 'Full control, including users, roles, configuration and unpublishing',
      fr: 'Contrôle total, y compris les utilisateurs, les rôles, la configuration et le retrait de publication',
      es: 'Control total, incluidos usuarios, roles, configuración y retirada de publicaciones',
    },
  },
  SUPERVISOR: {
    name: { en: 'Supervisor', fr: 'Superviseur', es: 'Supervisor' },
    description: {
      en: 'Admits intakes, assigns stories, gives final approval and publishes',
      fr: 'Admet les soumissions, attribue les dossiers, donne l’approbation finale et publie',
      es: 'Admite entradas, asigna historias, da la aprobación final y publica',
    },
  },
  EDITOR: {
    name: { en: 'Editor', fr: 'Éditeur', es: 'Editor' },
    description: {
      en: 'Reviews stories and sets the verdict',
      fr: 'Relit les dossiers et fixe le verdict',
      es: 'Revisa las historias y fija el veredicto',
    },
  },
  FACT_CHECKER: {
    name: { en: 'Fact-Checker', fr: 'Vérificateur', es: 'Verificador' },
    description: {
      en: 'Researches claims and writes the report',
      fr: 'Enquête sur les affirmations et rédige le rapport',
      es: 'Investiga las afirmaciones y redacta el informe',
    },
  },
};

export class SeedRoleTranslations1792144000000 implements MigrationInterface {
  name = 'SeedRoleTranslations1792144000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    const languages: { id: string; code: string }[] = await queryRunner.query(
      `SELECT "id", "code" FROM "languages" WHERE "code" IN ('en', 'fr', 'es')`,
    );
    for (const [key, texts] of Object.entries(ROLES)) {
      const found: { id: string; name: string }[] = await queryRunner.query(
        `SELECT "id", "name" FROM "roles" WHERE "key" = $1`,
        [key],
      );
      if (!found.length) continue;
      const role = found[0];
      for (const language of languages) {
        const code = language.code as keyof Texts;
        for (const field of ['name', 'description'] as const) {
          // The English name is whatever the role is called now (an admin may have renamed it); the rest only
          // fill in languages that have no text yet
          const value =
            code === 'en' && field === 'name' ? role.name : texts[field][code];
          await queryRunner.query(
            `INSERT INTO "translations" ("languageId", "entityType", "entityId", "field", "value") VALUES ($1, 'role', $2, $3, $4)
             ON CONFLICT ("languageId", "entityType", "entityId", "field") DO NOTHING`,
            [language.id, role.id, field, value],
          );
        }
      }
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DELETE FROM "translations" WHERE "entityType" = 'role'`,
    );
  }
}
