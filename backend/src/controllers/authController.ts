import { NextFunction, Request, Response } from 'express';
import {
  getAuthArchitectureStatus,
  loginUser,
  registerUser
} from '../services/authService';
import { appendAuditRecordIfDbReady } from '../services/auditService';

export function getAuthStatus(_req: Request, res: Response): void {
  res.status(200).json({
    success: true,
    data: getAuthArchitectureStatus()
  });
}

export function getCurrentUser(req: Request, res: Response): void {
  res.status(200).json({
    success: true,
    data: {
      user: req.user ?? null
    }
  });
}

export async function register(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const result = await registerUser(req.body);
    await appendAuditRecordIfDbReady({
      eventType: 'USER_REGISTERED',
      actorId: result.user.userId,
      actorRole: result.user.role,
      resourceType: 'User',
      resourceId: result.user.userId,
      metadata: {
        role: result.user.role,
        organizationId: result.user.organizationId ?? null
      }
    });
    res.status(201).json({
      success: true,
      data: result
    });
  } catch (error) {
    next(error);
  }
}

export async function login(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const result = await loginUser(req.body);
    await appendAuditRecordIfDbReady({
      eventType: 'USER_LOGIN',
      actorId: result.user.userId,
      actorRole: result.user.role,
      resourceType: 'User',
      resourceId: result.user.userId,
      metadata: {
        role: result.user.role
      }
    });
    res.status(200).json({
      success: true,
      data: result
    });
  } catch (error) {
    next(error);
  }
}
