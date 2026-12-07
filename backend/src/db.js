import pg from 'pg';

// Reads connection settings from the environment (see .env.example).
// Fails fast with a clear message if something is missing.
export function readConfig(env = process.env) {
  const required = ['DB_HOST', 'DB_PORT', 'DB_NAME', 'DB_USER', 'DB_PASSWORD'];
  const missing = required.filter((key) => !env[key]);
  if (missing.length > 0) {
    throw new Error(`Missing database settings: ${missing.join(', ')}`);
  }
  return {
    host: env.DB_HOST,
    port: Number(env.DB_PORT),
    database: env.DB_NAME,
    user: env.DB_USER,
    password: env.DB_PASSWORD,
    max: Number(env.DB_POOL_MAX || 10),
    connectionTimeoutMillis: 3000, // give up connecting after 3s
    idleTimeoutMillis: 30000,
    statement_timeout: 5000, // no query may run longer than 5s
  };
}

export function createDb(config = readConfig()) {
  const pool = new pg.Pool(config);

  // A broken idle connection is logged, not fatal. Never log the config:
  // it contains the password.
  pool.on('error', (err) => {
    console.error('Unexpected database pool error:', err.code || err.name);
  });

  return {
    query: (text, params) => pool.query(text, params),

    async isHealthy() {
      try {
        await pool.query('SELECT 1');
        return true;
      } catch (err) {
        console.error('Database health check failed:', err.code || err.name);
        return false;
      }
    },

    close: () => pool.end(),
  };
}

// One shared pool for the whole app, created the first time it is needed.
// Created lazily so that importing the app in tests does not need a database.
let instance;
export function getDb() {
  instance ??= createDb();
  return instance;
}

export async function closeDb() {
  if (instance) {
    await instance.close();
    instance = undefined;
  }
}
