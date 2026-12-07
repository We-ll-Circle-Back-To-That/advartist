import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import healthRoutes from './health.routes.js';
import { createDbHealthRouter } from './health-db.js';
import { createAuthRouter } from './auth.js';
import { createMailer } from '../auth/mailer.js';
import { getDb } from '../db.js';

// Register each feature's router here, for example:
//   router.use('/users', userRoutes);
const router = Router();

// The database is created the first time it is used, so importing this file
// (for example in tests) does not need a running database.
const lazyDb = {
  isHealthy: () => getDb().isHealthy(),
  transaction: (fn) => getDb().transaction(fn),
};

// At most 10 attempts per IP address every 15 minutes.
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
});

// More specific routes first.
router.use('/health/db', createDbHealthRouter({ db: lazyDb }));
router.use('/health', healthRoutes);

router.use(
  '/auth',
  createAuthRouter({
    db: lazyDb,
    mailer: createMailer(),
    registerLimiter: authLimiter,
    verifyLimiter: authLimiter,
  }),
);

export default router;
