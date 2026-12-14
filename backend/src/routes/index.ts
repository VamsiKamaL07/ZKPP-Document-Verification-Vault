import { Router } from 'express';
import healthRoutes from './healthRoutes';
import authRoutes from './authRoutes';
import documentRoutes from './documentRoutes';
import verificationRoutes from './verificationRoutes';
import auditRoutes from './auditRoutes';

const router = Router();

router.use('/health', healthRoutes);
router.use('/auth', authRoutes);
router.use('/documents', documentRoutes);
router.use('/verifications', verificationRoutes);
router.use('/audit', auditRoutes);

export default router;
