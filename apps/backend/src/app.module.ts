import {
  Module,
  type MiddlewareConsumer,
  type NestModule,
} from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import type { NextFunction, Request, Response } from 'express';
import { AllExceptionsFilter } from './shared/errors';
import { ResponseInterceptor } from './shared/response';
import { AuthModule } from './infra/auth';
import { PrismaModule } from './infra/prisma';
import { StorageModule } from './infra/storage';
import { WhatsappModule } from './infra/whatsapp';
import { DeliverySettingsModule } from './modules/delivery-settings/delivery-settings.module';
import { PaymentsModule } from './modules/payments/payments.module';
import { PickupsModule } from './modules/pickups/pickups.module';
import { PromosModule } from './modules/promos/promos.module';
import { RatesModule } from './modules/rates/rates.module';
import { RecoveryModule } from './modules/recovery/recovery.module';
import { ReportsModule } from './modules/reports/reports.module';
import { SecondFactorModule } from './modules/second-factor/second-factor.module';
import { ShopComputersModule } from './modules/shop-computers/shop-computers.module';
import { ShopDetailsModule } from './modules/shop-details/shop-details.module';
import { ShopSessionModule } from './modules/shop-session/shop-session.module';
import { StaffModule } from './modules/staff/staff.module';
import { TicketsModule } from './modules/tickets/tickets.module';
import { UsersModule } from './modules/users/users.module';
import { MessagesModule } from './modules/messages/messages.module';
import { AppController } from './app.controller';
import { AppService } from './app.service';

function parsePort(
  config: Record<string, unknown>,
  name: 'BACKEND_PORT' | 'FRONTEND_PORT' | 'BACKEND_DB_PORT',
  defaultValue: number,
): number {
  const value =
    config[name] === undefined ? defaultValue : Number(config[name]);

  if (!Number.isInteger(value) || value < 1 || value > 65535) {
    throw new Error(`${name} must be an integer between 1 and 65535`);
  }

  return value;
}

function requireString(config: Record<string, unknown>, name: string): string {
  const value = config[name];

  if (typeof value !== 'string' || value.trim() === '') {
    throw new Error(`${name} must be a non-empty string`);
  }

  return value;
}

/** Without a path or trailing slash, as browsers send an origin. */
function parseOrigin(
  config: Record<string, unknown>,
  name: string,
  defaultValue?: string,
): string {
  const value = config[name];

  if (defaultValue !== undefined && (value === undefined || value === '')) {
    return defaultValue;
  }

  const url = typeof value === 'string' ? URL.parse(value) : null;

  if (url?.protocol !== 'http:' && url?.protocol !== 'https:') {
    throw new Error(`${name} must be an http or https URL`);
  }

  return url.origin;
}

/** All three or nothing: a service without a password isn't safe. */
function parseWhatsapp(config: Record<string, unknown>) {
  const url = config.BACKEND_WHATSAPP_URL;

  if (url === undefined || url === '') {
    return { BACKEND_WHATSAPP_URL: undefined };
  }

  return {
    BACKEND_WHATSAPP_URL: parseOrigin(config, 'BACKEND_WHATSAPP_URL'),
    BACKEND_WHATSAPP_USER: requireString(config, 'BACKEND_WHATSAPP_USER'),
    BACKEND_WHATSAPP_PASSWORD: requireString(
      config,
      'BACKEND_WHATSAPP_PASSWORD',
    ),
  };
}

export function validateEnvironment(
  config: Record<string, unknown>,
): Record<string, unknown> {
  const backendPort = parsePort(config, 'BACKEND_PORT', 5000);
  const frontendPort = parsePort(config, 'FRONTEND_PORT', 3030);
  const authUrl = config.BACKEND_AUTH_URL;

  return {
    ...config,
    BACKEND_PORT: backendPort,
    FRONTEND_PORT: frontendPort,
    FRONTEND_URL: parseOrigin(
      config,
      'FRONTEND_URL',
      `http://localhost:${frontendPort}`,
    ),
    BACKEND_DB_HOST: requireString(config, 'BACKEND_DB_HOST'),
    BACKEND_DB_PORT: parsePort(config, 'BACKEND_DB_PORT', 5432),
    BACKEND_DB_USER: requireString(config, 'BACKEND_DB_USER'),
    BACKEND_DB_PASSWORD: requireString(config, 'BACKEND_DB_PASSWORD'),
    BACKEND_DB_NAME: requireString(config, 'BACKEND_DB_NAME'),
    BACKEND_S3_ENDPOINT: parseOrigin(config, 'BACKEND_S3_ENDPOINT'),
    BACKEND_S3_ACCESS_KEY: requireString(config, 'BACKEND_S3_ACCESS_KEY'),
    BACKEND_S3_SECRET_KEY: requireString(config, 'BACKEND_S3_SECRET_KEY'),
    BACKEND_S3_BUCKET: requireString(config, 'BACKEND_S3_BUCKET'),
    // What Versity S3 Gateway and most others call their only region.
    BACKEND_S3_REGION: config.BACKEND_S3_REGION
      ? requireString(config, 'BACKEND_S3_REGION')
      : 'us-east-1',
    ...parseWhatsapp(config),
    BACKEND_AUTH_SECRET: requireString(config, 'BACKEND_AUTH_SECRET'),
    BACKEND_AUTH_URL:
      typeof authUrl === 'string' && authUrl.trim() !== ''
        ? authUrl
        : `http://localhost:${backendPort}`,
  };
}

/** Shop computers are shared, so browsers must not keep copies of responses. */
function preventCaching(
  _request: Request,
  response: Response,
  next: NextFunction,
): void {
  response.setHeader('Cache-Control', 'no-store');
  next();
}

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      validate: validateEnvironment,
    }),
    PrismaModule,
    StorageModule,
    WhatsappModule,
    AuthModule,
    UsersModule,
    ShopSessionModule,
    ShopComputersModule,
    ShopDetailsModule,
    SecondFactorModule,
    DeliverySettingsModule,
    PaymentsModule,
    PickupsModule,
    PromosModule,
    RatesModule,
    RecoveryModule,
    ReportsModule,
    StaffModule,
    TicketsModule,
    MessagesModule,
  ],
  controllers: [AppController],
  providers: [AppService, AllExceptionsFilter, ResponseInterceptor],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(preventCaching).forRoutes('{*path}');
  }
}
