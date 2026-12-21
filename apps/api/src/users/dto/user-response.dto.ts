import { ApiProperty } from '@nestjs/swagger';
import type { UserDocument } from '../schemas/user.schema';

/** Public representation of a user. Explicit mapping guarantees no secret fields leak. */
export class UserResponseDto {
  @ApiProperty({ example: '665f1c2e8b3e4a0012345678' })
  id: string;

  @ApiProperty({ example: 'jane@example.com' })
  email: string;

  @ApiProperty({ example: 'Jane Doe' })
  name: string;

  @ApiProperty({ example: '2026-01-01T12:00:00.000Z' })
  createdAt: Date;

  static fromDocument(user: UserDocument): UserResponseDto {
    return {
      id: user.id,
      email: user.email,
      name: user.name,
      createdAt: user.createdAt,
    };
  }
}
