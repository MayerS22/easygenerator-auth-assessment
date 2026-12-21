import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';

/** Boots the real application (same middleware stack as main.ts) on the in-memory MongoDB. */
export async function createTestApp(): Promise<NestExpressApplication> {
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
  const app = moduleRef.createNestApplication<NestExpressApplication>({ bufferLogs: true });
  configureApp(app);
  await app.init();
  return app;
}

let counter = 0;
export const uniqueEmail = (prefix = 'user'): string =>
  `${prefix}.${Date.now()}.${counter++}@example.com`;

export const STRONG_PASSWORD = 'S3cure!pass';

/** Returns the Set-Cookie header lines as an array. */
export function setCookies(headers: Record<string, unknown>): string[] {
  const raw = headers['set-cookie'];
  if (!raw) return [];
  return Array.isArray(raw) ? (raw as string[]) : [raw as string];
}

export function findCookie(headers: Record<string, unknown>, name: string): string | undefined {
  return setCookies(headers).find((c) => c.startsWith(`${name}=`));
}

/** Extracts "name=value" (suitable for a Cookie request header). */
export function cookiePair(headers: Record<string, unknown>, name: string): string {
  const cookie = findCookie(headers, name);
  if (!cookie) throw new Error(`Cookie ${name} not set`);
  return cookie.split(';')[0];
}
