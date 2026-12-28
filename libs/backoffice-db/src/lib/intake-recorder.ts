import { EntityManager } from 'typeorm';
import {
  DatabaseAccess,
  isUniqueViolation,
  managerOf,
} from './database-access';
import { Intake } from './entities/intake.entity';
import {
  formatIntakeId,
  IntakeFields,
  IntakeRequest,
  validateIntake,
} from './intake-rules';

/** An intake as the recorder reports it back. */
export interface RecordedIntake {
  id: string;
  /** The readable ID people use, such as INTAKE-2026-0412 */
  intakeId: string;
  state: string;
}

export interface ReceiveResult {
  intake: RecordedIntake;
  /** False when the request repeated a channel and external reference already recorded (a retry) */
  created: boolean;
}

const RECORDED = { id: true, intakeId: true, state: true } as const;

/**
 * Records submissions as intakes. The triage service is the only writer: every channel (the website form, the radio
 * import, the tiplines) comes in through it. The backoffice owns the table and its migrations.
 */
export class IntakeRecorder {
  constructor(private readonly access: DatabaseAccess) {}

  /**
   * Records a submission as a new intake with the next Intake ID. A request that repeats a channel and
   * external reference already seen (a retry) returns the intake it created the first time.
   * Throws an `IntakeValidationError` for a submission that cannot be recorded.
   */
  async receive(
    request: IntakeRequest,
    now: () => Date = () => new Date(),
  ): Promise<ReceiveResult> {
    const fields = validateIntake(request, now().getTime());
    const manager = await managerOf(this.access);

    if (fields.externalReference) {
      const existing = await this.findByReference(
        manager,
        fields.channel,
        fields.externalReference,
      );
      if (existing) return { intake: existing, created: false };
    }

    try {
      const intake = await manager.transaction((inner) =>
        this.insert(inner, fields, now()),
      );
      return { intake, created: true };
    } catch (error) {
      // Two copies of the same request arrived together: the unique key let one in
      if (fields.externalReference && isUniqueViolation(error)) {
        const existing = await this.findByReference(
          manager,
          fields.channel,
          fields.externalReference,
        );
        if (existing) return { intake: existing, created: false };
      }
      throw error;
    }
  }

  /**
   * When the newest intake of a channel was received, or null when the channel has none. The radio import asks for it
   * so it goes on from where it stopped.
   */
  async latestReceivedAt(channel: string): Promise<Date | null> {
    const manager = await managerOf(this.access);
    const latest = await manager.getRepository(Intake).findOne({
      where: { channel: channel.trim().toLowerCase() },
      order: { receivedAt: 'DESC' },
      select: { id: true, receivedAt: true },
    });
    return latest?.receivedAt ?? null;
  }

  private async insert(
    manager: EntityManager,
    fields: IntakeFields,
    now: Date,
  ): Promise<RecordedIntake> {
    const year = now.getUTCFullYear();
    // The counter row stays locked until the transaction ends, so two intakes never get the same number
    const [counter]: { value: number }[] = await manager.query(
      `INSERT INTO "id_counters" ("name", "value") VALUES ($1, 1)
       ON CONFLICT ("name") DO UPDATE SET "value" = "id_counters"."value" + 1
       RETURNING "value"`,
      [`intake-${year}`],
    );
    const intake = await manager.save(
      manager.create(Intake, {
        ...fields,
        intakeId: formatIntakeId(year, Number(counter.value)),
        state: 'new',
      }),
    );
    return { id: intake.id, intakeId: intake.intakeId, state: intake.state };
  }

  private findByReference(
    manager: EntityManager,
    channel: string,
    externalReference: string,
  ): Promise<RecordedIntake | null> {
    return manager.getRepository(Intake).findOne({
      where: { channel, externalReference },
      select: RECORDED,
    });
  }
}
