# AI usage

I used **Claude Code** (Claude Opus, agentic mode in the terminal) as a pair programmer for
the whole task. My workflow:

1. **Research first.** Before any planning or code, I used AI as a research assistant to compare
   the main ways to build authentication and their trade-offs (see the next section).
2. **Plan second, code third.** I pasted the assessment brief and asked for a plan in _plan mode_
   (no code allowed). I then made the key decisions myself instead of accepting defaults:
   React over Vue, **httpOnly-cookie JWTs** over bearer tokens in `localStorage`, Docker Compose
   for MongoDB, and a hard rule that **nothing gets pushed until the whole verification checklist
   passes**.
3. **Generate in vertical slices, verify each slice before moving on:** API (typecheck, then unit
   tests, then e2e tests, then a real boot against Mongo), then web (tests, lint, build), then
   Docker, then a real browser run.
4. **Own the output.** Every generated file was reviewed, and several things were corrected (see
   below).

## Research phase: choosing the auth approach

I asked the AI to lay out the realistic options for each decision, with their pros, cons and
attack surface, and checked its claims against the OWASP Cheat Sheets (Authentication, Session
Management, Password Storage, JWT) and the OAuth 2.0 Security Best Current Practice (RFC 9700).
The AI produced the comparisons; I made the calls.

**1. Session model**

| Option                                                    | Pros                                                                                          | Cons                                                  | Decision                                                                    |
| --------------------------------------------------------- | --------------------------------------------------------------------------------------------- | ----------------------------------------------------- | --------------------------------------------------------------------------- |
| Server-side sessions (session ID cookie + session store)  | Easy revocation, tiny cookie                                                                  | Needs a shared store (Redis) to scale, a stateful API | Rejected: extra infrastructure for this scope                               |
| JWT bearer token in `localStorage`                        | Simple, popular in tutorials                                                                  | Any XSS can steal the token; no real logout           | **Rejected:** the most common insecure pattern                              |
| JWT access token in memory + refresh token in a cookie    | XSS can't persist the token                                                                   | More moving parts; a reload needs a refresh call      | Considered                                                                  |
| **JWT access + refresh tokens, both in httpOnly cookies** | JS can never read the tokens; stateless access checks; revocation via the stored refresh hash | Needs CSRF protection                                 | **Chosen**, with `SameSite=Strict`, JSON-only endpoints and restricted CORS |

**2. Build vs. buy**

| Option                                                  | Notes                                                                                          | Decision                                                                                |
| ------------------------------------------------------- | ---------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| Managed identity (Auth0, Clerk, Firebase Auth, Cognito) | Usually the right answer in production: MFA, password reset and breach detection come for free | Rejected only because the task explicitly asks for NestJS endpoints and MongoDB storage |
| OAuth 2.0 / OIDC social login                           | Great UX; no passwords to store                                                                | Out of scope (email/password required); noted as a next step                            |
| **Own email + password module (Passport JWT strategy)** | Full control; shows the security fundamentals                                                  | **Chosen**, as the brief requires                                                       |

**3. Password hashing**

| Option          | Notes                                                                | Decision                                                          |
| --------------- | -------------------------------------------------------------------- | ----------------------------------------------------------------- |
| bcrypt          | Battle-tested, but truncates input at 72 bytes and isn't memory-hard | Acceptable fallback                                               |
| scrypt / PBKDF2 | Built into Node; PBKDF2 is weak against GPUs                         | Not chosen                                                        |
| **argon2id**    | OWASP's first recommendation; memory-hard, resistant to GPU attacks  | **Chosen**, with a 128-character input cap to prevent hashing DoS |

**4. Refresh token strategy.** The research covered long-lived tokens with no rotation (simple, but
a stolen token works until it expires), rotation only, and **rotation with reuse detection**
(RFC 9700). I chose the last: if an old refresh token is replayed, the session is revoked. It
also showed that refresh tokens don't need a slow password hash (SHA-256 is enough for long,
random values).

**5. Other points the research raised that went into the plan:**

- Sign-in must not reveal whether an email exists: a generic message plus a dummy hash
  verification to keep response timing similar.
- Rate-limit the auth endpoints against brute force.
- Validate on both client and server, with the server as the source of truth.
- Normalize emails (trim + lowercase) so `Jane@x.com` and `jane@x.com` can't become two accounts.
- Serve the SPA and API from the same origin through a reverse proxy, so cookies stay first-party.

**How I used AI in research, and where I didn't trust it blindly.** The AI was good at producing
structured comparisons quickly. But I cross-checked security claims against OWASP and the RFC
rather than taking them as given, and I treated "industry standard" answers as defaults to
question, not conclusions. For example, the AI's first plan used `SameSite=Lax`, and I moved to
`Strict` (see the decisions section below).

## What was AI-assisted

