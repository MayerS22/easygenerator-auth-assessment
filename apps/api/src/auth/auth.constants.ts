export const ACCESS_TOKEN_COOKIE = 'access_token';
export const REFRESH_TOKEN_COOKIE = 'refresh_token';
/** Refresh cookie is only sent to auth endpoints, never to the rest of the API. */
export const REFRESH_TOKEN_COOKIE_PATH = '/api/auth';

export const NAME_MIN_LENGTH = 3;
export const NAME_MAX_LENGTH = 50;
export const EMAIL_MAX_LENGTH = 254;
export const PASSWORD_MIN_LENGTH = 8;
/** Upper bound protects the hashing function from very large payloads (DoS). */
export const PASSWORD_MAX_LENGTH = 128;

/**
 * Password composition rules. Unicode-aware so that e.g. "é" counts as a letter.
 * "Special character" = anything that is not a letter, a number or whitespace.
 */
export const PASSWORD_RULES = {
  letter: /\p{L}/u,
  number: /\p{N}/u,
  special: /[^\p{L}\p{N}\s]/u,
} as const;

export const AUTH_ERRORS = {
  invalidCredentials: 'Invalid email or password',
  emailTaken: 'An account with this email already exists',
  invalidSession: 'Session expired. Please sign in again.',
} as const;
