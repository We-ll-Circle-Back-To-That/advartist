import { Router } from 'express';
import healthRoutes from './health.routes.js';
import { createDbHealthRouter } from './health-db.js';
import { getDb } from '../db.js';

// Register each feature's router here, for example:
//   router.use('/users', userRoutes);
const router = Router();

router.use('/health', healthRoutes);
router.use(
  '/health/db',
  createDbHealthRouter({ db: { isHealthy: () => getDb().isHealthy() } }),
);

export default router;
