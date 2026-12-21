import { createHash, timingSafeEqual } from 'node:crypto';

/**
 * Refresh tokens are long, random, signed JWTs, so a fast SHA-256 is sufficient
 * (unlike passwords, they cannot be brute-forced from a dictionary).
 */
export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

export function safeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  return bufA.length === bufB.length && timingSafeEqual(bufA, bufB);
}
