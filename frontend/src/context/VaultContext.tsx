import React, { createContext, useCallback, useContext, useMemo, useState } from 'react';
import {
  AuthUserProfile,
  DocumentSubmissionRecord,
  UserRole
} from '../types/api';
import { DEMO_USER_TEMPLATE, INITIAL_DEMO_SUBMISSIONS } from '../services/demoData';

const SESSION_STORAGE_KEY = 'zkpp_vault_session_profile_v1';

interface DemoSessionInput {
  displayName?: string;
  email?: string;
  role?: UserRole;
  organizationId?: string;
}

interface VaultContextValue {
  user: AuthUserProfile | null;
  accessToken: string | null;
  isDemoMode: boolean;
  submissions: DocumentSubmissionRecord[];
  dashboardMetrics: {
    total: number;
    pending: number;
    verified: number;
    rejected: number;
    expired: number;
  };
  startDemoSession: (input?: DemoSessionInput) => void;
  setAuthenticatedSession: (user: AuthUserProfile, token: string) => void;
  logout: () => void;
  addSubmission: (record: DocumentSubmissionRecord) => void;
  resetDemoSubmissions: () => void;
}

const VaultContext = createContext<VaultContextValue | undefined>(undefined);

function loadStoredProfile(): AuthUserProfile | null {
  try {
    const raw = sessionStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) {
      return null;
    }
    const parsed = JSON.parse(raw) as AuthUserProfile;
    if (!parsed || !parsed.email || !parsed.displayName) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export const VaultProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<AuthUserProfile | null>(() => loadStoredProfile());
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [submissions, setSubmissions] = useState<DocumentSubmissionRecord[]>(
    INITIAL_DEMO_SUBMISSIONS
  );

  const persistProfile = useCallback((profile: AuthUserProfile | null) => {
    try {
      if (profile) {
        sessionStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(profile));
      } else {
        sessionStorage.removeItem(SESSION_STORAGE_KEY);
      }
    } catch {
      // Ignore storage errors in restricted browsing modes
    }
  }, []);

  const startDemoSession = useCallback(
    (input?: DemoSessionInput) => {
      const demoUser: AuthUserProfile = {
        ...DEMO_USER_TEMPLATE,
        displayName: input?.displayName?.trim() || DEMO_USER_TEMPLATE.displayName,
        email: input?.email?.trim().toLowerCase() || DEMO_USER_TEMPLATE.email,
        role: input?.role ?? DEMO_USER_TEMPLATE.role,
        organizationId:
          input?.organizationId?.trim() ||
          (input?.role === 'verifier' ? 'org-verifier-demo' : DEMO_USER_TEMPLATE.organizationId),
        accountStatus: 'demo',
        authMode: 'demo_session'
      };
      setUser(demoUser);
      setAccessToken(null);
      persistProfile(demoUser);
    },
    [persistProfile]
  );

  const setAuthenticatedSession = useCallback(
    (authenticatedUser: AuthUserProfile, token: string) => {
      setUser(authenticatedUser);
      setAccessToken(token);
      persistProfile(authenticatedUser);
    },
    [persistProfile]
  );

  const logout = useCallback(() => {
    setUser(null);
    setAccessToken(null);
    persistProfile(null);
  }, [persistProfile]);

  const addSubmission = useCallback((record: DocumentSubmissionRecord) => {
    setSubmissions((prev) => [record, ...prev]);
  }, []);

  const resetDemoSubmissions = useCallback(() => {
    setSubmissions(INITIAL_DEMO_SUBMISSIONS);
  }, []);

  const dashboardMetrics = useMemo(() => {
    return submissions.reduce(
      (acc, item) => {
        acc.total += 1;
        if (item.status === 'Pending') acc.pending += 1;
        if (item.status === 'Verified') acc.verified += 1;
        if (item.status === 'Rejected') acc.rejected += 1;
        if (item.status === 'Expired') acc.expired += 1;
        return acc;
      },
      { total: 0, pending: 0, verified: 0, rejected: 0, expired: 0 }
    );
  }, [submissions]);

  const value = useMemo<VaultContextValue>(
    () => ({
      user,
      accessToken,
      isDemoMode: !user || user.authMode === 'demo_session',
      submissions,
      dashboardMetrics,
      startDemoSession,
      setAuthenticatedSession,
      logout,
      addSubmission,
      resetDemoSubmissions
    }),
    [
      user,
      accessToken,
      submissions,
      dashboardMetrics,
      startDemoSession,
      setAuthenticatedSession,
      logout,
      addSubmission,
      resetDemoSubmissions
    ]
  );

  return <VaultContext.Provider value={value}>{children}</VaultContext.Provider>;
};

export function useVault(): VaultContextValue {
  const ctx = useContext(VaultContext);
  if (!ctx) {
    throw new Error('useVault must be used within a VaultProvider');
  }
  return ctx;
}
