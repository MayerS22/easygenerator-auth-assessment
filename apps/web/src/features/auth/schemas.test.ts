import { describe, expect, it } from 'vitest';
import { signInSchema, signUpSchema } from './schemas';

const valid = { email: 'jane@example.com', name: 'Jane', password: 'S3cure!pass' };

const messagesFor = (input: Record<string, unknown>) => {
  const result = signUpSchema.safeParse(input);
  return result.success ? [] : result.error.issues.map((issue) => issue.message);
};

describe('signUpSchema (mirrors API rules)', () => {
  it('accepts a valid payload and normalizes it', () => {
    const result = signUpSchema.parse({ ...valid, email: ' Jane@Example.COM ', name: '  Jane ' });
    expect(result).toEqual({ email: 'jane@example.com', name: 'Jane', password: 'S3cure!pass' });
  });

  it.each([
    ['too short', 'Ab1!xyz', 'Password must be at least 8 characters long'],
    ['no letter', '12345678!', 'Password must contain at least one letter'],
    ['no number', 'abcdefgh!', 'Password must contain at least one number'],
    ['no special character', 'abcd1234', 'Password must contain at least one special character'],
    [
      'whitespace only as special',
      'abcd 1234',
      'Password must contain at least one special character',
    ],
  ])('rejects a password that is %s', (_case, password, message) => {
    expect(messagesFor({ ...valid, password })).toContain(message);
  });

  it('accepts unicode letters and symbols', () => {
    expect(messagesFor({ ...valid, password: 'Pässwört1€' })).toEqual([]);
  });

  it.each(['ab', '  ab  '])('rejects name %p', (name) => {
    expect(messagesFor({ ...valid, name })).toContain('Name must be at least 3 characters long');
  });

  it.each(['plainaddress', '@example.com', 'jane@', 'jane example@x.com'])(
    'rejects invalid email %p',
    (email) => {
      expect(messagesFor({ ...valid, email })).toContain('Enter a valid email address');
    },
  );

  it('requires an email', () => {
    expect(messagesFor({ ...valid, email: '   ' })).toContain('Email is required');
  });
});

describe('signInSchema', () => {
  it('does not enforce password strength on sign in', () => {
    expect(signInSchema.safeParse({ email: 'jane@example.com', password: 'x' }).success).toBe(true);
  });

  it('requires a password', () => {
    const result = signInSchema.safeParse({ email: 'jane@example.com', password: '' });
    expect(result.success).toBe(false);
  });
});
