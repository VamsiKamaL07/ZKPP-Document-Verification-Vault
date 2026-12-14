import { Router } from 'express';
import { z } from 'zod';
import {
  createVerificationRequestPlaceholder,
  getVerificationReadiness
} from '../controllers/verificationController';
import { validateRequest } from '../middleware/validateRequest';

const router = Router();

const createVerificationSchema = z.object({
  holderId: z.string().trim().min(1),
  claimType: z.enum([
    'age_over_18',
    'age_over_21',
    'accreditation_valid',
    'custom_zkp_claim'
  ]),
  claimParameters: z
    .object({
      minAge: z.number().int().min(0).max(150).optional(),
      requiredAccreditationLevel: z.string().trim().min(1).max(100).optional()
    })
    .optional()
});

router.get('/status', getVerificationReadiness);

router.post(
  '/requests',
  validateRequest({ body: createVerificationSchema }),
  createVerificationRequestPlaceholder
);

export default router;
