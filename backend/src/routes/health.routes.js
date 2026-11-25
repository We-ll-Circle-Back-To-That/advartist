import { Router } from 'express';
import { getHealth } from '../services/health.service.js';

// Routes stay thin: parse the request, call a service, send the response.
const router = Router();

router.get('/', (req, res) => {
  res.json(getHealth());
});

export default router;
