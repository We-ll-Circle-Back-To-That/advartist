import express from 'express';
import routes from './routes/index.js';
import { notFound, errorHandler } from './middleware/errors.js';

// The app is built separately from server.js so tests can import it
// without opening a network port.
const app = express();

app.use(express.json({ limit: '10kb' }));
app.use('/api', routes);
app.use(notFound);
app.use(errorHandler);

export default app;
