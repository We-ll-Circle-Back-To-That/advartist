import dotenv from 'dotenv';
import { fileURLToPath } from 'node:url';

// Load the .env at the repo root (and a backend/.env if someone has one),
// wherever the server is started from. Values already set in the real
// environment win, so CI and production are unaffected.
const rootEnv = fileURLToPath(new URL('../../../.env', import.meta.url));
dotenv.config({ path: [rootEnv, '.env'], quiet: true });

const config = {
  env: process.env.NODE_ENV ?? 'development',
  port: Number(process.env.PORT ?? 3000),
  databaseUrl: process.env.DATABASE_URL ?? '',
};

if (Number.isNaN(config.port)) {
  throw new Error('PORT must be a number');
}

export default config;
