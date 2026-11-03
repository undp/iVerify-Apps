import { MigrationInterface, QueryRunner } from 'typeorm';

const ROLE = 'triage';

/**
 * Where triage records what it found out about the Messenger Page (as it already does for the WhatsApp number), so the
 * tipline settings can show whether Messenger works. Triage may write these two columns, as it does the WhatsApp ones.
 */
export class AddMessengerStatus1792152000000 implements MigrationInterface {
  name = 'AddMessengerStatus1792152000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "tipline_settings" ADD "messengerStatus" jsonb`,
    );
    await queryRunner.query(
      `ALTER TABLE "tipline_settings" ADD "messengerCheckedAt" TIMESTAMP WITH TIME ZONE`,
    );
    const existing: unknown[] = await queryRunner.query(
      `SELECT 1 FROM pg_roles WHERE rolname = $1`,
      [ROLE],
    );
    if (existing.length) {
      await queryRunner.query(
        `GRANT UPDATE ("messengerStatus", "messengerCheckedAt") ON TABLE "tipline_settings" TO ${ROLE}`,
      );
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "tipline_settings" DROP COLUMN "messengerCheckedAt"`,
    );
    await queryRunner.query(
      `ALTER TABLE "tipline_settings" DROP COLUMN "messengerStatus"`,
    );
  }
}
