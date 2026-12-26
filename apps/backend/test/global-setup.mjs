import 'dotenv/config';
import { execFileSync } from 'node:child_process';

/**
 * Points the tests at their own database and bucket, so they never touch
 * development data, and applies every migration to it. Prisma creates it when missing.
 */
export default function globalSetup() {
  process.env.BACKEND_DB_NAME = `${process.env.BACKEND_DB_NAME}_test`;
  process.env.BACKEND_S3_BUCKET = `${process.env.BACKEND_S3_BUCKET}-test`;

  // No test may reach a real WhatsApp service. Those that need one bring a fake.
  process.env.BACKEND_WHATSAPP_URL = '';

  execFileSync('node_modules/.bin/prisma', ['migrate', 'deploy'], {
    stdio: 'inherit',
  });
}
