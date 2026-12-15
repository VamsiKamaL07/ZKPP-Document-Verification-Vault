import { createHmac, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import mongoose from 'mongoose';
import { env } from '../config/env';
import { AppError } from '../middleware/errorHandler';
import { UserModel } from '../models/User';
import { AuthenticatedUser, UserRole } from '../types/express';

let ephemeralDevSecret: Buffer | null = null;

function getJwtSigningKey(): Buffer {
  if (env.JWT_SECRET && env.JWT_SECRET.length >= 32) {
    return Buffer.from(env.JWT_SECRET, 'utf8');
  }
  if (env.NODE_ENV === 'production') {
    throw new AppError(
      500,
      'JWT_SECRET_MISSING',
      'JWT_SECRET (>=32 chars) must be configured in production.'
    );
  }
  if (!ephemeralDevSecret) {
    ephemeralDevSecret = randomBytes(32);
  }
  return ephemeralDevSecret;
}

function base64UrlEncode(input: Buffer | string): string {
  const buf = typeof input === 'string' ? Buffer.from(input, 'utf8') : input;
  return buf.toString('base64url');
}

function base64UrlDecode(input: string): string {
  return Buffer.from(input, 'base64url').toString('utf8');
}

export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString('hex');
  const derived = scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) {
    return false;
  }
  const [salt, expectedHex] = parts;
  const derivedBuf = scryptSync(password, salt, 64);
  const expectedBuf = Buffer.from(expectedHex, 'hex');
  if (derivedBuf.length !== expectedBuf.length) {
    return false;
  }
  return timingSafeEqual(derivedBuf, expectedBuf);
}

interface JwtPayload extends AuthenticatedUser {
  iss: string;
  aud: string;
  iat: number;
  exp: number;
}

export function signAccessToken(user: AuthenticatedUser): string {
  const nowSeconds = Math.floor(Date.now() / 1000);
  const header = base64UrlEncode(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const payload = base64UrlEncode(
    JSON.stringify({
      userId: user.userId,
      email: user.email,
      role: user.role,
      organizationId: user.organizationId,
      iss: env.JWT_ISSUER,
      aud: env.JWT_AUDIENCE,
      iat: nowSeconds,
      exp: nowSeconds + env.JWT_EXPIRES_IN_SECONDS
    } satisfies JwtPayload)
  );

  const signingInput = `${header}.${payload}`;
  const signature = createHmac('sha256', getJwtSigningKey())
    .update(signingInput)
    .digest('base64url');

  return `${signingInput}.${signature}`;
}

export function verifyAccessToken(token: string): AuthenticatedUser {
  const segments = token.split('.');
  if (segments.length !== 3) {
    throw new AppError(401, 'INVALID_TOKEN', 'Malformed JWT token structure');
  }

  const [headerSegment, payloadSegment, signatureSegment] = segments;
  const signingInput = `${headerSegment}.${payloadSegment}`;
  const expectedSig = createHmac('sha256', getJwtSigningKey())
    .update(signingInput)
    .digest();

  let actualSig: Buffer;
  try {
    actualSig = Buffer.from(signatureSegment, 'base64url');
  } catch {
    throw new AppError(401, 'INVALID_TOKEN', 'Invalid JWT signature encoding');
  }

  if (actualSig.length !== expectedSig.length || !timingSafeEqual(actualSig, expectedSig)) {
    throw new AppError(401, 'INVALID_TOKEN', 'Invalid JWT signature');
  }

  let payload: JwtPayload;
  try {
    payload = JSON.parse(base64UrlDecode(payloadSegment)) as JwtPayload;
  } catch {
    throw new AppError(401, 'INVALID_TOKEN', 'Malformed JWT payload');
  }

  const nowSeconds = Math.floor(Date.now() / 1000);
  if (typeof payload.exp !== 'number' || payload.exp <= nowSeconds) {
    throw new AppError(401, 'TOKEN_EXPIRED', 'Access token has expired');
  }
  if (payload.iss !== env.JWT_ISSUER || payload.aud !== env.JWT_AUDIENCE) {
    throw new AppError(401, 'INVALID_TOKEN', 'JWT issuer or audience mismatch');
  }
  if (!payload.userId || !payload.email || !payload.role) {
    throw new AppError(401, 'INVALID_TOKEN', 'JWT claims incomplete');
  }

  return {
    userId: payload.userId,
    email: payload.email,
    role: payload.role,
    organizationId: payload.organizationId
  };
}

function assertDbConnected(): void {
  if (mongoose.connection.readyState !== 1) {
    throw new AppError(503, 'DATABASE_UNAVAILABLE', 'MongoDB connection is required for user persistence');
  }
}

export async function registerUser(input: {
  displayName: string;
  email: string;
  password: string;
  role: UserRole;
  organizationId?: string;
}) {
  assertDbConnected();

  const normalizedEmail = input.email.trim().toLowerCase();
  const existing = await UserModel.findOne({ email: normalizedEmail }).lean();
  if (existing) {
    throw new AppError(409, 'EMAIL_ALREADY_REGISTERED', 'An account with this email already exists');
  }

  const created = await UserModel.create({
    displayName: input.displayName.trim(),
    email: normalizedEmail,
    role: input.role,
    organizationId: input.organizationId?.trim() || undefined,
    authProvider: 'local',
    passwordHash: hashPassword(input.password),
    status: 'active'
  });

  const userProfile = {
    id: String(created._id),
    userId: String(created._id),
    displayName: created.displayName,
    email: created.email,
    role: created.role,
    organizationId: created.organizationId,
    accountStatus: created.status,
    authMode: 'backend_jwt' as const,
    createdAt: created.createdAt.toISOString()
  };

  const accessToken = signAccessToken({
    userId: userProfile.userId,
    email: userProfile.email,
    role: userProfile.role,
    organizationId: userProfile.organizationId
  });

  return { user: userProfile, accessToken };
}

export async function loginUser(input: { email: string; password: string }) {
  assertDbConnected();

  const normalizedEmail = input.email.trim().toLowerCase();
  const userDoc = await UserModel.findOne({ email: normalizedEmail }).select('+passwordHash');

  if (!userDoc || !userDoc.passwordHash || !verifyPassword(input.password, userDoc.passwordHash)) {
    throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email or password');
  }

  if (userDoc.status === 'suspended') {
    throw new AppError(403, 'ACCOUNT_SUSPENDED', 'This account has been suspended');
  }

  const userProfile = {
    id: String(userDoc._id),
    userId: String(userDoc._id),
    displayName: userDoc.displayName,
    email: userDoc.email,
    role: userDoc.role,
    organizationId: userDoc.organizationId,
    accountStatus: userDoc.status,
    authMode: 'backend_jwt' as const,
    createdAt: userDoc.createdAt.toISOString()
  };

  const accessToken = signAccessToken({
    userId: userProfile.userId,
    email: userProfile.email,
    role: userProfile.role,
    organizationId: userProfile.organizationId
  });

  return { user: userProfile, accessToken };
}

export function getAuthArchitectureStatus() {
  return {
    status: 'active_jwt_hs256' as const,
    supportedRoles: ['holder', 'verifier', 'admin'] as const,
    tokenScheme: 'Bearer JWT (HS256 + scrypt password hashing)',
    issuer: env.JWT_ISSUER,
    audience: env.JWT_AUDIENCE,
    jwtSecretConfigured: Boolean(env.JWT_SECRET && env.JWT_SECRET.length >= 32),
    notes:
      'Bearer JWT verification and role-based access control are active. Set a persistent JWT_SECRET (>=32 chars) in .env for multi-instance or production deployments.'
  };
}
