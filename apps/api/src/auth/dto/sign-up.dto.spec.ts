import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { SignInDto } from './sign-in.dto';
import { SignUpDto } from './sign-up.dto';

const valid = { email: 'jane@example.com', name: 'Jane', password: 'S3cure!pass' };

async function errorsFor(input: Record<string, unknown>): Promise<string[]> {
  const dto = plainToInstance(SignUpDto, input);
  const errors = await validate(dto, { whitelist: true, forbidNonWhitelisted: true });
  return errors.flatMap((e) => Object.values(e.constraints ?? {}));
}

describe('SignUpDto', () => {
  it('accepts a valid payload', async () => {
    await expect(errorsFor(valid)).resolves.toEqual([]);
  });

  it('normalizes the email (trim + lowercase) and trims the name', () => {
    const dto = plainToInstance(SignUpDto, {
      ...valid,
      email: '  Jane@Example.COM ',
      name: '  Jane  ',
    });
    expect(dto.email).toBe('jane@example.com');
    expect(dto.name).toBe('Jane');
  });

  it.each([
    ['too short', 'Ab1!xyz', 'Password must be at least 8 characters long'],
    ['no letter', '12345678!', 'Password must contain at least one letter'],
    ['no number', 'abcdefgh!', 'Password must contain at least one number'],
    ['no special character', 'abcd1234', 'Password must contain at least one special character'],
    [
      'whitespace is not a special character',
      'abcd 1234',
      'Password must contain at least one special character',
    ],
  ])('rejects a password that is %s', async (_case, password, message) => {
    await expect(errorsFor({ ...valid, password })).resolves.toContain(message);
  });

  it('reports every failing password rule at once', async () => {
    const errors = await errorsFor({ ...valid, password: 'abc' });
    expect(errors).toEqual(
      expect.arrayContaining([
        'Password must be at least 8 characters long',
        'Password must contain at least one number',
        'Password must contain at least one special character',
      ]),
    );
  });

  it('accepts unicode letters and symbols', async () => {
    await expect(errorsFor({ ...valid, password: 'Pässwört1€' })).resolves.toEqual([]);
  });

  it('rejects overly long passwords (hashing DoS protection)', async () => {
    const password = `${'a'.repeat(126)}1!x`;
    await expect(errorsFor({ ...valid, password })).resolves.toContain(
      'Password must be at most 128 characters long',
    );
  });

  it.each(['ab', '  ab  ', ''])('rejects name %p (under 3 chars after trim)', async (name) => {
    await expect(errorsFor({ ...valid, name })).resolves.toContain(
      'Name must be at least 3 characters long',
    );
  });

  it.each(['plainaddress', 'a@b', '@example.com', 'jane@', 'jane example@x.com'])(
    'rejects invalid email %p',
    async (email) => {
      await expect(errorsFor({ ...valid, email })).resolves.toContain(
        'Email must be a valid email address',
      );
    },
  );

  it('rejects missing fields and non-string values', async () => {
    const errors = await errorsFor({ email: 123, name: null });
    expect(errors).toEqual(
      expect.arrayContaining([
        'Email must be a valid email address',
        'Name must be a string',
        'Password must be a string',
      ]),
    );
  });

  it('rejects unknown properties (mass-assignment protection)', async () => {
    const errors = await errorsFor({ ...valid, role: 'admin' });
    expect(errors).toContain('property role should not exist');
  });
});

describe('SignInDto', () => {
  const signInErrors = async (input: Record<string, unknown>) =>
    (await validate(plainToInstance(SignInDto, input))).flatMap((e) =>
      Object.values(e.constraints ?? {}),
    );

  it('does not re-apply password strength rules', async () => {
    await expect(signInErrors({ email: 'jane@example.com', password: 'weak' })).resolves.toEqual(
      [],
    );
  });

  it('requires email and password', async () => {
    const errors = await signInErrors({ email: 'nope', password: '' });
    expect(errors).toEqual(
      expect.arrayContaining(['Email must be a valid email address', 'Password is required']),
    );
  });
});
