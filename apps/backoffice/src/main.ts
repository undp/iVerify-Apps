import { BadRequestException, Logger, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module';
import { AppConfig } from './config/configuration';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(
    AppModule,
    // The tipline webhook is signed over the exact bytes Meta sent, which the signature check needs
    { rawBody: true },
  );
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
  // The default of 100 KB is too small for a page of stories to import
  app.useBodyParser('json', {
    limit: `${config.get('requestBodyLimitKb', { infer: true })}kb`,
  });
  app.enableShutdownHooks();

  // Behind a load balancer the client address is in X-Forwarded-For; tell Express how many proxies to believe
  const { trustProxyHops } = config.get('rateLimit', { infer: true });
  if (trustProxyHops > 0) {
    app.getHttpAdapter().getInstance().set('trust proxy', trustProxyHops);
  } else if (config.get('isProduction', { infer: true })) {
    Logger.warn(
      'TRUST_PROXY_HOPS is 0. If the app runs behind a load balancer, every client looks like the load balancer and shares one rate limit.',
    );
  }

  const corsOrigins = config.get('corsOrigins', { infer: true });
  if (corsOrigins.length) app.enableCors({ origin: corsOrigins });

  const port = config.get('port', { infer: true });
  await app.listen(port);
  Logger.log(`Backoffice API listening on http://localhost:${port}/graphql`);
}

bootstrap();
