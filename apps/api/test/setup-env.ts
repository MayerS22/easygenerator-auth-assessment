// Runs before each e2e test file, i.e. before AppModule (and its env validation) is imported.
process.env.NODE_ENV = 'test';
process.env.JWT_ACCESS_SECRET = 'e2e-access-secret-0123456789abcdef0123456789';
process.env.JWT_REFRESH_SECRET = 'e2e-refresh-secret-0123456789abcdef012345678';
process.env.JWT_ACCESS_TTL_SECONDS = '900';
process.env.JWT_REFRESH_TTL_SECONDS = '3600';
process.env.COOKIE_SECURE = 'false';
process.env.AUTH_RATE_LIMIT = '1000'; // functional suites; rate-limit.e2e-spec lowers it
process.env.AUTH_RATE_TTL_MS = '60000';
process.env.LOG_LEVEL = 'silent';
process.env.SWAGGER_ENABLED = 'true';
process.env.CORS_ORIGIN = 'http://localhost:5173';
