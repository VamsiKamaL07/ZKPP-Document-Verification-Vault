import { Router } from 'express';
import {
  getAuditIntegrityStatus,
  getAuditRecordsHandler,
  verifyAuditChainHandler
} from '../controllers/auditController';
import { authenticate, requireRole } from '../middleware/auth';

const router = Router();

router.get('/status', getAuditIntegrityStatus);
router.get('/records', authenticate, requireRole('admin', 'verifier'), getAuditRecordsHandler);
router.get('/verify-chain', authenticate, requireRole('admin', 'verifier'), verifyAuditChainHandler);

export default router;
