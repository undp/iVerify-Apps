import { DataSourceOptions } from 'typeorm';
import { AppConfig } from '../config/configuration';
import { ConstraintNamingStrategy } from './constraint-naming.strategy';
import { ENTITIES } from './entities';
import { MIGRATIONS } from './migrations';

/** Connection settings shared by the app and the TypeORM CLI. */
export function buildDataSourceOptions(
  database: AppConfig['database'],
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
