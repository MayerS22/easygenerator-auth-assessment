import './low-rate-limit.env';
import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import type { App } from 'supertest/types';
import { createTestApp } from './utils';

describe('Rate limiting (e2e)', () => {
  let app: NestExpressApplication;

  beforeAll(async () => {
    app = await createTestApp();
  });

  afterAll(async () => {
    await app.close();
  });

  it('returns 429 after AUTH_RATE_LIMIT sign-in attempts per window', async () => {
    const server = app.getHttpServer() as App;
    const limit = Number(process.env.AUTH_RATE_LIMIT);
    expect(limit).toBe(3);
    const attempt = () =>
      request(server)
        .post('/api/auth/signin')
        .send({ email: 'brute@example.com', password: 'guess' });

    for (let i = 0; i < limit; i++) {
      await attempt().expect(401);
    }
    const blocked = await attempt().expect(429);
    expect(blocked.body).toMatchObject({ statusCode: 429, path: '/api/auth/signin' });
    expect(blocked.headers['retry-after']).toBeDefined();
  });

  it('does not rate-limit non-auth endpoints', async () => {
    const server = app.getHttpServer() as App;
    for (let i = 0; i < 10; i++) {
      await request(server).get('/api/health').expect(200);
    }
  });
});
