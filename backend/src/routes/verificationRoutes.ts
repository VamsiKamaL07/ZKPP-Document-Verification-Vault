import { Router } from 'express';
import { z } from 'zod';
import {
  createVerificationRequest,
  getVerificationReadiness,
  getVerificationRequests,
  verifyZkpSubmission
} from '../controllers/verificationController';
import { authenticate, optionalAuthenticate } from '../middleware/auth';
import { validateRequest } from '../middleware/validateRequest';

const router = Router();

const createVerificationSchema = z.object({
  holderId: z.string().trim().min(1),
  requesterId: z.string().trim().min(1).optional(),
  credentialId: z.string().trim().min(1).optional(),
  claimType: z.enum([
    'age_over_18',
    'age_over_21',
    'age_eligibility',
    'numeric_threshold',
    'accreditation_valid',
    'custom_zkp_claim'
  ]),
  claimParameters: z
    .object({
      minAge: z.number().int().min(0).max(150).optional(),
      requiredThreshold: z.number().int().min(0).optional(),
      maxAllowedValue: z.number().int().min(0).optional(),
      requiredAccreditationLevel: z.string().trim().min(1).max(100).optional()
    })
    .optional(),
  expiresInMinutes: z.number().int().min(1).max(10080).optional()
});

const groth16ProofSchema = z.object({
  pi_a: z.array(z.string()).min(2),
  pi_b: z.array(z.array(z.string()).min(2)).min(2),
  pi_c: z.array(z.string()).min(2),
  protocol: z.literal('groth16'),
  curve: z.string().min(1)
});

const verifyZkpSchema = z
  .object({
    circuitId: z.enum(['age_eligibility', 'numeric_threshold']),
    proof: groth16ProofSchema,
    publicSignals: z.array(z.string().regex(/^\d+$/)).min(4).max(16),
    requestCode: z.string().trim().min(1).optional(),
    credentialId: z.string().trim().min(1).optional(),
    expectedMinAge: z.number().int().min(0).max(150).optional(),
    expectedRequiredThreshold: z.number().int().min(0).optional()
  })
  .passthrough();

router.get('/status', getVerificationReadiness);
router.get('/requests', authenticate, getVerificationRequests);

router.post(
  '/requests',
  optionalAuthenticate,
  validateRequest({ body: createVerificationSchema }),
  createVerificationRequest
);

router.post(
  '/verify',
  optionalAuthenticate,
  validateRequest({ body: verifyZkpSchema }),
  verifyZkpSubmission
);

export default router;
