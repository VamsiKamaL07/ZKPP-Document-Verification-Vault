import { CredentialCategory, DocumentType } from '../types/api';

export const MAX_DOCUMENT_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB

export const ALLOWED_DOCUMENT_MIME_TYPES = [
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/webp'
] as const;

export const ALLOWED_DOCUMENT_EXTENSIONS = ['.pdf', '.png', '.jpg', '.jpeg', '.webp'] as const;

export const DOCUMENT_TYPE_OPTIONS: Array<{ value: DocumentType; label: string; hint: string }> = [
  {
    value: 'national_id',
    label: 'National ID',
    hint: 'Government-issued identity document'
  },
  {
    value: 'passport',
    label: 'Passport',
    hint: 'International travel & age eligibility document'
  },
  {
    value: 'accreditation_certificate',
    label: 'Accreditation Certificate',
    hint: 'Professional license or regulatory accreditation'
  },
  {
    value: 'academic_credential',
    label: 'Academic Credential',
    hint: 'University degree, diploma, or registrar transcript'
  },
  {
    value: 'other',
    label: 'Other Supporting Credential',
    hint: 'Other verifiable credential document'
  }
];

export const CREDENTIAL_CATEGORY_OPTIONS: Array<{
  value: CredentialCategory;
  label: string;
  description: string;
}> = [
  {
    value: 'age_eligibility',
    label: 'Age Eligibility',
    description: 'Prepared for zero-knowledge age threshold predicates (e.g., 18+ or 21+).'
  },
  {
    value: 'professional_accreditation',
    label: 'Professional Accreditation',
    description: 'Prepared for issuer membership and credential validity proofs.'
  },
  {
    value: 'identity_attribute',
    label: 'Identity Attribute',
    description: 'Prepared for selective identity attribute verification without exposing PII.'
  }
];

export interface FileValidationResult {
  valid: boolean;
  error?: string;
}

export function validateSelectedDocumentFile(file: File): FileValidationResult {
  if (file.size <= 0) {
    return {
      valid: false,
      error: 'The selected file is empty (0 bytes). Please choose a valid document.'
    };
  }

  if (file.size > MAX_DOCUMENT_SIZE_BYTES) {
    return {
      valid: false,
      error: `File size (${formatFileSize(file.size)}) exceeds the 10 MB maximum limit.`
    };
  }

  const normalizedName = file.name.toLowerCase();
  const hasAllowedExtension = ALLOWED_DOCUMENT_EXTENSIONS.some((ext) =>
    normalizedName.endsWith(ext)
  );
  const hasAllowedMime =
    file.type === ''
      ? hasAllowedExtension
      : (ALLOWED_DOCUMENT_MIME_TYPES as readonly string[]).includes(file.type);

  if (!hasAllowedExtension && !hasAllowedMime) {
    return {
      valid: false,
      error: 'Unsupported file format. Please upload a PDF, PNG, JPG/JPEG, or WEBP file.'
    };
  }

  return { valid: true };
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) {
    return `${bytes} B`;
  }
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function getDocumentTypeLabel(value: DocumentType): string {
  return DOCUMENT_TYPE_OPTIONS.find((item) => item.value === value)?.label ?? value;
}

export function getCredentialCategoryLabel(value: CredentialCategory): string {
  return CREDENTIAL_CATEGORY_OPTIONS.find((item) => item.value === value)?.label ?? value;
}

export function formatDisplayDate(isoDate: string): string {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) {
    return isoDate;
  }
  return date.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric'
  });
}

export function generateDocumentReferenceId(): string {
  const year = new Date().getFullYear();
  const randomDigits = Math.floor(1000 + Math.random() * 9000);
  return `DOC-${year}-${randomDigits}`;
}

/**
 * Computes a local 64-character SHA-256 digest of a File in browser memory
 * using the Web Crypto API without uploading raw file contents.
 */
export async function computeFileSha256Hex(file: File): Promise<string> {
  const buffer = await file.arrayBuffer();
  const digest = await crypto.subtle.digest('SHA-256', buffer);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}
