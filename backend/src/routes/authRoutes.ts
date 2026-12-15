import { Router } from 'express';
import { z } from 'zod';
import { getAuthStatus, getCurrentUser, login, register } from '../controllers/authController';
import { authenticate } from '../middleware/auth';
import { validateRequest } from '../middleware/validateRequest';

const router = Router();

const registerSchema = z.object({
  displayName: z.string().trim().min(2).max(120),
  email: z.string().trim().email(),
  password: z.string().min(8).max(128),
  role: z.enum(['holder', 'verifier', 'admin']).default('holder'),
  organizationId: z.string().trim().min(2).max(100).optional()
});

const loginSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(1).max(128)
});

router.get('/status', getAuthStatus);
router.get('/me', authenticate, getCurrentUser);
router.post('/register', validateRequest({ body: registerSchema }), register);
router.post('/login', validateRequest({ body: loginSchema }), login);

export default router;
