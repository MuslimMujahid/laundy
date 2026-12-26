import { NestFactory } from '@nestjs/core';
import { ConfigService } from '@nestjs/config';
import { ValidationPipe } from '@nestjs/common';
import helmet from 'helmet';
import { ResponseInterceptor } from './shared/response';
import { AppModule } from './app.module';
import { RecoveryService } from './modules/recovery/services';
import { SendMessagesService } from './modules/messages/services';
import { AllExceptionsFilter } from './shared/errors';

async function bootstrap(): Promise<void> {
  // Body parser is disabled app-wide: Better Auth needs the raw request
  // body on /api/auth/*, and @thallesp/nestjs-better-auth re-adds the
  // default json/urlencoded parsers for all other routes.
  const app = await NestFactory.create(AppModule, { bodyParser: false });
  const configService = app.get(ConfigService);

  await app.get(RecoveryService).requireBegun();

  app.enableCors({
    origin: configService.getOrThrow<string>('FRONTEND_URL'),
    credentials: true,
  });

  app.use(helmet());

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
    }),
  );

  const allExceptionsFilter = app.get(AllExceptionsFilter);
  const responseInterceptor = app.get(ResponseInterceptor);

  app.useGlobalFilters(allExceptionsFilter);
  app.useGlobalInterceptors(responseInterceptor);
  app.enableShutdownHooks();

  const port = configService.get<number>('BACKEND_PORT', 5000);

  await app.listen(port);

  // Only here: a command or a test has the same services, but sends nothing.
  app.get(SendMessagesService).start();
}

bootstrap().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
