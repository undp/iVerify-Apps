import { MigrationInterface } from 'typeorm';
import { InitialSchema1791869055142 } from './1791869055142-InitialSchema';

/** Every migration, oldest first. Add new ones to this list. */
export const MIGRATIONS: (new () => MigrationInterface)[] = [
  InitialSchema1791869055142,
];
