const express = require('express');
const { Pool } = require('pg');

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '2kb' }));

const allowedOrigins = new Set(
  (process.env.ALLOWED_ORIGINS || 'https://vikora.in,https://www.vikora.in')
    .split(',').map(value => value.trim()).filter(Boolean)
);
app.use((req, res, next) => {
  const origin = req.get('origin');
  if (origin && allowedOrigins.has(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
  }
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') return res.sendStatus(204);
  next();
});

if (!process.env.DATABASE_URL) {
  console.error('DATABASE_URL is required. Configure the Render PostgreSQL connection string.');
  process.exit(1);
}

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.PGSSLMODE === 'disable' ? false : { rejectUnauthorized: false },
  max: 5,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 10000
});

let ready = false;
async function initializeDatabase() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS site_statistics (
      statistic_key TEXT PRIMARY KEY,
      total_visits BIGINT NOT NULL DEFAULT 0 CHECK (total_visits >= 0),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
  await pool.query(
    "INSERT INTO site_statistics (statistic_key, total_visits) VALUES ('vikora.in', 0) ON CONFLICT (statistic_key) DO NOTHING"
  );
  ready = true;
}

app.get('/health', (req, res) => {
  res.status(ready ? 200 : 503).json({ status: ready ? 'ok' : 'initializing' });
});

app.get('/api/count', async (req, res) => {
  try {
    if (!ready) return res.status(503).json({ error: 'Counter is initializing' });
    const result = await pool.query(
      "SELECT total_visits::text AS total FROM site_statistics WHERE statistic_key = 'vikora.in'"
    );
    res.set('Cache-Control', 'no-store').json({ total: result.rows[0].total });
  } catch (error) {
    console.error('Could not read visitor count:', error.message);
    res.status(503).json({ error: 'Visitor count temporarily unavailable' });
  }
});

app.post('/api/visit', async (req, res) => {
  try {
    if (!ready) return res.status(503).json({ error: 'Counter is initializing' });
    const result = await pool.query(
      "UPDATE site_statistics SET total_visits = total_visits + 1, updated_at = NOW() WHERE statistic_key = 'vikora.in' RETURNING total_visits::text AS total"
    );
    res.set('Cache-Control', 'no-store').json({ total: result.rows[0].total });
  } catch (error) {
    console.error('Could not increment visitor count:', error.message);
    res.status(503).json({ error: 'Visitor count temporarily unavailable' });
  }
});

const port = Number(process.env.PORT || 10000);
initializeDatabase()
  .then(() => app.listen(port, '0.0.0.0', () => console.log('Vikora visitor counter API listening on port ' + port)))
  .catch(error => {
    console.error('Database initialization failed:', error.message);
    process.exit(1);
  });

process.on('SIGTERM', async () => {
  await pool.end().catch(() => {});
  process.exit(0);
});
