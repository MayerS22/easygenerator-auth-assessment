import { envValidationSchema } from './env.validation';

const base = {
  MONGODB_URI: 'mongodb://localhost:27017/test',
  JWT_ACCESS_SECRET: 'a'.repeat(32),
  JWT_REFRESH_SECRET: 'b'.repeat(32),
};

describe('envValidationSchema', () => {
  it('applies safe defaults', () => {
    const { value, error } = envValidationSchema.validate(base);
    expect(error).toBeUndefined();
    expect(value).toMatchObject({ PORT: 3000, COOKIE_SECURE: false, JWT_ACCESS_TTL_SECONDS: 900 });
  });

  it('enables secure cookies by default in production', () => {
    const { value } = envValidationSchema.validate({ ...base, NODE_ENV: 'production' });
    expect(value?.COOKIE_SECURE).toBe(true);
  });

  it('rejects short secrets and identical access/refresh secrets', () => {
    expect(
      envValidationSchema.validate({ ...base, JWT_ACCESS_SECRET: 'short' }).error,
    ).toBeDefined();
    expect(
      envValidationSchema.validate({ ...base, JWT_REFRESH_SECRET: base.JWT_ACCESS_SECRET }).error,
    ).toBeDefined();
  });

  it('requires a MongoDB connection string', () => {
    expect(envValidationSchema.validate({ ...base, MONGODB_URI: undefined }).error).toBeDefined();
    expect(envValidationSchema.validate({ ...base, MONGODB_URI: 'http://x' }).error).toBeDefined();
  });
});
