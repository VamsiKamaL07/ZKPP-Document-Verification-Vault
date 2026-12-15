import { Router } from 'express';
import { z } from 'zod';
import {
  getDocumentVaultStatus,
  listDocumentsMetadata,
  submitDocumentPlaceholder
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
  issuerName: z.string().trim().min(2).max(160)
});

router.get('/csfle-status', getDocumentVaultStatus);
router.get('/', authenticate, listDocumentsMetadata);

// Reserved for Phase 2 document submission workflow (authenticated holder + Zod validation)
router.post(
  '/',
  authenticate,
  requireRole('holder', 'admin'),
  validateRequest({ body: documentSubmissionContractSchema }),
  submitDocumentPlaceholder
);

export default router;
