export type UserRole = 'holder' | 'verifier' | 'admin';

export interface AuthenticatedUser {
  userId: string;
  email: string;
  role: UserRole;
  organizationId?: string;
}

declare global {
  namespace Express {
    interface Request {
      requestId?: string;
      user?: AuthenticatedUser;
    }
  }
}

export {};
