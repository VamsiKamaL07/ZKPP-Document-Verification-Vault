import { Router } from 'express';
import { getAuthStatus, getCurrentUser } from '../controllers/authController';
import { authenticate } from '../middleware/auth';

const router = Router();

router.get('/status', getAuthStatus);
router.get('/me', authenticate, getCurrentUser);

export default router;
