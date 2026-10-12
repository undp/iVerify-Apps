import { DataSourceOptions } from 'typeorm';
import { AppConfig } from '../config/configuration';
import { MIGRATIONS } from './migrations';

/**
 * Connection settings shared by the app and the TypeORM CLI. Entities are not listed here:
 * the app picks up each module's TypeOrmModule.forFeature() entities (autoLoadEntities),
 * and the CLI lists them in data-source.ts. Migrations are listed explicitly because the
 * app is bundled with webpack.
 */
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
    migrations: MIGRATIONS,
    synchronize: false,
  };
}
