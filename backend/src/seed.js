/**
 * Loads data/seed.json into PostgreSQL and transfers the frontend
 * product photos into the database (product_images table).
 *
 * Run with `npm run seed`. Safe to re-run: it upserts the menu and the
 * starter reviews but leaves orders and reservations untouched.
 */
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join, extname } from 'node:path';
import { db, DATA_DIR } from './db.js';
import { query, initDatabase } from './database.js';

await initDatabase();

const seed = JSON.parse(readFileSync(join(DATA_DIR, 'seed.json'), 'utf8'));

// ---------- 1. Products ----------
for (const p of seed.products) {
  await query(
    `INSERT INTO products (slug, name, description, price, category, image, alt, badge, available)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
     ON CONFLICT (slug) DO UPDATE SET
       name = EXCLUDED.name,
       description = EXCLUDED.description,
       price = EXCLUDED.price,
       category = EXCLUDED.category,
       image = EXCLUDED.image,
       alt = EXCLUDED.alt,
       badge = EXCLUDED.badge,
       available = EXCLUDED.available`,
    [p.slug, p.name, p.description, p.price, p.category, p.image, p.alt, p.badge, p.available]
  );
}
console.log(`Seeded ${seed.products.length} products into PostgreSQL.`);

// ---------- 2. Product photos from data/product-images into the database ----------
const IMAGES_DIR = join(DATA_DIR, 'product-images');
const MIME = {
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
};

let stored = 0;
const keptSlugs = [];
if (existsSync(IMAGES_DIR)) {
  for (const file of readdirSync(IMAGES_DIR)) {
    const ext = extname(file).toLowerCase();
    const contentType = MIME[ext];
    if (!contentType) continue;

    // Match the image to a product: images/<slug>.webp, or the seed's image path.
    const base = file.slice(0, -ext.length);
    const product = seed.products.find((p) => p.slug === base || p.image.endsWith(`/${file}`));
    if (!product) continue; // shopfront or other non-product image — leave it on disk

    const data = readFileSync(join(IMAGES_DIR, file));
    await query(
      `INSERT INTO product_images (slug, content_type, data)
       VALUES ($1, $2, $3)
       ON CONFLICT (slug) DO UPDATE SET
         content_type = EXCLUDED.content_type,
         data = EXCLUDED.data,
         updated = now()`,
      [product.slug, contentType, data]
    );
    stored++;
    keptSlugs.push(product.slug);
  }
}
console.log(`Transferred ${stored} product photos from frontend/images into the database.`);

// A product with no file on disk keeps no stale photo in the database either —
// it simply falls back to the placeholder icon on the front end.
const { rowCount: cleared } =
  keptSlugs.length > 0
    ? await query(`DELETE FROM product_images WHERE slug <> ALL($1::text[])`, [keptSlugs])
    : await query('DELETE FROM product_images');
if (cleared) console.log(`Removed ${cleared} stale product photo(s) with no matching file on disk.`);


// ---------- 3. Starter reviews (only when the table is empty) ----------
const { rows } = await query('SELECT COUNT(*) AS n FROM reviews');
if (Number(rows[0].n) === 0) {
  for (let i = 0; i < seed.reviews.length; i++) {
    const r = seed.reviews[i];
    await query('INSERT INTO reviews (id, name, rating, text, date, approved) VALUES ($1, $2, $3, $4, $5, $6)', [
      `RV-${i + 1}`,
      r.name,
      r.rating,
      r.text,
      r.date,
      true,
    ]);
  }
  console.log(`Seeded ${seed.reviews.length} reviews.`);
} else {
  console.log('Reviews table not empty — starter reviews skipped.');
}

console.log('Done. The menu, photos and reviews now live in PostgreSQL.');