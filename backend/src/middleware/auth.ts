import { NextFunction, Request, Response } from 'express';
import { verifyAccessToken } from '../services/authService';
import { AppError } from './errorHandler';
import { UserRole } from '../types/express';

/**
 * Verifies Bearer JWT authorization headers fail-closed and populates `req.user`.
 */
export function authenticate(req: Request, _res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    next(
      new AppError(
        401,
        'UNAUTHORIZED',
        'Missing or malformed Authorization Bearer header'
      )
    );
    return;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    next(new AppError(401, 'UNAUTHORIZED', 'Empty Bearer token'));
    return;
  }

  try {
    req.user = verifyAccessToken(token);
    next();
  } catch (error) {
    next(error);
  }
}

/**
 * Optional authentication: populates `req.user` when a valid Bearer token is present,
 * or leaves `req.user` undefined for unauthenticated public routes while rejecting malformed tokens.
 */
export function optionalAuthenticate(req: Request, _res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;
  if (!authHeader) {
    next();
    return;
  }
  authenticate(req, _res, next);
}

/**
 * Role-based access control guard enforced on the backend for sensitive workflows.
 */
export function requireRole(...allowedRoles: UserRole[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      next(new AppError(401, 'UNAUTHORIZED', 'Authentication context required'));
      return;
    }

    if (!allowedRoles.includes(req.user.role)) {
      next(
        new AppError(
          403,
          'FORBIDDEN',
          `Role "${req.user.role}" does not have permission to access this resource`
        )
      );
      return;
    }

    next();
  };
}
