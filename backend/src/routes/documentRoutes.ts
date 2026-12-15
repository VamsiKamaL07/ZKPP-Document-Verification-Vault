import { Router } from 'express';
import { z } from 'zod';
import {
  decryptAuthorizedDocumentFields,
  getDocumentVaultStatus,
  listDocumentsMetadata,
  submitDocumentMetadata
} from '../controllers/documentController';
import { authenticate, requireRole } from '../middleware/auth';
import { validateRequest } from '../middleware/validateRequest';

const router = Router();

const documentSubmissionContractSchema = z.object({
  documentType: z.enum([
    'national_id',
    'passport',
    'accreditation_certificate',
    'academic_credential',
    'other'
  ]),
  credentialCategory: z.enum([
    'age_eligibility',
    'professional_accreditation',
    'identity_attribute'
  ]),
  issuerName: z.string().trim().min(2).max(160),
  description: z.string().trim().max(500).optional(),
  fileMetadata: z
    .object({
      fileName: z.string().trim().min(1).max(255),
      fileSizeBytes: z.number().int().min(1).max(25 * 1024 * 1024),
      fileMimeType: z.string().trim().min(1).max(120)
    })
    .optional(),
  sha256Commitment: z
    .string()
    .trim()
    .regex(/^[a-f0-9]{64}$/i, 'sha256Commitment must be a 64-character hex digest')
    .optional(),
  zkpCommitment: z.string().trim().max(256).optional(),
  anchorInMerkleLedger: z.boolean().optional(),
  sensitiveFields: z
    .object({
      subjectName: z.string().trim().min(1).max(160).optional(),
      documentNumber: z.string().trim().min(1).max(120).optional(),
      dateOfBirth: z.string().trim().min(4).max(32).optional(),
      attributes: z.record(z.union([z.string(), z.number(), z.boolean()])).optional()
    })
    .optional()
});

router.get('/csfle-status', getDocumentVaultStatus);
router.get('/', authenticate, listDocumentsMetadata);

router.post(
  '/',
  authenticate,
  requireRole('holder', 'admin'),
  validateRequest({ body: documentSubmissionContractSchema }),
  submitDocumentMetadata
);

router.get(
  '/:documentId/decrypt',
  authenticate,
  requireRole('holder', 'admin'),
  decryptAuthorizedDocumentFields
);

export default router;
