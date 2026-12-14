import { NextFunction, Request, Response } from 'express';
import { AppError } from './errorHandler';
import { UserRole } from '../types/express';

/**
 * Authentication-ready middleware (Phase 1 scaffold).
 * Fail-closed by design:
 *  - Missing/malformed Bearer token -> 401 Unauthorized
 *  - Valid Bearer header present -> 501 Not Implemented until JWT/OIDC
 *    verification is wired in Phase 2 (never fakes authenticated sessions).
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

  next(
    new AppError(
      501,
      'AUTH_PROVIDER_NOT_CONFIGURED',
      'Authentication middleware is scaffolded, but JWT/OIDC token verification is not yet implemented in Phase 1.'
    )
  );
}

/**
 * Role-based access control guard prepared for authenticated routes.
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
