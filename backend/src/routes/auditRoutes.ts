import { Router } from 'express';
import { getAuditIntegrityStatus } from '../controllers/auditController';

const router = Router();

router.get('/status', getAuditIntegrityStatus);

export default router;
