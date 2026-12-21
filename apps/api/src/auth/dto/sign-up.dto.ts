import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsEmail, IsString, MaxLength, MinLength } from 'class-validator';
import {
  EMAIL_MAX_LENGTH,
  NAME_MAX_LENGTH,
  NAME_MIN_LENGTH,
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
  PASSWORD_RULES,
} from '../auth.constants';
import { MatchesRule } from '../validators/matches-rule.decorator';
import { normalizeEmail, trim } from './transforms';

export class SignUpDto {
  @ApiProperty({ example: 'jane@example.com', maxLength: EMAIL_MAX_LENGTH })
  @Transform(normalizeEmail)
  @IsEmail({}, { message: 'Email must be a valid email address' })
  @MaxLength(EMAIL_MAX_LENGTH, { message: 'Email is too long' })
  email: string;

  @ApiProperty({ example: 'Jane Doe', minLength: NAME_MIN_LENGTH, maxLength: NAME_MAX_LENGTH })
  @Transform(trim)
  @IsString({ message: 'Name must be a string' })
  @MinLength(NAME_MIN_LENGTH, {
    message: `Name must be at least ${NAME_MIN_LENGTH} characters long`,
  })
  @MaxLength(NAME_MAX_LENGTH, {
    message: `Name must be at most ${NAME_MAX_LENGTH} characters long`,
  })
  name: string;

  @ApiProperty({
    example: 'S3cure!pass',
    format: 'password',
    minLength: PASSWORD_MIN_LENGTH,
    maxLength: PASSWORD_MAX_LENGTH,
    description:
      'At least 8 characters, including one letter, one number and one special character.',
  })
  @IsString({ message: 'Password must be a string' })
  @MinLength(PASSWORD_MIN_LENGTH, {
    message: `Password must be at least ${PASSWORD_MIN_LENGTH} characters long`,
  })
  @MaxLength(PASSWORD_MAX_LENGTH, {
    message: `Password must be at most ${PASSWORD_MAX_LENGTH} characters long`,
  })
  @MatchesRule('passwordLetter', PASSWORD_RULES.letter, 'Password must contain at least one letter')
  @MatchesRule('passwordNumber', PASSWORD_RULES.number, 'Password must contain at least one number')
  @MatchesRule(
    'passwordSpecial',
    PASSWORD_RULES.special,
    'Password must contain at least one special character',
  )
  password: string;
}
