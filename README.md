# Easygenerator: Full-Stack Auth Module

[![CI](https://github.com/MayerS22/easygenerator-auth-assessment/actions/workflows/ci.yml/badge.svg)](https://github.com/MayerS22/easygenerator-auth-assessment/actions/workflows/ci.yml)

A production-minded **sign up / sign in** module:

- **API**: NestJS 12 + MongoDB (Mongoose), TypeScript
- **Web**: React 19 + TypeScript + Vite, React Router, React Hook Form + Zod, Tailwind CSS
- **Ops**: Docker Compose (Mongo + API + nginx), GitHub Actions CI, Swagger/OpenAPI docs

| Sign in   | Sign up (live validation) | Application page                                                             |
| --------- | ------------------------- | ---------------------------------------------------------------------------- |
| `/signin` | `/signup`                 | `/` (protected) shows **"Welcome to the application."** with a logout button |

---

## Quick start (Docker, one command)

Requirements: Docker Desktop.

```bash
docker compose up --build
```

| URL                              | What                                 |
| -------------------------------- | ------------------------------------ |
| http://localhost:8080            | Web app                              |
| http://localhost:8080/api/docs   | Swagger UI (API documentation)       |
| http://localhost:8080/api/health | Health check (includes MongoDB ping) |

> Compose ships demo JWT secrets so it runs out of the box. Override them with a root `.env`
> (`JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`) for anything other than local evaluation.

## Local development (without Docker for the apps)

Requirements: Node.js ≥ 22.12 (see `.nvmrc`), a MongoDB instance.

```bash
npm install                                    # installs both workspaces
docker run -d -p 27017:27017 --name mongo mongo:7   # or use your own MongoDB
cp apps/api/.env.example apps/api/.env         # then adjust if needed

npm run dev:api    # http://localhost:3000/api      (Swagger: /api/docs)
npm run dev:web    # http://localhost:5173          (proxies /api -> :3000)
```

## Scripts (run from the repo root)

| Command                               | Description                                             |
| ------------------------------------- | ------------------------------------------------------- |
| `npm run dev:api` / `npm run dev:web` | Start API (watch mode) / Vite dev server                |
| `npm test`                            | Unit tests for both apps (Jest for API, Vitest for web) |
| `npm run test:e2e`                    | API end-to-end tests against an in-memory MongoDB       |
| `npm run lint` / `npm run typecheck`  | ESLint / TypeScript across the monorepo                 |
| `npm run build`                       | Production builds of both apps                          |

## API

All routes are prefixed with `/api`. Errors always share one shape:
`{ statusCode, error, message, path, timestamp }`.

| Method | Route           | Auth              | Description                                                                                 |
| ------ | --------------- | ----------------- | ------------------------------------------------------------------------------------------- |
| POST   | `/auth/signup`  | –                 | Create account `{ email, name, password }` → `201` user, sets cookies. `409` if email taken |
| POST   | `/auth/signin`  | –                 | `{ email, password }` → `200` user, sets cookies. Generic `401` on failure                  |
| POST   | `/auth/refresh` | refresh cookie    | Rotates the token pair → `200` user                                                         |
| POST   | `/auth/logout`  | –                 | Revokes the refresh token, clears cookies → `204`                                           |
| GET    | `/users/me`     | **access cookie** | **Protected endpoint**: current user profile                                                |
| GET    | `/health`       | –                 | Liveness + MongoDB connectivity                                                             |

### Validation rules (enforced on both client and server)

- **Email**: valid format; trimmed and lower-cased (so `Jane@X.com` and `jane@x.com` are the same account)
- **Name**: 3–50 characters (trimmed)
- **Password**: 8–128 characters, at least one **letter**, one **number** and one **special character**
  (Unicode-aware: `é` is a letter; whitespace does not count as special)

## Architecture & security decisions

```
apps/
  api/src/
    auth/        controller, service, DTOs, JWT strategy/guard, cookie handling
    users/       Mongoose schema, service, protected /users/me
    health/      terminus health check
    common/      global exception filter, error DTO
    config/      env validation (fails fast at boot), logger config
    app.setup.ts HTTP middleware shared by main.ts and e2e tests
  web/src/
    lib/api.ts          fetch wrapper: typed errors, single-flight token refresh
    features/auth/      AuthProvider/useAuth, Zod schemas, auth API, layout
    pages/ routes/      SignIn, SignUp, Home + Protected/PublicOnly route guards
```

- **Tokens live in httpOnly cookies**, never in `localStorage`, so XSS cannot read them.
  `SameSite=Strict`, `Secure` in production, and the refresh cookie is scoped to `/api/auth`.
- **Short-lived access token (15 min) + refresh token (7 days) with rotation.** Only a SHA-256
  hash of the current refresh token is stored. Replaying an already-rotated token is treated as
  theft and revokes the session.
- **Passwords hashed with argon2id.** The password hash is `select: false` and responses are mapped
  explicitly to a public DTO, so secrets cannot leak by accident.
- **No user enumeration on sign-in.** The error is identical for an unknown email and a wrong
  password, and a dummy hash is verified so response timing stays similar.
- **Rate limiting** on all auth endpoints (10 requests/min per IP, configurable), `helmet` security
  headers, CORS restricted to the web origin, `ValidationPipe` with whitelist + `forbidNonWhitelisted`
  (mass-assignment protection), and a 128-character password cap to prevent hashing DoS.
- **Same-origin deployment.** nginx serves the SPA and proxies `/api`, which keeps cookies
  first-party. The web image runs nginx unprivileged with a strict CSP; the API image runs as a
  non-root user with a healthcheck.
- **Structured logging** (pino) with request IDs; cookies, auth headers and `Set-Cookie` are redacted.
- **Config validated at boot** (Joi): the app refuses to start with missing or weak secrets.

### Known limitations / next steps

- One active refresh token per user: signing in on a second device ends the first device's session
  when its access token expires. Next step: a `sessions` collection (one per device).
- No email verification, password reset or account lockout yet. Rate limiting is in-memory, so it
  should move to a Redis store when running more than one API instance.
- Sign-up reveals whether an email is registered (`409`), a deliberate UX trade-off. The usual
  alternative is "check your inbox" plus email verification.

## Testing

| Layer    | Tool                                     | Covers                                                                                                                                                                    |
| -------- | ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| API unit | Jest                                     | DTO rules (each password rule independently), AuthService (hashing, conflicts, generic 401, rotation and reuse detection, logout), exception filter, env validation       |
| API e2e  | Jest + Supertest + mongodb-memory-server | Full HTTP stack: signup → me → logout → signin → refresh; cookie flags; DB stores only hashes; tampered/forged/swapped tokens; rate limit `429`; CORS; helmet; Swagger    |
| Web      | Vitest + Testing Library                 | Zod schemas, API client (refresh-once, single-flight, errors), real route tree: redirects, session restore, silent refresh, form validation, 409/401/429 handling, logout |

CI (`.github/workflows/ci.yml`) runs lint, typecheck, all tests, builds, a production dependency
audit and the Docker image builds on every push and PR.

## AI usage

See [AI.md](./AI.md).
