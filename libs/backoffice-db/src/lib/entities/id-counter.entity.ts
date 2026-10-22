import { Column, Entity, PrimaryColumn } from 'typeorm';

/** The last number handed out for a kind of readable ID, for example "intake-2026" for INTAKE-2026-0412. */
@Entity({ name: 'id_counters' })
export class IdCounter {
  @PrimaryColumn({ type: 'varchar', length: 50 })
  name: string;

  @Column({ type: 'int' })
  value: number;
}
