import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState
} from 'react';
import {
  ApiClientError,
  fetchDocumentsMetadata,
  fetchVerificationRequests
} from '../services/apiClient';
import { DEMO_USER_TEMPLATE, INITIAL_DEMO_SUBMISSIONS } from '../services/demoData';
import {
  AuthUserProfile,
  DocumentSubmissionRecord,
  PersistedDocumentRecord,
  PersistedVerificationRequest,
  UserRole,
  VerificationStatusType
} from '../types/api';

const SESSION_STORAGE_KEY = 'zkpp_vault_session_profile_v1';
const TOKEN_STORAGE_KEY = 'zkpp_vault_access_token_v1';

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
  persistedDocuments: PersistedDocumentRecord[];
  verificationRequests: PersistedVerificationRequest[];
  workspaceLoading: boolean;
  workspaceError: string | null;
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
  refreshWorkspaceData: () => Promise<void>;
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

function loadStoredToken(): string | null {
  try {
    return sessionStorage.getItem(TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

function mapBackendDocStatus(status: PersistedDocumentRecord['status']): VerificationStatusType {
  if (status === 'verified') return 'Verified';
  if (status === 'rejected' || status === 'revoked') return 'Rejected';
  if (status === 'expired') return 'Expired';
  return 'Pending';
}

function mapPersistedDocToSubmission(doc: PersistedDocumentRecord): DocumentSubmissionRecord {
  const status = mapBackendDocStatus(doc.status);
  const resultLabel = doc.encryptionMetadata.csfleEnabled
    ? `Stored with MongoDB CSFLE (${doc.encryptionMetadata.kmsProvider})`
    : doc.merkleLeafHash
      ? 'Metadata persisted & anchored in Merkle ledger'
      : 'Non-PII metadata persisted in DocumentMetadata';

  return {
    referenceId: doc.referenceCode,
    documentId: doc._id,
    documentType: doc.documentType,
    credentialCategory: doc.credentialCategory,
    issuerName: doc.issuerName,
    description: doc.description || 'Submitted credential metadata',
    fileName: doc.fileMetadata?.fileName || `${doc.documentType}.dat`,
    fileSizeBytes: doc.fileMetadata?.fileSizeBytes ?? 0,
    fileMimeType: doc.fileMetadata?.fileMimeType || 'application/octet-stream',
    submittedAt: doc.createdAt,
    status,
    verificationResult: resultLabel,
    rejectionReason: doc.rejectionReason,
    sha256Commitment: doc.sha256Commitment,
    merkleLeafHash: doc.merkleLeafHash,
    csfleEnabled: doc.encryptionMetadata.csfleEnabled,
    encryptedFieldNames: doc.encryptedFieldNames,
    source: 'backend_api'
  };
}

function mapVerificationStatus(
  status: PersistedVerificationRequest['status']
): VerificationStatusType {
  if (status === 'verified') return 'Verified';
  if (status === 'rejected') return 'Rejected';
  if (status === 'expired') return 'Expired';
  return 'Pending';
}

function mapVerificationReqToSubmission(req: PersistedVerificationRequest): DocumentSubmissionRecord {
  const status = mapVerificationStatus(req.status);
  return {
    referenceId: req.requestCode,
    documentType: 'other',
    credentialCategory:
      req.claimType === 'age_eligibility' ||
      req.claimType === 'age_over_18' ||
      req.claimType === 'age_over_21'
        ? 'age_eligibility'
        : 'professional_accreditation',
    issuerName: req.credentialId || 'ZKP Verification Workflow',
    description: `Zero-knowledge claim request (${req.claimType})`,
    fileName: `${req.requestCode}.zkp`,
    fileSizeBytes: 0,
    fileMimeType: 'application/json',
    submittedAt: req.createdAt,
    status,
    verificationResult:
      req.zkpVerification?.verifierNotes ||
      (status === 'Verified'
        ? 'Groth16 proof verified'
        : status === 'Rejected'
          ? 'Verification rejected'
          : status === 'Expired'
            ? 'Verification request expired'
            : 'Awaiting zero-knowledge proof submission'),
    rejectionReason: req.rejectionReason,
    source: 'backend_api'
  };
}

export const VaultProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<AuthUserProfile | null>(() => loadStoredProfile());
  const [accessToken, setAccessToken] = useState<string | null>(() => loadStoredToken());
  const [demoSubmissions, setDemoSubmissions] = useState<DocumentSubmissionRecord[]>(
    INITIAL_DEMO_SUBMISSIONS
  );
  const [persistedDocuments, setPersistedDocuments] = useState<PersistedDocumentRecord[]>([]);
  const [verificationRequests, setVerificationRequests] = useState<PersistedVerificationRequest[]>(
    []
  );
  const [workspaceLoading, setWorkspaceLoading] = useState<boolean>(false);
  const [workspaceError, setWorkspaceError] = useState<string | null>(null);

  const persistSession = useCallback((profile: AuthUserProfile | null, token: string | null) => {
    try {
      if (profile) {
        sessionStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(profile));
      } else {
        sessionStorage.removeItem(SESSION_STORAGE_KEY);
      }
      if (token) {
        sessionStorage.setItem(TOKEN_STORAGE_KEY, token);
      } else {
        sessionStorage.removeItem(TOKEN_STORAGE_KEY);
      }
    } catch {
      // Ignore storage errors in restricted browsing modes
    }
  }, []);

  const refreshWorkspaceData = useCallback(async () => {
    if (!accessToken) {
      setPersistedDocuments([]);
      setVerificationRequests([]);
      setWorkspaceError(null);
      return;
    }

    setWorkspaceLoading(true);
    setWorkspaceError(null);
    try {
      const [docsRes, verifRes] = await Promise.all([
        fetchDocumentsMetadata(accessToken),
        fetchVerificationRequests(accessToken)
      ]);
      setPersistedDocuments(docsRes.documents);
      setVerificationRequests(verifRes.requests);
    } catch (err) {
      if (err instanceof ApiClientError && err.statusCode === 401) {
        setUser(null);
        setAccessToken(null);
        persistSession(null, null);
      }
      setWorkspaceError(
        err instanceof Error ? err.message : 'Unable to load workspace records from backend'
      );
    } finally {
      setWorkspaceLoading(false);
    }
  }, [accessToken, persistSession]);

  useEffect(() => {
    void refreshWorkspaceData();
  }, [refreshWorkspaceData]);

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
      persistSession(demoUser, null);
    },
    [persistSession]
  );

  const setAuthenticatedSession = useCallback(
    (authenticatedUser: AuthUserProfile, token: string) => {
      setUser(authenticatedUser);
      setAccessToken(token);
      persistSession(authenticatedUser, token);
    },
    [persistSession]
  );

  const logout = useCallback(() => {
    setUser(null);
    setAccessToken(null);
    setPersistedDocuments([]);
    setVerificationRequests([]);
    setWorkspaceError(null);
    persistSession(null, null);
  }, [persistSession]);

  const addSubmission = useCallback((record: DocumentSubmissionRecord) => {
    setDemoSubmissions((prev) => [record, ...prev]);
  }, []);

  const resetDemoSubmissions = useCallback(() => {
    setDemoSubmissions(INITIAL_DEMO_SUBMISSIONS);
  }, []);

  const isDemoMode = !user || user.authMode === 'demo_session' || !accessToken;

  const submissions = useMemo<DocumentSubmissionRecord[]>(() => {
    if (!isDemoMode) {
      const fromDocs = persistedDocuments.map(mapPersistedDocToSubmission);
      const fromVerifs = verificationRequests.map(mapVerificationReqToSubmission);
      return [...fromVerifs, ...fromDocs].sort(
        (a, b) => new Date(b.submittedAt).getTime() - new Date(a.submittedAt).getTime()
      );
    }
    return demoSubmissions;
  }, [isDemoMode, persistedDocuments, verificationRequests, demoSubmissions]);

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
      isDemoMode,
      submissions,
      persistedDocuments,
      verificationRequests,
      workspaceLoading,
      workspaceError,
      dashboardMetrics,
      startDemoSession,
      setAuthenticatedSession,
      logout,
      addSubmission,
      resetDemoSubmissions,
      refreshWorkspaceData
    }),
    [
      user,
      accessToken,
      isDemoMode,
      submissions,
      persistedDocuments,
      verificationRequests,
      workspaceLoading,
      workspaceError,
      dashboardMetrics,
      startDemoSession,
      setAuthenticatedSession,
      logout,
      addSubmission,
      resetDemoSubmissions,
      refreshWorkspaceData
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