| Area                                           | AI role                        | My role                                                                                      |
| ---------------------------------------------- | ------------------------------ | -------------------------------------------------------------------------------------------- |
| Monorepo, Nest/Vite config, ESLint, Docker, CI | Generated almost entirely      | Chose the structure; checked it against the official NestJS 12 starter                       |
| DTOs, validation, Zod schemas                  | Generated                      | Specified the rules and the client/server parity; reviewed edge cases (Unicode, whitespace)  |
| Auth service (hashing, tokens, rotation)       | Generated from a detailed spec | Specified the security model: cookie flags, rotation + reuse detection, enumeration safety   |
| React UI and forms                             | Generated                      | Design direction, UX states (pending, server errors, live password checklist)                |
| Tests                                          | Generated                      | Defined _what_ must be proven; checked that the tests can actually fail (see "Verification") |
| README / this file                             | Drafted by AI                  | Reviewed and edited                                                                          |

## Prompts and approaches that worked well

- **Constraints instead of "build me auth".** For example: _"Tokens only in httpOnly cookies;
  access 15 min, refresh 7 days with rotation; store only a hash of the refresh token; replaying
  a rotated token must revoke the session; sign-in must not reveal whether an email exists."_
  Precise constraints gave precise code.
- **"Check what the installed version actually expects before writing code."** The installed
  packages were newer than the model's defaults (NestJS 12, TypeScript 6, React Router 8,
  Zod 4). Asking it to read the installed `@nestjs/schematics` template and the packages' type
  definitions avoided a lot of guesswork.
- **A toolchain smoke test before the real code.** A 10-line Nest module with one spec, built and
  run, proved Jest + ESM-only Nest + argon2 worked before ~50 files depended on it.
- **"Make the test fail on purpose."** After the cookie tests passed, I had it weaken the cookie
  flags (`httpOnly: false`, `SameSite=Lax`) and rerun. The suite went red, which proved the tests
  really guard the behaviour, and then the change was reverted.
- **A real browser instead of trusting unit tests.** A Playwright run against the Docker stack
  exercised the actual nginx + API + Mongo path: sign up, reload, silent refresh after deleting the
  access cookie, logout, wrong password, duplicate email, mobile layout, and `document.cookie`
  being empty.

## What had to be corrected or reworked

1. **NestJS 12 is ESM-only.** The model's default mental model was NestJS 10/11 (CommonJS + Jest).
   It surfaced when inspecting package metadata. The fix was to follow the official v12 template
   (CommonJS app, `module: nodenext`, Jest run with `--experimental-vm-modules`).
2. **`@nestjs/config` v12 moved to Standard Schema.** `validationOptions: { abortEarly: false }`
   no longer type-checked; it now goes under `libraryOptions`. Found by the type checker and fixed
   after reading the library's `.d.ts` and source.
3. **Several `@Matches()` on one property silently swallow messages.** class-validator keys errors
   by constraint name, so with three `@Matches` rules only one message survived. I replaced them
   with a small `@MatchesRule()` decorator that gives each rule a unique name. A test asserts that
   all failing rules are reported together.
4. **A type alias that would have broken dependency injection.** An `AppConfigService` _type alias_
   was generated for convenience. Decorator metadata would have emitted it as `Object`, so Nest DI
   would fail at runtime. It was removed in favour of injecting `ConfigService<Env, true>` directly.
5. **The rate-limit e2e test broke the rest of the suite.** With a limit of 5, the functional e2e
   tests started getting `429`s (9 failures on the first run). The rate-limit test moved to its own
   file with its own env (limit 3), and the functional suites run with a high limit.
6. **Error body said `"UNAUTHORIZED"`** (an enum key) instead of `"Unauthorized"`. This showed up
   only when curling the real Docker stack. The fix uses Node's `STATUS_CODES` for reason phrases,
   and an e2e assertion was added.
7. **Lint caught redundant `as string` casts** on Mongoose `id` (typed as `string` in Mongoose 9)
   and an unsafe `any` return in a test. Both fixed.
8. **An `npm install` that silently didn't register the frontend dependencies.** This was caught
   by checking `package.json` afterwards instead of trusting the "0 vulnerabilities" output.

## Decisions I made differently from the AI's first suggestion

- **`SameSite=Strict` instead of `Lax`.** The first plan said `Lax`. Because the SPA and the API
  are same-origin (Vite proxy in dev, nginx in Docker), `Strict` costs nothing and is a stronger
  CSRF defence.
- **SHA-256 for refresh tokens, argon2id for passwords.** The model first suggested hashing
  refresh tokens with the password hasher. Refresh tokens are long random signed JWTs, so a slow
  KDF adds latency without adding security.
- **A `jti` claim in refresh tokens.** Two refresh tokens issued in the same second for the same
  user would otherwise be byte-identical, which would quietly break rotation and reuse detection.
- **Sign-in does not re-apply the password-strength rules**, so a future policy change can't lock
  existing users out.
- **A single-flight refresh in the frontend.** Concurrent `401`s share one `/auth/refresh` call.
  Otherwise two parallel refreshes would trip the server's reuse detection and log the user out.
- **Accepted trade-offs, documented in the README instead of over-engineering:** one active
  session per user, and a `409` on sign-up that reveals registered emails.
