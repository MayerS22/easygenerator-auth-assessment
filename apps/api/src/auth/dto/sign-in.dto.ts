import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsEmail, IsNotEmpty, IsString, MaxLength } from 'class-validator';
import { EMAIL_MAX_LENGTH, PASSWORD_MAX_LENGTH } from '../auth.constants';
import { normalizeEmail } from './transforms';

/**
 * Sign-in deliberately does NOT re-apply password strength rules: if the policy
 * changes, existing users must still be able to sign in.
 */
export class SignInDto {
  @ApiProperty({ example: 'jane@example.com' })
  @Transform(normalizeEmail)
  @IsEmail({}, { message: 'Email must be a valid email address' })
  @MaxLength(EMAIL_MAX_LENGTH, { message: 'Email is too long' })
  email: string;

  @ApiProperty({ example: 'S3cure!pass', format: 'password' })
  @IsString({ message: 'Password must be a string' })
  @IsNotEmpty({ message: 'Password is required' })
  @MaxLength(PASSWORD_MAX_LENGTH, { message: 'Password is too long' })
  password: string;
}
