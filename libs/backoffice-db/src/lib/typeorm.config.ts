import { DataSourceOptions } from 'typeorm';
import { ConstraintNamingStrategy } from './constraint-naming.strategy';
import { ENTITIES } from './entities';
import { MIGRATIONS } from './migrations';

/** Where the backoffice's database is, and who connects to it. */
export interface DatabaseSettings {
  host: string;
  port: number;
  user: string;
  password: string;
  name: string;
}

/**
 * Connection settings shared by the backoffice, the TypeORM CLI and the triage service. Only the backoffice runs the
 * migrations; the others connect to the schema it made.
 */
export function buildDataSourceOptions(
  database: DatabaseSettings,
): DataSourceOptions {
  return {
    type: 'postgres',
    host: database.host,
    port: database.port,
    username: database.user,
    password: database.password,
    database: database.name,
    // The public schema; kept in one place so per-country schemas can be introduced later
    schema: 'public',
    // gen_random_uuid() is built into PostgreSQL 13+, so ids need no extension to be installed
    uuidExtension: 'pgcrypto',
    installExtensions: false,
    namingStrategy: new ConstraintNamingStrategy(),
    entities: ENTITIES,
    migrations: MIGRATIONS,
    synchronize: false,
  };
}
