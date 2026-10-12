import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { DataSource } from 'typeorm';
import { AUTH_ENTITIES } from './modules/auth/auth.entities';
import configuration, { validateEnv } from './shared/config/configuration';
import { buildDataSourceOptions } from './shared/database/typeorm.config';

// Used only by the TypeORM CLI (see the db:* scripts in package.json); the app builds its own connection.
const envFile = join(process.cwd(), '.env.backoffice');
if (existsSync(envFile)) process.loadEnvFile(envFile);
validateEnv(process.env);

export default new DataSource({
  ...buildDataSourceOptions(configuration().database),
  entities: [...AUTH_ENTITIES],
  migrations: [join(__dirname, 'shared', 'database', 'migrations', '*.ts')],
});
