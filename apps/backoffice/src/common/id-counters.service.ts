import { Injectable } from '@nestjs/common';
import { EntityManager } from 'typeorm';

/**
 * Hands out the numbers in readable IDs such as INTAKE-2026-0412. Each name has its own counter (for
 * example "intake-2026"), so the numbering starts again every year. The increment is one atomic
 * statement, and because it runs in the caller's transaction a number is never skipped or repeated.
 */
@Injectable()
export class IdCountersService {
  async next(name: string, manager: EntityManager): Promise<number> {
    const rows: { value: number }[] = await manager.query(
      `INSERT INTO "id_counters" ("name", "value") VALUES ($1, 1)
       ON CONFLICT ("name") DO UPDATE SET "value" = "id_counters"."value" + 1
       RETURNING "value"`,
      [name],
    );
    return rows[0].value;
  }
}
