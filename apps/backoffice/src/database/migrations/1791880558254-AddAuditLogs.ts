import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddAuditLogs1791880558254 implements MigrationInterface {
  name = 'AddAuditLogs1791880558254';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "audit_events" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "occurredAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "actorId" uuid, "actorName" character varying(200), "actorEmail" character varying(320), "action" character varying(100) NOT NULL, "entityType" character varying(50) NOT NULL, "entityId" character varying(64) NOT NULL, "reason" text, "changes" jsonb, "ip" character varying(64), CONSTRAINT "PK_AUDIT_EVENTS" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_AUDIT_EVENTS_OCCURRED_AT" ON "audit_events"  ("occurredAt") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_AUDIT_EVENTS_ACTOR_ID" ON "audit_events"  ("actorId") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_AUDIT_EVENTS_ACTION" ON "audit_events"  ("action") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_AUDIT_EVENTS_ENTITY_ID_ENTITY_TYPE_OCCURRED_AT" ON "audit_events"  ("entityType", "entityId", "occurredAt") `,
    );
    await queryRunner.query(
      `CREATE TABLE "security_events" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "occurredAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "type" character varying(50) NOT NULL, "userId" uuid, "ip" character varying(64), "details" jsonb, CONSTRAINT "PK_SECURITY_EVENTS" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_SECURITY_EVENTS_OCCURRED_AT" ON "security_events"  ("occurredAt") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_SECURITY_EVENTS_TYPE" ON "security_events"  ("type") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_SECURITY_EVENTS_USER_ID" ON "security_events"  ("userId") `,
    );

    // The audit log is append-only: the database itself refuses to change or remove a row.
    // This guards against mistakes in the app; someone who owns the database can still drop the triggers.
    await queryRunner.query(`
            CREATE FUNCTION "reject_log_change"() RETURNS trigger AS $$
            BEGIN
                RAISE EXCEPTION '% on % is not allowed: the log is append-only', TG_OP, TG_TABLE_NAME;
            END;
            $$ LANGUAGE plpgsql
        `);
    await queryRunner.query(
      `CREATE TRIGGER "TRG_AUDIT_EVENTS_APPEND_ONLY" BEFORE UPDATE OR DELETE ON "audit_events" FOR EACH ROW EXECUTE FUNCTION "reject_log_change"()`,
    );
    await queryRunner.query(
      `CREATE TRIGGER "TRG_AUDIT_EVENTS_NO_TRUNCATE" BEFORE TRUNCATE ON "audit_events" FOR EACH STATEMENT EXECUTE FUNCTION "reject_log_change"()`,
    );
    // Security events can be deleted when they are old (the retention period) but never changed
    await queryRunner.query(
      `CREATE TRIGGER "TRG_SECURITY_EVENTS_NO_UPDATE" BEFORE UPDATE ON "security_events" FOR EACH ROW EXECUTE FUNCTION "reject_log_change"()`,
    );

    // Existing installs: the roles that can already manage roles (and so could grant these to
    // themselves) get the two new permissions. A fresh install gets them from the default roles.
    await queryRunner.query(
      `UPDATE "roles" SET "permissions" = array_append("permissions", 'audit.view') WHERE 'role.manage' = ANY("permissions") AND NOT 'audit.view' = ANY("permissions")`,
    );
    await queryRunner.query(
      `UPDATE "roles" SET "permissions" = array_append("permissions", 'security.view') WHERE 'role.manage' = ANY("permissions") AND NOT 'security.view' = ANY("permissions")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `UPDATE "roles" SET "permissions" = array_remove(array_remove("permissions", 'audit.view'), 'security.view')`,
    );
    await queryRunner.query(
      `DROP TRIGGER "TRG_SECURITY_EVENTS_NO_UPDATE" ON "security_events"`,
    );
    await queryRunner.query(
      `DROP TRIGGER "TRG_AUDIT_EVENTS_NO_TRUNCATE" ON "audit_events"`,
    );
    await queryRunner.query(
      `DROP TRIGGER "TRG_AUDIT_EVENTS_APPEND_ONLY" ON "audit_events"`,
    );
    await queryRunner.query(`DROP FUNCTION "reject_log_change"()`);
    await queryRunner.query(
      `DROP INDEX "public"."IDX_SECURITY_EVENTS_USER_ID"`,
    );
    await queryRunner.query(`DROP INDEX "public"."IDX_SECURITY_EVENTS_TYPE"`);
    await queryRunner.query(
      `DROP INDEX "public"."IDX_SECURITY_EVENTS_OCCURRED_AT"`,
    );
    await queryRunner.query(`DROP TABLE "security_events"`);
    await queryRunner.query(
      `DROP INDEX "public"."IDX_AUDIT_EVENTS_ENTITY_ID_ENTITY_TYPE_OCCURRED_AT"`,
    );
    await queryRunner.query(`DROP INDEX "public"."IDX_AUDIT_EVENTS_ACTION"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_AUDIT_EVENTS_ACTOR_ID"`);
    await queryRunner.query(
      `DROP INDEX "public"."IDX_AUDIT_EVENTS_OCCURRED_AT"`,
    );
    await queryRunner.query(`DROP TABLE "audit_events"`);
  }
}
