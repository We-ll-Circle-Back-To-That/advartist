import { Router } from 'express';
import healthRoutes from './health.routes.js';

// Register each feature's router here, for example:
//   router.use('/users', userRoutes);
const router = Router();

router.use('/health', healthRoutes);

export default router;
