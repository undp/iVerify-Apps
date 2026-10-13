import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { DataSource } from 'typeorm';
import configuration, { validateEnv } from '../config/configuration';
import { buildDataSourceOptions } from './typeorm.config';

// Used only by the TypeORM CLI (see the db:* scripts in package.json); the app builds its own connection.
const envFile = join(process.cwd(), '.env.backoffice');
if (existsSync(envFile)) process.loadEnvFile(envFile);
validateEnv(process.env);

// Same entity and migration lists as the app, so a migration must be added to migrations/index.ts to be run
export default new DataSource(buildDataSourceOptions(configuration().database));
