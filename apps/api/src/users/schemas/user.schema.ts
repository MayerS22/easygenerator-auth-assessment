import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

@Schema({ timestamps: true, versionKey: false })
export class User {
  @Prop({ required: true, unique: true, lowercase: true, trim: true, maxlength: 254 })
  email: string;

  @Prop({ required: true, trim: true, minlength: 3, maxlength: 50 })
  name: string;

  /** argon2id hash. Never selected unless explicitly requested. */
  @Prop({ required: true, select: false })
  passwordHash: string;

  /** SHA-256 of the currently valid refresh token (enables rotation and revocation). */
  @Prop({ type: String, select: false, default: null })
  refreshTokenHash: string | null;

  createdAt: Date;
  updatedAt: Date;
}

export type UserDocument = HydratedDocument<User>;

export const UserSchema = SchemaFactory.createForClass(User);
