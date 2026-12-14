import mongoose from 'mongoose';
import { env } from './env';

export type DatabaseConnectionState =
  | 'disconnected'
  | 'connected'
  | 'connecting'
  | 'disconnecting';

const READY_STATE_MAP: Record<number, DatabaseConnectionState> = {
  0: 'disconnected',
  1: 'connected',
  2: 'connecting',
  3: 'disconnecting'
};

mongoose.set('strictQuery', true);

export function getDatabaseStatus(): {
  status: DatabaseConnectionState;
  readyState: number;
  host?: string;
  name?: string;
} {
  const readyState = mongoose.connection.readyState;
  return {
    status: READY_STATE_MAP[readyState] ?? 'disconnected',
    readyState,
    host: mongoose.connection.host || undefined,
    name: mongoose.connection.name || undefined
  };
}

export async function connectDatabase(uri: string = env.MONGODB_URI): Promise<boolean> {
  if (mongoose.connection.readyState === 1) {
    return true;
  }

  try {
    await mongoose.connect(uri, {
      serverSelectionTimeoutMS: 5000,
      connectTimeoutMS: 5000
    });
    return true;
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown MongoDB connection error';
    if (env.REQUIRE_DB_ON_STARTUP) {
      throw new Error(`MongoDB connection failed (REQUIRE_DB_ON_STARTUP=true): ${message}`);
    }
    console.warn(`[database] MongoDB unavailable on startup (${message}). Running in degraded mode.`);
    return false;
  }
}

export async function disconnectDatabase(): Promise<void> {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
}
