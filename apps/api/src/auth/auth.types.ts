/** Claims carried by both access and refresh JWTs. */
export interface JwtPayload {
  sub: string;
  email: string;
}

/** What the JWT guard attaches to `request.user`. */
export interface AuthenticatedUser {
  userId: string;
  email: string;
}

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
}
