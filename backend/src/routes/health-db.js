import { Router } from 'express';

// GET /api/health/db -> can the server reach the database?
//
// Returns 200 when it can and 503 when it cannot. There are no error details
// in the response on purpose: the endpoint is public, and database errors
// can leak host names or other internals.
//
// Your existing GET /api/health is untouched; this only adds /db.
export function createDbHealthRouter({ db }) {
  const router = Router();

  router.get('/', async (req, res) => {
    const healthy = await db.isHealthy();
    if (healthy) {
      res.status(200).json({ status: 'ok', database: 'up' });
    } else {
      res.status(503).json({ status: 'unavailable', database: 'down' });
    }
  });

  return router;
}
