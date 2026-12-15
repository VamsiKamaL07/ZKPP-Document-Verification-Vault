import { Router } from 'express';
import { z } from 'zod';
import {
  createApprovalRequestHandler,
  getApprovalRequestHandler,
  listApprovalRequestsHandler,
  submitApprovalDecisionHandler
} from '../controllers/approvalController';
import { authenticate, requireRole } from '../middleware/auth';
import { validateRequest } from '../middleware/validateRequest';

const router = Router();

const createApprovalSchema = z.object({
  actionType: z.enum([
    'DOCUMENT_UPDATE',
    'CREDENTIAL_REVOKE',
    'KEY_ROTATION',
    'SENSITIVE_RECORD_ACCESS'
  ]),
  targetResourceType: z.enum(['DocumentMetadata', 'CredentialRevocation', 'KMS']),
  targetResourceId: z.string().trim().min(1).max(128),
  proposedChanges: z.record(z.unknown()).default({}),
  requiredApprovals: z.number().int().min(2).max(10).default(2),
  authorizedApprovers: z.array(z.string().trim().min(1)).min(2)
});

const submitDecisionSchema = z.object({
  decision: z.enum(['approved', 'rejected']),
  comment: z.string().trim().max(400).optional()
});

router.use(authenticate, requireRole('admin', 'verifier'));

router.get('/', listApprovalRequestsHandler);
router.get('/:requestId', getApprovalRequestHandler);
router.post('/', validateRequest({ body: createApprovalSchema }), createApprovalRequestHandler);
router.post(
  '/:requestId/decisions',
  validateRequest({ body: submitDecisionSchema }),
  submitApprovalDecisionHandler
);

export default router;
