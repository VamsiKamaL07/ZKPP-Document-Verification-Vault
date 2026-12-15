import { Router } from 'express';
import { z } from 'zod';
import {
  getAdminOverviewHandler,
  getAdminVerificationLogsHandler,
  listAdminUsersHandler,
  updateAdminUserHandler
} from '../controllers/adminController';
import { authenticate, requireRole } from '../middleware/auth';
import { validateRequest } from '../middleware/validateRequest';

const router = Router();

const updateUserSchema = z.object({
  role: z.enum(['holder', 'verifier', 'admin']).optional(),
  status: z.enum(['active', 'pending', 'suspended']).optional()
});

// All administrative routes enforce strict JWT authentication + admin role
router.use(authenticate, requireRole('admin'));

router.get('/overview', getAdminOverviewHandler);
router.get('/verification-logs', getAdminVerificationLogsHandler);
router.get('/users', listAdminUsersHandler);
router.patch('/users/:userId', validateRequest({ body: updateUserSchema }), updateAdminUserHandler);

export default router;
