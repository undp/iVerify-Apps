import { MigrationInterface } from 'typeorm';
import { InitialSchema1791793725697 } from './1791793725697-InitialSchema';

/** Every migration, oldest first. Add new ones to this list. */
export const MIGRATIONS: (new () => MigrationInterface)[] = [
  InitialSchema1791793725697,
];
