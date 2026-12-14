import mongoose, { Document, Schema } from 'mongoose';
import { UserRole } from '../types/express';

export type AccountStatus = 'active' | 'pending' | 'suspended';

export interface IUser extends Document {
  email: string;
  displayName: string;
  role: UserRole;
  organizationId?: string;
  authProvider: 'local' | 'oidc';
  passwordHash?: string;
  status: AccountStatus;
  publicKeyFingerprint?: string;
  createdAt: Date;
  updatedAt: Date;
}

const userSchema = new Schema<IUser>(
  {
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      index: true
    },
    displayName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120
    },
    role: {
      type: String,
      enum: ['holder', 'verifier', 'admin'],
      default: 'holder',
      required: true,
      index: true
    },
    organizationId: {
      type: String,
      trim: true,
      index: true
    },
    authProvider: {
      type: String,
      enum: ['local', 'oidc'],
      default: 'local',
      required: true
    },
    passwordHash: {
      type: String,
      select: false
    },
    status: {
      type: String,
      enum: ['active', 'pending', 'suspended'],
      default: 'pending',
      required: true
    },
    publicKeyFingerprint: {
      type: String,
      trim: true
    }
  },
  {
    timestamps: true,
    versionKey: false
  }
);

export const UserModel = mongoose.model<IUser>('User', userSchema);
