import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { UsersModule } from '../users/users.module';
import { AuthCookiesService } from './auth-cookies.service';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { JwtAccessStrategy } from './strategies/jwt-access.strategy';

@Module({
  imports: [
    UsersModule,
    PassportModule,
    // Secrets/TTLs are passed per call so access and refresh tokens use different keys.
    JwtModule.register({ signOptions: { algorithm: 'HS256' } }),
  ],
  controllers: [AuthController],
  providers: [AuthService, AuthCookiesService, JwtAccessStrategy],
})
export class AuthModule {}
