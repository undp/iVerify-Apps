import { DataSourceOptions } from 'typeorm';
import { AppConfig } from '../config/configuration';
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
    entities: ENTITIES,
    migrations: MIGRATIONS,
    synchronize: false,
  };
}
