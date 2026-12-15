import { Router } from 'express';
import healthRoutes from './healthRoutes';
import authRoutes from './authRoutes';
import documentRoutes from './documentRoutes';
import verificationRoutes from './verificationRoutes';
import auditRoutes from './auditRoutes';
import integrityRoutes from './integrityRoutes';
import revocationRoutes from './revocationRoutes';
import approvalRoutes from './approvalRoutes';
import adminRoutes from './adminRoutes';

const router = Router();

router.use('/health', healthRoutes);
router.use('/auth', authRoutes);
router.use('/documents', documentRoutes);
router.use('/verifications', verificationRoutes);
router.use('/audit', auditRoutes);
router.use('/integrity', integrityRoutes);
router.use('/credentials', revocationRoutes);
router.use('/approvals', approvalRoutes);
router.use('/admin', adminRoutes);

export default router;
