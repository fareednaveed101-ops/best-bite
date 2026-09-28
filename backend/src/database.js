/**
 * PostgreSQL connection and schema.
 *
 * The connection string comes from DATABASE_URL (backend/.env or the
 * environment). On startup `initDatabase()` creates every table that is
 * missing, so a fresh database is ready with no manual SQL step.
 */
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

const here = dirname(fileURLToPath(import.meta.url));

/** Minimal .env reader — loads backend/.env into process.env once. */
function loadEnv() {
  const file = join(here, '..', '.env');
  if (!existsSync(file)) return;
  for (const line of readFileSync(file, 'utf8').split('\n')) {
    const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/);
    if (!m) continue;
    const value = m[2].replace(/^["']|["']$/g, '');
    if (!(m[1] in process.env)) process.env[m[1]] = value;
  }
}
loadEnv();

if (!process.env.DATABASE_URL) {
  console.error(
    'DATABASE_URL is not set.\n' +
      'Copy backend/.env.example to backend/.env and put your PostgreSQL URL in it:\n' +
      '  DATABASE_URL=postgres://user:password@host:5432/coffee_club'
  );
  process.exit(1);
}

// A very common cause of "works locally, fails once deployed" with Neon:
// the DIRECT connection string was used instead of the POOLED one. Neon's
// direct endpoint allows very few concurrent connections, which a serverless
// platform can exhaust in seconds. The pooled host name contains "-pooler".
if (process.env.VERCEL && /neon\.tech/.test(process.env.DATABASE_URL) && !/-pooler\./.test(process.env.DATABASE_URL)) {
  console.warn(
    'DATABASE_URL looks like a Neon DIRECT connection string, not the pooled one.\n' +
      'On Vercel this usually causes menu/API requests to fail under load or intermittently.\n' +
      'In the Neon dashboard, copy the "Pooled connection" string instead (its host contains "-pooler") and update DATABASE_URL in Vercel > Settings > Environment Variables.'
  );
}

export const pool = new pg.Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: /sslmode=require/.test(process.env.DATABASE_URL) ? { rejectUnauthorized: false } : undefined,
  // Serverless-safe limits: each Vercel function instance gets its own pool,
  // and many can run at once, so this must stay small or a burst of traffic
  // exhausts Neon's connection limit. connectionTimeoutMillis also makes sure
  // a slow/cold Neon compute fails fast with a clear error instead of hanging
  // past Vercel's own function timeout.
  max: 3,
  idleTimeoutMillis: 10_000,
  connectionTimeoutMillis: 8_000,
});

pool.on('error', (err) => {
  // A dropped idle connection must never crash the whole process.
  console.error('Unexpected PostgreSQL pool error:', err.message);
});

/** Small helper so routes can await one query without touching pool directly. */
export function query(text, params) {
  return pool.query(text, params);
}

const SCHEMA = `
CREATE TABLE IF NOT EXISTS products (
  slug        TEXT PRIMARY KEY,
  name        TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  price       NUMERIC(10, 2) NOT NULL CHECK (price >= 0),
  category    TEXT NOT NULL,
  image       TEXT NOT NULL DEFAULT '',
  alt         TEXT NOT NULL DEFAULT '',
  badge       TEXT,
  available   BOOLEAN NOT NULL DEFAULT TRUE,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS product_images (
  slug         TEXT PRIMARY KEY REFERENCES products (slug) ON DELETE CASCADE,
  content_type TEXT NOT NULL,
  data         BYTEA NOT NULL,
  updated      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS orders (
  id             TEXT PRIMARY KEY,
  customer_name  TEXT NOT NULL,
  customer_phone TEXT NOT NULL,
  note           TEXT NOT NULL DEFAULT '',
  items          JSONB NOT NULL,
  subtotal       NUMERIC(10, 2) NOT NULL,
  discount       NUMERIC(10, 2) NOT NULL DEFAULT 0,
  promo          JSONB,
  total          NUMERIC(10, 2) NOT NULL,
  pickup_at      TEXT NOT NULL,
  status         TEXT NOT NULL DEFAULT 'received',
  placed         TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS reservations (
  id      TEXT PRIMARY KEY,
  name    TEXT NOT NULL,
  phone   TEXT NOT NULL,
  date    TEXT NOT NULL,
  time    TEXT NOT NULL,
  guests  INTEGER NOT NULL,
  note    TEXT NOT NULL DEFAULT '',
  status  TEXT NOT NULL DEFAULT 'confirmed',
  created TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS reviews (
  id       TEXT PRIMARY KEY,
  name     TEXT NOT NULL,
  rating   INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
  text     TEXT NOT NULL,
  date     TEXT NOT NULL,
  approved BOOLEAN NOT NULL DEFAULT FALSE
);

CREATE TABLE IF NOT EXISTS subscribers (
  email  TEXT PRIMARY KEY,
  joined TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS messages (
  id      TEXT PRIMARY KEY,
  name    TEXT NOT NULL,
  email   TEXT NOT NULL,
  body    TEXT NOT NULL,
  created TIMESTAMPTZ NOT NULL DEFAULT now(),
  read    BOOLEAN NOT NULL DEFAULT FALSE
);

CREATE INDEX IF NOT EXISTS orders_placed_idx ON orders (placed DESC);
CREATE INDEX IF NOT EXISTS reservations_day_idx ON reservations (date, time);
`;

/** Creates any missing tables. Safe to call on every boot. */
export async function initDatabase() {
  const client = await pool.connect();
  try {
    await client.query(SCHEMA);
    // Safety net for a database that already had a products table before
    // created_at/updated_at existed — CREATE TABLE IF NOT EXISTS above
    // would have skipped adding them.
    await client.query(`
      ALTER TABLE products ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT now();
      ALTER TABLE products ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT now();
    `);
  } finally {
    client.release();
  }
}