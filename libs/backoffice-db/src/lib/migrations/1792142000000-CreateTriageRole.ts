import { MigrationInterface, QueryRunner } from 'typeorm';

const ROLE = 'triage';

/**
 * What the triage service may do in this database, kept next to the tables it uses so the two change together: a
 * migration that gives triage a new table or column also grants it here.
 */
const GRANTS = [
  // Intakes: recorded, looked up again for a retry, and the newest radio one read to go on from where it stopped
  `GRANT SELECT, INSERT ON TABLE "intakes" TO ${ROLE}`,
  // The counter behind the Intake IDs (INTAKE-2026-0412)
  `GRANT SELECT, INSERT, UPDATE ON TABLE "id_counters" TO ${ROLE}`,
  // What the bots read: the switches, the menu and the messages admins set, in every language
  `GRANT SELECT ON TABLE "tipline_settings", "tipline_menu_items", "tipline_messages", "translations", "languages" TO ${ROLE}`,
  // What they write: whether the WhatsApp number answers (TypeORM also sets updatedAt), and each person's place in the conversation
  `GRANT UPDATE ("whatsappStatus", "whatsappCheckedAt", "updatedAt") ON TABLE "tipline_settings" TO ${ROLE}`,
  `GRANT SELECT, INSERT, UPDATE ON TABLE "tipline_conversations" TO ${ROLE}`,
];

/**
 * The role the triage service connects with. It is made without a login: each deployment switches the login on with
 * the password from its secrets (ALTER ROLE triage LOGIN PASSWORD '...'). Locally, TRIAGE_DATABASE_PASSWORD does that
 * here. Making the role needs CREATEROLE; where the backoffice's user does not have it, make the role first
 * (CREATE ROLE triage NOLOGIN) and this only grants.
 */
export class CreateTriageRole1792142000000 implements MigrationInterface {
  name = 'CreateTriageRole1792142000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    const existing: unknown[] = await queryRunner.query(
      `SELECT 1 FROM pg_roles WHERE rolname = $1`,
      [ROLE],
    );
    if (!existing.length) {
      try {
        await queryRunner.query(`CREATE ROLE ${ROLE} NOLOGIN`);
      } catch (error) {
        const code = (error as { driverError?: { code?: string } }).driverError
          ?.code;
        if (code === '42501') {
          throw new Error(
            `The database user that runs the migrations may not create roles (CREATEROLE). Make the triage role first ` +
              `as a user who may: CREATE ROLE ${ROLE} NOLOGIN; then start the backoffice again.`,
            { cause: error },
          );
        }
        throw error;
      }
    }

    await queryRunner.query(`GRANT USAGE ON SCHEMA public TO ${ROLE}`);
    for (const grant of GRANTS) await queryRunner.query(grant);

    // Only for a local database: deployments set the password from their secrets
    const password = process.env.TRIAGE_DATABASE_PASSWORD;
    if (password) {
      await queryRunner.query(
        `ALTER ROLE ${ROLE} LOGIN PASSWORD '${password.replace(/'/g, "''")}'`,
      );
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // The role belongs to the whole server (other databases may use it), so only what it may do here is taken back
    await queryRunner.query(
      `REVOKE ALL ON TABLE "intakes", "id_counters", "tipline_settings", "tipline_menu_items", "tipline_messages", "translations", "languages", "tipline_conversations" FROM ${ROLE}`,
    );
    await queryRunner.query(`REVOKE USAGE ON SCHEMA public FROM ${ROLE}`);
  }
}
