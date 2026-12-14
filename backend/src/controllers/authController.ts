import { Request, Response } from 'express';
import { getAuthArchitectureStatus } from '../services/authService';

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
