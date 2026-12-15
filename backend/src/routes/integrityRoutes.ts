import { Router } from 'express';
import { z } from 'zod';
import {
  anchorDocumentIntegrity,
  checkDocumentIntegrity,
  getIntegritySummary
} from '../controllers/integrityController';
import { authenticate, optionalAuthenticate } from '../middleware/auth';
import { validateRequest } from '../middleware/validateRequest';

const router = Router();

const sha256Regex = /^[a-f0-9]{64}$/i;

const anchorDocumentSchema = z.object({
  documentId: z.string().trim().min(2).max(128),
  documentHash: z.string().trim().regex(sha256Regex, 'Must be a valid 64-char SHA-256 hex digest')
});

const verifyIntegritySchema = z.object({
  documentId: z.string().trim().min(2).max(128),
  candidateDocumentHash: z
    .string()
    .trim()
    .regex(sha256Regex, 'Must be a valid 64-char SHA-256 hex digest')
});

router.get('/summary', getIntegritySummary);

router.post(
  '/documents',
  authenticate,
  validateRequest({ body: anchorDocumentSchema }),
  anchorDocumentIntegrity
);

router.post(
  '/verify',
  optionalAuthenticate,
  validateRequest({ body: verifyIntegritySchema }),
  checkDocumentIntegrity
);

export default router;
