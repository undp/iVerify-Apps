import { ApolloDriver, ApolloDriverConfig } from '@nestjs/apollo';
import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { GraphQLModule } from '@nestjs/graphql';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from './modules/auth/auth.module';
import { FactcheckModule } from './modules/factcheck/factcheck.module';
import configuration, {
  AppConfig,
  validateEnv,
} from './shared/config/configuration';
import { buildDataSourceOptions } from './shared/database/typeorm.config';
import { buildGraphqlOptions } from './shared/graphql/graphql.options';
import { HealthModule } from './shared/health/health.module';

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
          autoLoadEntities: true,
          migrationsRun: database.runMigrations,
        };
      },
    }),
    GraphQLModule.forRootAsync<ApolloDriverConfig>({
      driver: ApolloDriver,
      inject: [ConfigService],
      useFactory: buildGraphqlOptions,
    }),
    HealthModule,
    AuthModule,
    FactcheckModule,
  ],
})
export class AppModule {}
