import {
  ConflictException,
  Injectable,
  Logger,
  OnModuleInit,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import * as argon2 from 'argon2';
import { randomUUID } from 'node:crypto';
import { isDuplicateKeyError } from '../common/filters/all-exceptions.filter';
import type { EnvironmentVariables } from '../config/env.validation';
import type { UserDocument } from '../users/schemas/user.schema';
import { UsersService } from '../users/users.service';
import { AUTH_ERRORS } from './auth.constants';
import type { AuthTokens, JwtPayload } from './auth.types';
import type { SignInDto } from './dto/sign-in.dto';
import type { SignUpDto } from './dto/sign-up.dto';
import { hashToken, safeEqual } from './token-hash';

export interface AuthResult {
  user: UserDocument;
  tokens: AuthTokens;
}

@Injectable()
export class AuthService implements OnModuleInit {
  private readonly logger = new Logger(AuthService.name);
  /** Used to keep sign-in timing constant when the email is unknown (prevents user enumeration). */
  private dummyPasswordHash: string;

  constructor(
    private readonly usersService: UsersService,
    private readonly jwtService: JwtService,
    private readonly config: ConfigService<EnvironmentVariables, true>,
  ) {}

  async onModuleInit(): Promise<void> {
    this.dummyPasswordHash = await argon2.hash(randomUUID());
  }

  async signUp(dto: SignUpDto): Promise<AuthResult> {
    if (await this.usersService.existsByEmail(dto.email)) {
      throw new ConflictException(AUTH_ERRORS.emailTaken);
    }

    const passwordHash = await argon2.hash(dto.password, { type: argon2.argon2id });

    let user: UserDocument;
    try {
      user = await this.usersService.create({ email: dto.email, name: dto.name, passwordHash });
    } catch (error) {
      // Two concurrent sign-ups can both pass the existence check; the unique index decides.
      if (isDuplicateKeyError(error)) throw new ConflictException(AUTH_ERRORS.emailTaken);
      throw error;
    }

    this.logger.log({ userId: user.id }, 'User signed up');
    return { user, tokens: await this.issueTokens(user) };
  }

  async signIn(dto: SignInDto): Promise<AuthResult> {
    const user = await this.usersService.findByEmailWithPassword(dto.email);
    const passwordMatches = await argon2.verify(
      user?.passwordHash ?? this.dummyPasswordHash,
      dto.password,
    );

    if (!user || !passwordMatches) {
      this.logger.warn('Failed sign-in attempt');
      throw new UnauthorizedException(AUTH_ERRORS.invalidCredentials);
    }

    this.logger.log({ userId: user.id }, 'User signed in');
    return { user, tokens: await this.issueTokens(user) };
  }

  /**
   * Refresh-token rotation: every refresh issues a new pair and invalidates the old
   * refresh token. Presenting an already-rotated token is treated as theft and
   * revokes the session entirely.
   */
  async refresh(refreshToken: string | undefined): Promise<AuthResult> {
    const payload = await this.verifyRefreshToken(refreshToken);
    const user = await this.usersService.findByIdWithRefreshToken(payload.sub);

    if (!user?.refreshTokenHash) {
      throw new UnauthorizedException(AUTH_ERRORS.invalidSession);
    }

    if (!safeEqual(user.refreshTokenHash, hashToken(refreshToken as string))) {
      this.logger.warn({ userId: user.id }, 'Refresh token reuse detected; revoking session');
      await this.usersService.setRefreshTokenHash(user.id, null);
      throw new UnauthorizedException(AUTH_ERRORS.invalidSession);
    }

    return { user, tokens: await this.issueTokens(user) };
  }

  /** Revokes the session bound to the given refresh token. Never throws. */
  async logout(refreshToken: string | undefined): Promise<void> {
    if (!refreshToken) return;
    try {
      const payload = await this.verifyRefreshToken(refreshToken);
      await this.usersService.setRefreshTokenHash(payload.sub, null);
    } catch {
      // Token already invalid or expired: nothing to revoke.
    }
  }

  private async verifyRefreshToken(token: string | undefined): Promise<JwtPayload> {
    if (!token) throw new UnauthorizedException(AUTH_ERRORS.invalidSession);
    try {
      return await this.jwtService.verifyAsync<JwtPayload>(token, {
        secret: this.config.get('JWT_REFRESH_SECRET', { infer: true }),
        algorithms: ['HS256'],
      });
    } catch {
      throw new UnauthorizedException(AUTH_ERRORS.invalidSession);
    }
  }

  private async issueTokens(user: UserDocument): Promise<AuthTokens> {
    const payload: JwtPayload = { sub: user.id, email: user.email };

    const [accessToken, refreshToken] = await Promise.all([
      this.jwtService.signAsync(payload, {
        secret: this.config.get('JWT_ACCESS_SECRET', { infer: true }),
        expiresIn: this.config.get('JWT_ACCESS_TTL_SECONDS', { infer: true }),
      }),
      // jti makes every refresh token unique, even when issued within the same second.
      this.jwtService.signAsync(
        { ...payload, jti: randomUUID() },
        {
          secret: this.config.get('JWT_REFRESH_SECRET', { infer: true }),
          expiresIn: this.config.get('JWT_REFRESH_TTL_SECONDS', { infer: true }),
        },
      ),
    ]);

    await this.usersService.setRefreshTokenHash(user.id, hashToken(refreshToken));
    return { accessToken, refreshToken };
  }
}
