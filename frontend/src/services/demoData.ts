import {
  AuthUserProfile,
  DocumentSubmissionRecord,
  PendingEndpointSpec
} from '../types/api';

/**
 * Temporary frontend-only demo data used strictly when backend persistence
 * and authentication endpoints are not yet implemented.
 * Kept isolated from production API client code.
 */
export const DEMO_USER_TEMPLATE: AuthUserProfile = {
  id: 'demo-holder-001',
  displayName: 'Kavya Sharma',
  email: 'kavya.holder@example.com',
  role: 'holder',
  organizationId: 'org-vault-preview',
  accountStatus: 'demo',
  authMode: 'demo_session',
  createdAt: '2026-12-01T09:00:00.000Z'
};

export const INITIAL_DEMO_SUBMISSIONS: DocumentSubmissionRecord[] = [
  {
    referenceId: 'DOC-2026-8410',
    documentType: 'accreditation_certificate',
    credentialCategory: 'professional_accreditation',
    issuerName: 'National Board of Certified Engineers',
    description: 'Annual professional engineering accreditation renewal metadata.',
    fileName: 'nbce-accreditation-2026.pdf',
    fileSizeBytes: 428190,
    fileMimeType: 'application/pdf',
    submittedAt: '2026-12-12T10:15:00.000Z',
    status: 'Verified',
    verificationResult: 'Accreditation claim verified (Zero-PII predicate)',
    source: 'demo_seed'
  },
  {
    referenceId: 'DOC-2026-8417',
    documentType: 'passport',
    credentialCategory: 'age_eligibility',
    issuerName: 'Ministry of External Affairs',
    description: 'Age eligibility credential staged for >= 18 verification workflow.',
    fileName: 'passport-eligibility-scan.png',
    fileSizeBytes: 1245800,
    fileMimeType: 'image/png',
    submittedAt: '2026-12-13T14:40:00.000Z',
    status: 'Pending',
    verificationResult: 'Awaiting ZKP proof generation and verifier review',
    source: 'demo_seed'
  },
  {
    referenceId: 'DOC-2026-8392',
    documentType: 'academic_credential',
    credentialCategory: 'professional_accreditation',
    issuerName: 'Institute of Technology Registrar',
    description: 'Degree completion credential for employer verification request.',
    fileName: 'transcript-summary.pdf',
    fileSizeBytes: 615420,
    fileMimeType: 'application/pdf',
    submittedAt: '2026-12-10T08:25:00.000Z',
    status: 'Rejected',
    verificationResult: 'Verification declined during document metadata check',
    rejectionReason:
      'Issuer signature stamp is cropped on page 1; please replace with a clear full-page export.',
    source: 'demo_seed'
  },
  {
    referenceId: 'DOC-2026-8105',
    documentType: 'national_id',
    credentialCategory: 'identity_attribute',
    issuerName: 'Civil Identity Authority',
    description: 'Temporary residency verification window credential.',
    fileName: 'residency-credential.jpg',
    fileSizeBytes: 890300,
    fileMimeType: 'image/jpeg',
    submittedAt: '2026-11-05T16:10:00.000Z',
    status: 'Expired',
    verificationResult: 'Verification window elapsed prior to proof submission',
    source: 'demo_seed'
  }
];

export const PENDING_BACKEND_ENDPOINTS: PendingEndpointSpec[] = [
  {
    method: 'POST',
    path: '/api/v1/auth/register',
    purpose: 'Create user account with hashed credentials and return JWT session',
    currentBackendState: 'Not implemented in backend/src/routes/authRoutes.ts (returns 404)'
  },
  {
    method: 'POST',
    path: '/api/v1/auth/login',
    purpose: 'Authenticate user and issue Bearer JWT token',
    currentBackendState: 'Not implemented in backend/src/routes/authRoutes.ts (returns 404)'
  },
  {
    method: 'GET',
    path: '/api/v1/auth/me',
    purpose: 'Return authenticated user profile for Profile & Navigation',
    currentBackendState: 'Route exists; authenticate middleware returns 401/501'
  },
  {
    method: 'GET',
    path: '/api/v1/documents',
    purpose: 'List holder document metadata & dashboard summary counts',
    currentBackendState: 'Not implemented in backend/src/routes/documentRoutes.ts (returns 404)'
  },
  {
    method: 'POST',
    path: '/api/v1/documents',
    purpose: 'Persist CSFLE-encrypted credential metadata & commitments',
    currentBackendState: 'Route exists with Zod validation; returns 401/501 placeholder'
  },
  {
    method: 'GET',
    path: '/api/v1/verifications/requests',
    purpose: 'Fetch verification status table, results, and rejection reasons',
    currentBackendState: 'Not implemented in backend/src/routes/verificationRoutes.ts (returns 404)'
  }
];
