/**
 * Coffee Club API — now backed by PostgreSQL.
 *
 *   npm install && npm run seed && npm start
 *
 * The server also serves ../../public so the whole site runs from one
 * process in development. In production you would usually put the
 * frontend on a CDN and point FRONTEND_ORIGIN at it.
 */
import express from 'express';
import cors from 'cors';
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import shop from './routes/shop.js';
import orders from './routes/orders.js';
import reservations from './routes/reservations.js';
import admin from './routes/admin.js';
import { Invalid } from './validate.js';
import { initDatabase, pool, query } from './database.js';
import { installSeoRoutes } from './seo.js';

const here = dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT) || 4000;
const FRONTEND = join(here, '..', '..', 'public');

export const app = express();
app.disable('x-powered-by');
app.use(cors({ origin: process.env.FRONTEND_ORIGIN || true }));
app.use(express.json({ limit: '64kb' }));

/** A blunt rate limit: enough to stop a stuck loop or a bored bot. */
const hits = new Map();
app.use('/api', (req, res, next) => {
  if (req.method === 'GET') return next();
  const key = req.ip;
  const now = Date.now();
  const list = (hits.get(key) || []).filter((t) => now - t < 60_000);
  if (list.length >= 30) return res.status(429).json({ error: 'Too many requests. Wait a minute and try again.' });
  list.push(now);
  hits.set(key, list);
  next();
});

app.get('/api/health', (req, res) => res.json({ ok: true, time: new Date().toISOString() }));

/**
 * GET /images/products/:slug — product photos served straight out of
 * PostgreSQL (product_images.data). The frontend keeps using
 * images/<file> paths; this route maps a slug to the stored bytes.
 */
app.get('/api/images/products/:slug', async (req, res, next) => {
  try {
    const { rows } = await query('SELECT content_type, data FROM product_images WHERE slug = $1', [req.params.slug]);
    if (!rows.length) return res.status(404).json({ error: 'No image for that product.' });
    res.set('Content-Type', rows[0].content_type);
    res.set('Cache-Control', 'public, max-age=86400');
    res.send(rows[0].data);
  } catch (err) {
    next(err);
  }
});

app.use('/api', shop);
app.use('/api', orders);
app.use('/api', reservations);
app.use('/api/admin', admin);

app.use('/api', (req, res) => res.status(404).json({ error: 'No such endpoint.' }));

if (existsSync(FRONTEND)) {
  installSeoRoutes(app, FRONTEND);
  app.use(express.static(FRONTEND, { extensions: ['html'] }));
  app.get('*', (req, res) => res.status(404).type('text/plain').send('Page not found.'));
}

/** One error shape for the whole API: { error, field? } */
app.use((err, req, res, next) => {
  if (err.name === 'MulterError') {
    const message = err.code === 'LIMIT_FILE_SIZE' ? 'That photo is over 3MB. Choose a smaller file.' : err.message;
    return res.status(400).json({ error: message, field: 'image' });
  }
  const status = err instanceof Invalid ? 400 : err.status || 500;
  if (status >= 500) console.error(err);
  res.status(status).json({
    error: status >= 500 ? 'Something broke on our side. Try again.' : err.message,
    ...(err.field ? { field: err.field } : {}),
  });
});

/** Local development server. Vercel imports `app` from its serverless entry instead. */
if (!process.env.VERCEL) {
  initDatabase()
    .then(() => {
      app.listen(PORT, () => {
        console.log(`Coffee Club API  →  http://localhost:${PORT}/api  (PostgreSQL connected)`);
        if (existsSync(FRONTEND)) console.log(`Website           →  http://localhost:${PORT}`);
      });
    })
    .catch((err) => {
      console.error('Could not connect to PostgreSQL:', err.message);
      process.exit(1);
    });

  /** Close the pool cleanly on shutdown. */
  for (const signal of ['SIGINT', 'SIGTERM']) {
    process.on(signal, () => pool.end().then(() => process.exit(0)));
  }
}
