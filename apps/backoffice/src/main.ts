import { BadRequestException, Logger, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { AppConfig } from './shared/config/configuration';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  const config = app.get<ConfigService<AppConfig, true>>(ConfigService);

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      // One readable message instead of the default list, which GraphQL clients would only see as "Bad Request"
      exceptionFactory: (errors) =>
        new BadRequestException(
          errors
            .flatMap((error) => Object.values(error.constraints ?? {}))
            .join('; '),
        ),
    }),
  );
  app.enableShutdownHooks();

  const corsOrigins = config.get('corsOrigins', { infer: true });
  if (corsOrigins.length) app.enableCors({ origin: corsOrigins });

  const port = config.get('port', { infer: true });
  await app.listen(port);
  Logger.log(`Backoffice API listening on http://localhost:${port}/graphql`);
}

bootstrap();
