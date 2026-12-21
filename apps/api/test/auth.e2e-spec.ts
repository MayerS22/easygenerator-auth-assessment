import type { NestExpressApplication } from '@nestjs/platform-express';
import { getConnectionToken } from '@nestjs/mongoose';
import type { Connection } from 'mongoose';
import request from 'supertest';
import type { App } from 'supertest/types';
import { cookiePair, createTestApp, findCookie, STRONG_PASSWORD, uniqueEmail } from './utils';

describe('Auth (e2e)', () => {
  let app: NestExpressApplication;
  let server: App;

  beforeAll(async () => {
    app = await createTestApp();
    server = app.getHttpServer();
  });

  afterAll(async () => {
    await app.close();
  });

  describe('POST /api/auth/signup', () => {
    it('creates the account, returns the public profile and sets secure cookies', async () => {
      const email = uniqueEmail('signup');
      const res = await request(server)
        .post('/api/auth/signup')
        .send({
          email: `  ${email.toUpperCase()} `,
          name: '  Jane Doe ',
          password: STRONG_PASSWORD,
        })
        .expect(201);

      expect(res.body).toEqual({
        id: expect.any(String),
        email,
        name: 'Jane Doe',
        createdAt: expect.any(String),
      });
      expect(JSON.stringify(res.body)).not.toMatch(/password|refreshToken/i);

      const access = findCookie(res.headers, 'access_token');
      const refresh = findCookie(res.headers, 'refresh_token');
      expect(access).toMatch(/HttpOnly/);
      expect(access).toMatch(/SameSite=Strict/);
      expect(access).toMatch(/Path=\//);
      expect(refresh).toMatch(/HttpOnly/);
      expect(refresh).toMatch(/Path=\/api\/auth/);
    });

    it('stores only a password hash in the database', async () => {
      const email = uniqueEmail('hash');
      await request(server)
        .post('/api/auth/signup')
        .send({ email, name: 'Hash Check', password: STRONG_PASSWORD })
        .expect(201);

      const connection = app.get<Connection>(getConnectionToken());
      const doc = await connection.collection('users').findOne({ email });
      expect(doc?.passwordHash).toMatch(/^\$argon2id\$/);
      expect(JSON.stringify(doc)).not.toContain(STRONG_PASSWORD);
      expect(doc?.refreshTokenHash).toMatch(/^[a-f0-9]{64}$/);
    });

    it('returns 400 with every validation message', async () => {
      const res = await request(server)
        .post('/api/auth/signup')
        .send({ email: 'not-an-email', name: 'Jo', password: 'short' })
        .expect(400);

      expect(res.body).toMatchObject({
        statusCode: 400,
        error: 'Bad Request',
        path: '/api/auth/signup',
      });
      expect(res.body.message).toEqual(
        expect.arrayContaining([
          'Email must be a valid email address',
          'Name must be at least 3 characters long',
          'Password must be at least 8 characters long',
          'Password must contain at least one number',
          'Password must contain at least one special character',
        ]),
      );
    });

    it('rejects unknown fields', async () => {
      const res = await request(server)
        .post('/api/auth/signup')
        .send({ email: uniqueEmail(), name: 'Jane', password: STRONG_PASSWORD, isAdmin: true })
        .expect(400);
      expect(res.body.message).toContain('property isAdmin should not exist');
    });

    it('returns 409 for an email that is already registered (case-insensitive)', async () => {
      const email = uniqueEmail('dup');
      await request(server)
        .post('/api/auth/signup')
        .send({ email, name: 'First', password: STRONG_PASSWORD })
        .expect(201);

      const res = await request(server)
        .post('/api/auth/signup')
        .send({ email: email.toUpperCase(), name: 'Second', password: STRONG_PASSWORD })
        .expect(409);
      expect(res.body.message).toBe('An account with this email already exists');
    });

    it('rejects malformed JSON with 400', async () => {
      await request(server)
        .post('/api/auth/signup')
        .set('Content-Type', 'application/json')
        .send('{"email":')
        .expect(400);
    });
  });

  describe('full session lifecycle', () => {
    const email = uniqueEmail('flow');
    const agent = () => request.agent(server);

    it('signup -> me -> logout -> me(401) -> signin -> refresh -> me', async () => {
      const browser = agent();

      await browser
        .post('/api/auth/signup')
        .send({ email, name: 'Flow User', password: STRONG_PASSWORD })
        .expect(201);

      const me = await browser.get('/api/users/me').expect(200);
      expect(me.body).toMatchObject({ email, name: 'Flow User' });

      const logout = await browser.post('/api/auth/logout').expect(204);
      // Cookies are expired by the server.
      expect(findCookie(logout.headers, 'access_token')).toMatch(/Expires=Thu, 01 Jan 1970/);
      await browser.get('/api/users/me').expect(401);

      await browser.post('/api/auth/signin').send({ email, password: STRONG_PASSWORD }).expect(200);
      await browser.get('/api/users/me').expect(200);

      const refreshed = await browser.post('/api/auth/refresh').expect(200);
      expect(refreshed.body).toMatchObject({ email });
      await browser.get('/api/users/me').expect(200);
    });

    it('revokes the refresh token on logout', async () => {
      const signin = await request(server)
        .post('/api/auth/signin')
        .send({ email, password: STRONG_PASSWORD })
        .expect(200);
      const refreshCookie = cookiePair(signin.headers, 'refresh_token');

      await request(server).post('/api/auth/logout').set('Cookie', refreshCookie).expect(204);
      await request(server).post('/api/auth/refresh').set('Cookie', refreshCookie).expect(401);
    });
  });

  describe('POST /api/auth/signin', () => {
    const email = uniqueEmail('signin');

    beforeAll(async () => {
      await request(server)
        .post('/api/auth/signup')
        .send({ email, name: 'Sign In', password: STRONG_PASSWORD })
        .expect(201);
    });

    it('returns the same 401 for a wrong password and an unknown email', async () => {
      const wrongPassword = await request(server)
        .post('/api/auth/signin')
        .send({ email, password: 'Wrong!pass1' })
        .expect(401);
      const unknownEmail = await request(server)
        .post('/api/auth/signin')
        .send({ email: uniqueEmail('ghost'), password: STRONG_PASSWORD })
        .expect(401);

      expect(wrongPassword.body.message).toBe('Invalid email or password');
      expect(unknownEmail.body.message).toBe(wrongPassword.body.message);
      expect(findCookie(wrongPassword.headers, 'access_token')).toBeUndefined();
    });

    it('accepts the email in any case', async () => {
      await request(server)
        .post('/api/auth/signin')
        .send({ email: email.toUpperCase(), password: STRONG_PASSWORD })
        .expect(200);
    });
  });

  describe('POST /api/auth/refresh', () => {
    it('rotates the refresh token and detects reuse of the old one', async () => {
      const signup = await request(server)
        .post('/api/auth/signup')
        .send({ email: uniqueEmail('rotate'), name: 'Rotate', password: STRONG_PASSWORD })
        .expect(201);
      const original = cookiePair(signup.headers, 'refresh_token');

      const first = await request(server)
        .post('/api/auth/refresh')
        .set('Cookie', original)
        .expect(200);
      const rotated = cookiePair(first.headers, 'refresh_token');
      expect(rotated).not.toBe(original);

      // Replaying the old token = possible theft: rejected and the whole session is revoked.
      const replay = await request(server)
        .post('/api/auth/refresh')
        .set('Cookie', original)
        .expect(401);
      expect(findCookie(replay.headers, 'refresh_token')).toMatch(/Expires=Thu, 01 Jan 1970/);
      await request(server).post('/api/auth/refresh').set('Cookie', rotated).expect(401);
    });

    it('returns 401 without a refresh cookie', async () => {
      await request(server).post('/api/auth/refresh').expect(401);
    });
  });

  describe('GET /api/users/me (protected)', () => {
    it('returns 401 without a token', async () => {
      const res = await request(server).get('/api/users/me').expect(401);
      expect(res.body).toMatchObject({
        statusCode: 401,
        error: 'Unauthorized',
        path: '/api/users/me',
      });
    });

    it('returns 401 for a tampered or forged token', async () => {
      const signup = await request(server)
        .post('/api/auth/signup')
        .send({ email: uniqueEmail('tamper'), name: 'Tamper', password: STRONG_PASSWORD })
        .expect(201);
      const access = cookiePair(signup.headers, 'access_token');

      await request(server).get('/api/users/me').set('Cookie', `${access}x`).expect(401);
      await request(server)
        .get('/api/users/me')
        .set('Cookie', 'access_token=eyJhbGciOiJub25lIn0.eyJzdWIiOiIxIn0.')
        .expect(401);
    });

    it('ignores a refresh token presented as an access token', async () => {
      const signup = await request(server)
        .post('/api/auth/signup')
        .send({ email: uniqueEmail('swap'), name: 'Swap', password: STRONG_PASSWORD })
        .expect(201);
      const refreshValue = cookiePair(signup.headers, 'refresh_token').split('=')[1];
      await request(server)
        .get('/api/users/me')
        .set('Cookie', `access_token=${refreshValue}`)
        .expect(401);
    });

    it('does not accept the token from an Authorization header (cookie-only)', async () => {
      const signup = await request(server)
        .post('/api/auth/signup')
        .send({ email: uniqueEmail('header'), name: 'Header', password: STRONG_PASSWORD })
        .expect(201);
      const accessValue = cookiePair(signup.headers, 'access_token').split('=')[1];
      await request(server)
        .get('/api/users/me')
        .set('Authorization', `Bearer ${accessValue}`)
        .expect(401);
    });
  });

  describe('platform', () => {
    it('GET /api/health reports MongoDB status', async () => {
      const res = await request(server).get('/api/health').expect(200);
      expect(res.body).toMatchObject({ status: 'ok', info: { mongodb: { status: 'up' } } });
    });

    it('sets security headers (helmet) and hides the framework', async () => {
      const res = await request(server).get('/api/health');
      expect(res.headers['x-content-type-options']).toBe('nosniff');
      expect(res.headers['x-powered-by']).toBeUndefined();
    });

    it('allows CORS with credentials only for the configured origin', async () => {
      const allowed = await request(server)
        .options('/api/auth/signin')
        .set('Origin', 'http://localhost:5173')
        .set('Access-Control-Request-Method', 'POST');
      expect(allowed.headers['access-control-allow-origin']).toBe('http://localhost:5173');
      expect(allowed.headers['access-control-allow-credentials']).toBe('true');

      const denied = await request(server)
        .options('/api/auth/signin')
        .set('Origin', 'https://evil.example')
        .set('Access-Control-Request-Method', 'POST');
      expect(denied.headers['access-control-allow-origin']).toBeUndefined();
    });

    it('serves the OpenAPI document', async () => {
      const res = await request(server).get('/api/docs-json').expect(200);
      expect(Object.keys(res.body.paths)).toEqual(
        expect.arrayContaining([
          '/api/auth/signup',
          '/api/auth/signin',
          '/api/auth/refresh',
          '/api/auth/logout',
          '/api/users/me',
        ]),
      );
    });

    it('returns a consistent 404 body for unknown routes', async () => {
      const res = await request(server).get('/api/does-not-exist').expect(404);
      expect(res.body).toMatchObject({ statusCode: 404, path: '/api/does-not-exist' });
    });
  });
});
