import { randomUUID } from 'node:crypto';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { App } from 'supertest/types';
import { AllExceptionsFilter } from '../src/shared/errors';
import { ResponseInterceptor } from '../src/shared/response';
import { AppModule } from '../src/app.module';

/** Starts the whole app with the same global setup as `main.ts`. */
export async function createTestApp(): Promise<INestApplication<App>> {
  // Names this file's database connections, so a test can tell them apart from
  // those of files that run at the same time.
  process.env.PGAPPNAME = `e2e-${randomUUID()}`;

  const moduleFixture = await Test.createTestingModule({
    imports: [AppModule],
  }).compile();

  const app = moduleFixture.createNestApplication<INestApplication<App>>({
    bodyParser: false,
  });

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
    }),
  );

  app.useGlobalFilters(app.get(AllExceptionsFilter));
  app.useGlobalInterceptors(app.get(ResponseInterceptor));
  await app.init();

  return app;
}
