import { NextFunction, Request, Response } from 'express';
import { AccountStatus } from '../models/User';
import { VerificationStatus } from '../models/VerificationRequest';
import {
  getAdminDashboardOverview,
  listAdminUsers,
  listAdminVerificationLogs,
  updateAdminUserRoleOrStatus
} from '../services/adminService';
import { UserRole } from '../types/express';

export async function getAdminOverviewHandler(
  _req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const overview = await getAdminDashboardOverview();
    res.status(200).json({
      success: true,
      data: overview
    });
  } catch (error) {
    next(error);
  }
}

export async function getAdminVerificationLogsHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const status =
      typeof req.query.status === 'string' && req.query.status.trim()
        ? (req.query.status.trim() as VerificationStatus)
        : undefined;
    const search = typeof req.query.search === 'string' ? req.query.search : undefined;
    const limit = req.query.limit ? Number(req.query.limit) : 50;
    const offset = req.query.offset ? Number(req.query.offset) : 0;

    const result = await listAdminVerificationLogs({ status, search, limit, offset });
    res.status(200).json({
      success: true,
      data: result
    });
  } catch (error) {
    next(error);
  }
}

export async function listAdminUsersHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const role =
      typeof req.query.role === 'string' && req.query.role.trim()
        ? (req.query.role.trim() as UserRole)
        : undefined;
    const search = typeof req.query.search === 'string' ? req.query.search : undefined;
    const limit = req.query.limit ? Number(req.query.limit) : 100;

    const users = await listAdminUsers({ role, search, limit });
    res.status(200).json({
      success: true,
      data: {
        total: users.length,
        users
      }
    });
  } catch (error) {
    next(error);
  }
}

export async function updateAdminUserHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.body.role && !req.body.status) {
      res.status(400).json({
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'At least one of role or status must be provided'
        }
      });
      return;
    }

    const updated = await updateAdminUserRoleOrStatus({
      targetUserId: String(req.params.userId),
      role: req.body.role as UserRole | undefined,
      status: req.body.status as AccountStatus | undefined,
      actorId: req.user!.userId,
      actorRole: req.user!.role
    });

    res.status(200).json({
      success: true,
      data: {
        user: updated
      }
    });
  } catch (error) {
    next(error);
  }
}
