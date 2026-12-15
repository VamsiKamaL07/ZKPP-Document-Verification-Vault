import { Router } from 'express';
import { z } from 'zod';
import {
  inspectCredentialStatus,
  listCredentialsHandler,
  registerCredentialInRegistry,
  revokeCredentialHandler
} from '../controllers/revocationController';
import { authenticate, optionalAuthenticate, requireRole } from '../middleware/auth';
import { validateRequest } from '../middleware/validateRequest';

const router = Router();

const registerCredentialSchema = z.object({
  credentialId: z.string().trim().min(2).max(128),
  credentialCommitment: z.string().trim().min(1).max(256).optional(),
  issuerId: z.string().trim().min(2).max(128).optional(),
  holderRef: z.string().trim().min(2).max(128),
  credentialType: z.enum([
    'age_eligibility',
    'numeric_threshold',
    'accreditation',
    'identity_attribute'
  ]),
  expiresAt: z.string().datetime({ offset: true }).or(z.string().min(10))
});

const revokeSchema = z.object({
  reason: z.string().trim().min(3).max(500)
});

router.get(
  '/',
  authenticate,
  requireRole('admin', 'verifier'),
  listCredentialsHandler
);

router.post(
  '/',
  authenticate,
  requireRole('admin', 'verifier'),
  validateRequest({ body: registerCredentialSchema }),
  registerCredentialInRegistry
);

router.get('/:identifier/status', optionalAuthenticate, inspectCredentialStatus);

router.post(
  '/:identifier/revoke',
  authenticate,
  requireRole('admin', 'verifier'),
  validateRequest({ body: revokeSchema }),
  revokeCredentialHandler
);

export default router;
