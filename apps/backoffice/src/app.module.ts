import { ApolloDriver, ApolloDriverConfig } from '@nestjs/apollo';
import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { GraphQLModule } from '@nestjs/graphql';
import { JwtModule } from '@nestjs/jwt';
import { TypeOrmModule } from '@nestjs/typeorm';
import { auditProviders } from './audit/audit.providers';
import { authProviders } from './auth/auth.providers';
import { inboxProviders } from './inbox/inbox.providers';
import { criteriaProviders } from './criteria/criteria.providers';
import { buildGraphqlOptions } from './common/graphql.options';
import configuration, { AppConfig, validateEnv } from './config/configuration';
import { buildDataSourceOptions, ENTITIES } from '@iverify/backoffice-db';
import { categoriesProviders } from './categories/categories.providers';
import { savedFiltersProviders } from './saved-filters/saved-filters.providers';
import { healthControllers, healthProviders } from './health/health.providers';
import { languagesProviders } from './languages/languages.providers';
import { rateLimitProviders } from './rate-limit/rate-limit.providers';
import { rolesProviders } from './roles/roles.providers';
import { intakeProviders } from './intake/intake.providers';
import { mediaControllers, mediaProviders } from './media/media.providers';
import { notificationsProviders } from './notifications/notifications.providers';
import { migrationCheckProviders } from './meedan-migration/migration-check.providers';
import { storyImportProviders } from './story-import/story-import.providers';
import { storageProviders } from './storage/storage.providers';
import {
  storiesControllers,
  storiesProviders,
} from './stories/stories.providers';
import {
  tiplineControllers,
  tiplineProviders,
} from './tipline/tipline.providers';
import { publishingProviders } from './publishing/publishing.providers';
import { wordpressProviders } from './wordpress/wordpress.providers';
import { usersControllers, usersProviders } from './users/users.providers';
import {
  verdictsControllers,
  verdictsProviders,
} from './verdicts/verdicts.providers';

/**
 * The only Nest module. Each feature folder exports its providers (and controllers, for REST
 * routes) and they are all registered here.
 */
@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      load: [configuration],
      validate: validateEnv,
      envFilePath: ['.env.backoffice'],
    }),
    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService<AppConfig, true>) => {
        const database = config.get('database', { infer: true });
        return {
          ...buildDataSourceOptions(database),
          migrationsRun: database.runMigrations,
        };
      },
    }),
    TypeOrmModule.forFeature(ENTITIES),
    GraphQLModule.forRootAsync<ApolloDriverConfig>({
      driver: ApolloDriver,
      inject: [ConfigService],
      useFactory: buildGraphqlOptions,
    }),
    JwtModule.register({}),
  ],
  controllers: [
    ...healthControllers,
    ...verdictsControllers,
    ...mediaControllers,
    ...storiesControllers,
    ...tiplineControllers,
    ...usersControllers,
  ],
  providers: [
    ...healthProviders,
    // Before the auth providers: guards run in this order, and the request limit comes first
    ...auditProviders,
    ...rateLimitProviders,
    ...authProviders,
    ...usersProviders,
    ...inboxProviders,
    ...rolesProviders,
    ...languagesProviders,
    ...verdictsProviders,
    ...criteriaProviders,
    ...categoriesProviders,
    ...savedFiltersProviders,
    ...intakeProviders,
    ...storiesProviders,
    ...storageProviders,
    ...mediaProviders,
    ...storyImportProviders,
    ...migrationCheckProviders,
    ...notificationsProviders,
    ...publishingProviders,
    ...wordpressProviders,
    ...tiplineProviders,
  ],
})
export class AppModule {}
