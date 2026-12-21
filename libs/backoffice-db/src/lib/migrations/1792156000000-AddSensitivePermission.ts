import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * The permission to handle stories flagged as Sensitive (`story.handle_sensitive`): to work on, review and publish
 * them, on top of the permission the step needs. It is a permission of its own, and only the Admin (the roles that
 * manage roles) is given it here. The existing Fact-Checker, Editor and Supervisor do not get it.
 *
 * Three roles that hold it are added to an installation that already has roles: Senior Fact-Checker (the
 * Fact-Checker's permissions and this one), Senior Editor (the Editor's and this one) and Senior Supervisor (the
 * Supervisor's and this one), with their names in the delivered languages. A new installation gets them with the
 * other default roles when the back office first starts, so nothing is added here when there are no roles yet
 * (adding them would stop the others from being made).
 */
export class AddSensitivePermission1792156000000 implements MigrationInterface {
  name = 'AddSensitivePermission1792156000000';

  private readonly roles = [
    {
      key: 'SENIOR_SUPERVISOR',
      name: 'Senior Supervisor',
      description:
        'Like the Supervisor, and may also handle stories flagged as Sensitive',
      permissions: [
        'intake.view',
        'intake.manage',
        'intake.view_contact',
        'story.view',
        'story.view_all',
        'story.assign',
        'story.edit',
        'story.review',
        'story.set_verdict',
        'story.handle_sensitive',
        'story.publish',
        'story.archive',
      ],
      texts: {
        fr: {
          name: 'Superviseur senior',
          description:
            'Comme le Superviseur, et peut aussi traiter les dossiers marqués comme sensibles',
        },
        es: {
          name: 'Supervisor sénior',
          description:
            'Como el Supervisor, y también puede tratar las historias marcadas como sensibles',
        },
      },
    },
    {
      key: 'SENIOR_FACT_CHECKER',
      name: 'Senior Fact-Checker',
      description:
        'Like the Fact-Checker, and may also work on stories flagged as Sensitive',
      permissions: ['story.view', 'story.edit', 'story.handle_sensitive'],
      texts: {
        fr: {
          name: 'Vérificateur senior',
          description:
            'Comme le Vérificateur, et peut aussi traiter les dossiers marqués comme sensibles',
        },
        es: {
          name: 'Verificador sénior',
          description:
            'Como el Verificador, y también puede trabajar en las historias marcadas como sensibles',
        },
      },
    },
    {
      key: 'SENIOR_EDITOR',
      name: 'Senior Editor',
      description:
        'Like the Editor, and may also review stories flagged as Sensitive',
      permissions: [
        'intake.view',
        'story.view',
        'story.view_all',
        'story.edit',
        'story.review',
        'story.set_verdict',
        'story.handle_sensitive',
      ],
      texts: {
        fr: {
          name: 'Éditeur senior',
          description:
            'Comme l’Éditeur, et peut aussi relire les dossiers marqués comme sensibles',
        },
        es: {
          name: 'Editor sénior',
          description:
            'Como el Editor, y también puede revisar las historias marcadas como sensibles',
        },
      },
    },
  ];

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `UPDATE "roles" SET "permissions" = array_append("permissions", 'story.handle_sensitive') WHERE 'role.manage' = ANY("permissions") AND NOT 'story.handle_sensitive' = ANY("permissions")`,
    );
    const [{ count }] = await queryRunner.query(
      `SELECT count(*)::int AS "count" FROM "roles"`,
    );
    if (!count) return;
    const languages: { id: string; code: string }[] = await queryRunner.query(
      `SELECT "id", "code" FROM "languages" WHERE "code" IN ('en', 'fr', 'es')`,
    );
    for (const role of this.roles) {
      const made: { id: string }[] = await queryRunner.query(
        `INSERT INTO "roles" ("key", "name", "description", "permissions")
         SELECT $1::varchar, $2::varchar, $3::varchar, $4::text[]
         WHERE NOT EXISTS (SELECT 1 FROM "roles" WHERE "key" = $1::varchar OR "name" = $2::varchar)
         RETURNING "id"`,
        [role.key, role.name, role.description, role.permissions],
      );
      if (!made.length) continue;
      for (const language of languages) {
        const texts =
          language.code === 'en'
            ? { name: role.name, description: role.description }
            : role.texts[language.code as 'fr' | 'es'];
        for (const field of ['name', 'description'] as const) {
          await queryRunner.query(
            `INSERT INTO "translations" ("languageId", "entityType", "entityId", "field", "value") VALUES ($1, 'role', $2, $3, $4)
             ON CONFLICT ("languageId", "entityType", "entityId", "field") DO NOTHING`,
            [language.id, made[0].id, field, texts[field]],
          );
        }
      }
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // A role somebody holds is kept (without the permission), so the users keep their role
    for (const role of this.roles) {
      const unused: { id: string }[] = await queryRunner.query(
        `SELECT "id" FROM "roles" WHERE "key" = $1 AND NOT EXISTS (SELECT 1 FROM "users" WHERE "users"."roleId" = "roles"."id")`,
        [role.key],
      );
      for (const { id } of unused) {
        await queryRunner.query(
          `DELETE FROM "translations" WHERE "entityType" = 'role' AND "entityId" = $1::varchar`,
          [id],
        );
        await queryRunner.query(`DELETE FROM "roles" WHERE "id" = $1`, [id]);
      }
    }
    await queryRunner.query(
      `UPDATE "roles" SET "permissions" = array_remove("permissions", 'story.handle_sensitive')`,
    );
  }
}
