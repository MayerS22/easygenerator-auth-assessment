import { ConflictException, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import * as argon2 from 'argon2';
import type { UserDocument } from '../users/schemas/user.schema';
import { UsersService } from '../users/users.service';
import { AUTH_ERRORS } from './auth.constants';
import { AuthService } from './auth.service';
import { hashToken } from './token-hash';

const env: Record<string, unknown> = {
  JWT_ACCESS_SECRET: 'unit-test-access-secret-0123456789abcdef',
  JWT_REFRESH_SECRET: 'unit-test-refresh-secret-0123456789abcdef',
  JWT_ACCESS_TTL_SECONDS: 900,
  JWT_REFRESH_TTL_SECONDS: 3600,
};

type UsersMock = jest.Mocked<
  Pick<
    UsersService,
    | 'create'
    | 'existsByEmail'
    | 'findByEmailWithPassword'
    | 'findByIdWithRefreshToken'
    | 'setRefreshTokenHash'
  >
>;

const USER_ID = '665f1c2e8b3e4a0012345678';

function fakeUser(overrides: object = {}): UserDocument {
  return {
    id: USER_ID,
    email: 'jane@example.com',
    name: 'Jane',
    passwordHash: '',
    refreshTokenHash: null,
    createdAt: new Date(),
    ...overrides,
  } as unknown as UserDocument;
}

describe('AuthService', () => {
  let service: AuthService;
  let users: UsersMock;
  let jwt: JwtService;

  beforeEach(async () => {
    users = {
      create: jest.fn(),
      existsByEmail: jest.fn().mockResolvedValue(false),
      findByEmailWithPassword: jest.fn(),
      findByIdWithRefreshToken: jest.fn(),
      setRefreshTokenHash: jest.fn().mockResolvedValue(undefined),
    };

    const moduleRef = await Test.createTestingModule({
      providers: [
        AuthService,
        { provide: UsersService, useValue: users },
        { provide: JwtService, useValue: new JwtService({}) },
        { provide: ConfigService, useValue: { get: (key: string) => env[key] } },
      ],
    }).compile();

    service = moduleRef.get(AuthService);
    jwt = moduleRef.get(JwtService);
    await service.onModuleInit();
  });

  describe('signUp', () => {
    const dto = { email: 'jane@example.com', name: 'Jane', password: 'S3cure!pass' };

    it('stores an argon2id hash, never the plain password', async () => {
      users.create.mockImplementation((data) => Promise.resolve(fakeUser(data)));

      await service.signUp(dto);

      const stored = users.create.mock.calls[0][0];
      expect(stored.passwordHash).not.toBe(dto.password);
      expect(stored.passwordHash.startsWith('$argon2id$')).toBe(true);
      await expect(argon2.verify(stored.passwordHash, dto.password)).resolves.toBe(true);
    });

    it('issues signed access/refresh tokens and persists only the refresh token hash', async () => {
      users.create.mockResolvedValue(fakeUser());

      const { tokens } = await service.signUp(dto);

      const access = jwt.verify<{ sub: string }>(tokens.accessToken, {
        secret: env.JWT_ACCESS_SECRET as string,
      });
      expect(access.sub).toBe(USER_ID);
      // Access token must not be accepted as a refresh token (different secrets).
      expect(() => {
        jwt.verify(tokens.accessToken, { secret: env.JWT_REFRESH_SECRET as string });
      }).toThrow();
      expect(users.setRefreshTokenHash).toHaveBeenCalledWith(
        USER_ID,
        hashToken(tokens.refreshToken),
      );
    });

    it('rejects an already registered email with 409', async () => {
      users.existsByEmail.mockResolvedValue(true);
      await expect(service.signUp(dto)).rejects.toThrow(
        new ConflictException(AUTH_ERRORS.emailTaken),
      );
      expect(users.create).not.toHaveBeenCalled();
    });

    it('maps a duplicate-key race condition to 409', async () => {
      users.create.mockRejectedValue(Object.assign(new Error('E11000'), { code: 11000 }));
      await expect(service.signUp(dto)).rejects.toBeInstanceOf(ConflictException);
    });

    it('propagates unexpected persistence errors', async () => {
      users.create.mockRejectedValue(new Error('connection lost'));
      await expect(service.signUp(dto)).rejects.toThrow('connection lost');
    });
  });

  describe('signIn', () => {
    const password = 'S3cure!pass';
    let passwordHash: string;

    beforeAll(async () => {
      passwordHash = await argon2.hash(password);
    });

    it('signs in with valid credentials', async () => {
      users.findByEmailWithPassword.mockResolvedValue(fakeUser({ passwordHash }));
      const result = await service.signIn({ email: 'jane@example.com', password });
      expect(result.user.id).toBe(USER_ID);
      expect(result.tokens.accessToken).toEqual(expect.any(String));
    });

    it('returns the same generic error for a wrong password and an unknown email', async () => {
      users.findByEmailWithPassword.mockResolvedValueOnce(fakeUser({ passwordHash }));
      const wrongPassword = service.signIn({ email: 'jane@example.com', password: 'nope' });
      await expect(wrongPassword).rejects.toThrow(
        new UnauthorizedException(AUTH_ERRORS.invalidCredentials),
      );

      users.findByEmailWithPassword.mockResolvedValueOnce(null);
      const unknownEmail = service.signIn({ email: 'ghost@example.com', password });
      await expect(unknownEmail).rejects.toThrow(
        new UnauthorizedException(AUTH_ERRORS.invalidCredentials),
      );
      expect(users.setRefreshTokenHash).not.toHaveBeenCalled();
    });
  });

  describe('refresh', () => {
    async function issueRefreshToken(): Promise<string> {
      users.create.mockResolvedValue(fakeUser());
      const { tokens } = await service.signUp({
        email: 'jane@example.com',
        name: 'Jane',
        password: 'S3cure!pass',
      });
      users.setRefreshTokenHash.mockClear();
      return tokens.refreshToken;
    }

    it('rotates tokens when the refresh token matches the stored hash', async () => {
      const refreshToken = await issueRefreshToken();
      users.findByIdWithRefreshToken.mockResolvedValue(
        fakeUser({ refreshTokenHash: hashToken(refreshToken) }),
      );

      const { tokens } = await service.refresh(refreshToken);

      expect(tokens.refreshToken).not.toBe(refreshToken);
      expect(users.setRefreshTokenHash).toHaveBeenCalledWith(
        USER_ID,
        hashToken(tokens.refreshToken),
      );
    });

    it('revokes the session when a rotated (reused) token is presented', async () => {
      const refreshToken = await issueRefreshToken();
      users.findByIdWithRefreshToken.mockResolvedValue(
        fakeUser({ refreshTokenHash: hashToken('some-newer-token') }),
      );

      await expect(service.refresh(refreshToken)).rejects.toBeInstanceOf(UnauthorizedException);
      expect(users.setRefreshTokenHash).toHaveBeenCalledWith(USER_ID, null);
    });

    it('rejects when the session was already revoked', async () => {
      const refreshToken = await issueRefreshToken();
      users.findByIdWithRefreshToken.mockResolvedValue(fakeUser({ refreshTokenHash: null }));
      await expect(service.refresh(refreshToken)).rejects.toBeInstanceOf(UnauthorizedException);
    });

    it.each([undefined, '', 'not-a-jwt'])('rejects invalid token %p', async (token) => {
      await expect(service.refresh(token)).rejects.toThrow(
        new UnauthorizedException(AUTH_ERRORS.invalidSession),
      );
    });

    it('rejects an access token used as a refresh token', async () => {
      users.create.mockResolvedValue(fakeUser());
      const { tokens } = await service.signUp({
        email: 'jane@example.com',
        name: 'Jane',
        password: 'S3cure!pass',
      });
      await expect(service.refresh(tokens.accessToken)).rejects.toBeInstanceOf(
        UnauthorizedException,
      );
    });
  });

  describe('logout', () => {
    it('clears the stored refresh token hash', async () => {
      users.create.mockResolvedValue(fakeUser());
      const { tokens } = await service.signUp({
        email: 'jane@example.com',
        name: 'Jane',
        password: 'S3cure!pass',
      });
      users.setRefreshTokenHash.mockClear();

      await service.logout(tokens.refreshToken);
      expect(users.setRefreshTokenHash).toHaveBeenCalledWith(USER_ID, null);
    });

    it.each([undefined, 'garbage'])('is a no-op for token %p', async (token) => {
      await expect(service.logout(token)).resolves.toBeUndefined();
      expect(users.setRefreshTokenHash).not.toHaveBeenCalled();
    });
  });
});
