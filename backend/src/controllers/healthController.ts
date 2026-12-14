import { Request, Response } from 'express';
import { getHealthSnapshot } from '../services/healthService';

export function getHealth(_req: Request, res: Response): void {
  const snapshot = getHealthSnapshot();
  res.status(200).json({
    success: true,
    data: snapshot
  });
}

export function getReadiness(_req: Request, res: Response): void {
  const snapshot = getHealthSnapshot();
  const isReady = snapshot.database.status === 'connected';
  res.status(isReady ? 200 : 503).json({
    success: isReady,
    data: {
      ready: isReady,
      database: snapshot.database,
      timestamp: snapshot.timestamp
    }
  });
}
