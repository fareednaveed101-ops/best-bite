/**
 * Data access layer over PostgreSQL.
 *
 * Every collection the old JSON store had now lives in its own table.
 * Routes call these async helpers instead of touching SQL directly, so
 * the route files stay short and the API responses keep the same shape.
 */
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { query } from './database.js';

const here = dirname(fileURLToPath(import.meta.url));
export const DATA_DIR = join(here, '..', 'data');

/** NUMERIC columns come back as strings — turn the money fields into numbers. */
const num = (value) => (value === null || value === undefined ? value : Number(value));

/** "Iced Latte" → "iced-latte". Falls back to "item" if a name is all punctuation. */
function slugify(name) {
  const base = String(name)
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return base || 'item';
}

/**
 * The photo itself lives in product_images (see database.js). `row`
 * here is a product joined with that table's `updated` timestamp, so
 * the URL changes the moment a new photo is uploaded — no stale
 * browser cache to fight.
 */
function mapProduct(row) {
  return row && {
    id: row.slug,
    slug: row.slug,
    name: row.name,
    description: row.description,
    price: num(row.price),
    category: row.category,
    image: row.image_updated ? `/api/images/products/${row.slug}?v=${new Date(row.image_updated).getTime()}` : null,
    alt: row.alt,
    badge: row.badge,
    available: row.available,
    createdAt: row.created_at instanceof Date ? row.created_at.toISOString() : row.created_at,
    updatedAt: row.updated_at instanceof Date ? row.updated_at.toISOString() : row.updated_at,
  };
}

function mapOrder(row) {
  return (
    row && {
      id: row.id,
      customer: { name: row.customer_name, phone: row.customer_phone },
      note: row.note,
      items: row.items,
      subtotal: num(row.subtotal),
      discount: num(row.discount),
      promo: row.promo,
      total: num(row.total),
      pickupAt: row.pickup_at,
      status: row.status,
      placed: row.placed instanceof Date ? row.placed.toISOString() : row.placed,
    }
  );
}

function mapReservation(row) {
  return (
    row && {
      id: row.id,
      name: row.name,
      phone: row.phone,
      date: row.date,
      time: row.time,
      guests: row.guests,
      note: row.note,
      status: row.status,
      created: row.created instanceof Date ? row.created.toISOString() : row.created,
    }
  );
}

function mapReview(row) {
  return row && { id: row.id, name: row.name, rating: row.rating, text: row.text, date: row.date, approved: row.approved };
}

function mapMessage(row) {
  return (
    row && {
      id: row.id,
      name: row.name,
      email: row.email,
      body: row.body,
      created: row.created instanceof Date ? row.created.toISOString() : row.created,
      read: row.read,
    }
  );
}

export const db = {
  products: {
    async list({ category } = {}) {
      const base = `SELECT p.*, pi.updated AS image_updated FROM products p LEFT JOIN product_images pi ON pi.slug = p.slug`;
      const { rows } = category
        ? await query(`${base} WHERE p.category = $1 ORDER BY p.slug`, [category])
        : await query(`${base} ORDER BY p.slug`);
      return rows.map(mapProduct);
    },

    async find(slug) {
      const { rows } = await query(
        `SELECT p.*, pi.updated AS image_updated FROM products p LEFT JOIN product_images pi ON pi.slug = p.slug WHERE p.slug = $1`,
        [slug]
      );
      return mapProduct(rows[0]);
    },

    /** Full edit — name, description, price, category, badge, availability. */
    async update(slug, fields) {
      const sets = [];
      const params = [slug];
      if ('name' in fields) { params.push(fields.name); sets.push(`name = $${params.length}`); }
      if ('description' in fields) { params.push(fields.description); sets.push(`description = $${params.length}`); }
      if ('category' in fields) { params.push(fields.category); sets.push(`category = $${params.length}`); }
      if ('available' in fields) { params.push(Boolean(fields.available)); sets.push(`available = $${params.length}`); }
      if ('price' in fields) { params.push(Math.round(Number(fields.price) * 100) / 100); sets.push(`price = $${params.length}`); }
      if ('badge' in fields) { params.push(fields.badge || null); sets.push(`badge = $${params.length}`); }
      if (!sets.length) return this.find(slug);
      sets.push('updated_at = now()');
      await query(`UPDATE products SET ${sets.join(', ')} WHERE slug = $1`, params);
      return this.find(slug);
    },

    /** Picks a URL-safe slug from the product name, adding -2, -3… if it's taken. */
    async uniqueSlug(name) {
      const base = slugify(name);
      let candidate = base;
      let n = 2;
      // eslint-disable-next-line no-constant-condition
      while (true) {
        const { rows } = await query('SELECT 1 FROM products WHERE slug = $1', [candidate]);
        if (!rows.length) return candidate;
        candidate = `${base}-${n++}`;
      }
    },

    /** Add a brand-new menu item — used by the staff "Add product" form. */
    async insert(fields) {
      const slug = await this.uniqueSlug(fields.name);
      await query(
        `INSERT INTO products (slug, name, description, price, category, image, alt, badge, available)
         VALUES ($1, $2, $3, $4, $5, '', $6, $7, $8)`,
        [
          slug,
          fields.name,
          fields.description || '',
          fields.price,
          fields.category,
          fields.alt || `${fields.name} photo`,
          fields.badge || null,
          fields.available !== false,
        ]
      );
      return this.find(slug);
    },

    /** Delete a menu item entirely — its photo goes with it (ON DELETE CASCADE). */
    async remove(slug) {
      const { rowCount } = await query('DELETE FROM products WHERE slug = $1', [slug]);
      return rowCount > 0;
    },

    /** Replace a product's photo — used by the staff "Upload image" button. */
    async setImage(slug, contentType, data) {
      await query(
        `INSERT INTO product_images (slug, content_type, data, updated)
         VALUES ($1, $2, $3, now())
         ON CONFLICT (slug) DO UPDATE SET content_type = EXCLUDED.content_type, data = EXCLUDED.data, updated = now()`,
        [slug, contentType, data]
      );
      return this.find(slug);
    },

    /** Remove a product's photo — used by the staff "Remove photo" button. The item goes back to the placeholder until someone uploads another. */
    async removeImage(slug) {
      await query('DELETE FROM product_images WHERE slug = $1', [slug]);
      return this.find(slug);
    },
  },

  orders: {
    async list({ status } = {}) {
      const { rows } = status
        ? await query('SELECT * FROM orders WHERE status = $1 ORDER BY placed DESC', [status])
        : await query('SELECT * FROM orders ORDER BY placed DESC');
      return rows.map(mapOrder);
    },

    async find(id) {
      const { rows } = await query('SELECT * FROM orders WHERE id = $1', [id]);
      return mapOrder(rows[0]);
    },

    async insert(order) {
      await query(
        `INSERT INTO orders
           (id, customer_name, customer_phone, note, items, subtotal, discount, promo, total, pickup_at, status, placed)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)`,
        [
          order.id,
          order.customer.name,
          order.customer.phone,
          order.note,
          JSON.stringify(order.items),
          order.subtotal,
          order.discount,
          order.promo ? JSON.stringify(order.promo) : null,
          order.total,
          order.pickupAt,
          order.status,
          order.placed,
        ]
      );
      return order;
    },

    async setStatus(id, status) {
      await query('UPDATE orders SET status = $2 WHERE id = $1', [id, status]);
      return this.find(id);
    },
  },

  reservations: {
    async list() {
      const { rows } = await query('SELECT * FROM reservations ORDER BY date DESC, time DESC');
      return rows.map(mapReservation);
    },

    async find(id) {
      const { rows } = await query('SELECT * FROM reservations WHERE id = $1', [id]);
      return mapReservation(rows[0]);
    },

    /** Seats already promised in one 30-minute window. */
    async windowLoad(day, at) {
      const { rows } = await query(
        `SELECT COALESCE(SUM(guests), 0) AS load FROM reservations
         WHERE date = $1 AND time = $2 AND status <> 'cancelled'`,
        [day, at]
      );
      return Number(rows[0].load);
    },

    async insert(booking) {
      await query(
        `INSERT INTO reservations (id, name, phone, date, time, guests, note, status, created)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
        [booking.id, booking.name, booking.phone, booking.date, booking.time, booking.guests, booking.note, booking.status, booking.created]
      );
      return booking;
    },

    async cancel(id) {
      await query("UPDATE reservations SET status = 'cancelled' WHERE id = $1", [id]);
      return this.find(id);
    },
  },

  reviews: {
    /** Public list — approved only, newest first. */
    async listApproved() {
      const { rows } = await query('SELECT * FROM reviews WHERE approved = TRUE ORDER BY date DESC');
      return rows.map(mapReview);
    },

    async listAll() {
      const { rows } = await query('SELECT * FROM reviews ORDER BY date DESC');
      return rows.map(mapReview);
    },

    async insert(review) {
      await query(
        'INSERT INTO reviews (id, name, rating, text, date, approved) VALUES ($1, $2, $3, $4, $5, $6)',
        [review.id, review.name, review.rating, review.text, review.date, review.approved]
      );
      return review;
    },

    async setApproved(id, approved) {
      await query('UPDATE reviews SET approved = $2 WHERE id = $1', [id, Boolean(approved)]);
      const { rows } = await query('SELECT * FROM reviews WHERE id = $1', [id]);
      return mapReview(rows[0]);
    },
  },

  subscribers: {
    async find(emailAddress) {
      const { rows } = await query('SELECT email FROM subscribers WHERE email = $1', [emailAddress]);
      return rows[0] || null;
    },

    async insert(emailAddress, joined) {
      await query('INSERT INTO subscribers (email, joined) VALUES ($1, $2) ON CONFLICT (email) DO NOTHING', [
        emailAddress,
        joined,
      ]);
    },

    async count() {
      const { rows } = await query('SELECT COUNT(*) AS n FROM subscribers');
      return Number(rows[0].n);
    },
  },

  messages: {
    async list() {
      const { rows } = await query('SELECT * FROM messages ORDER BY created DESC');
      return rows.map(mapMessage);
    },

    async insert(message) {
      await query('INSERT INTO messages (id, name, email, body, created, read) VALUES ($1, $2, $3, $4, $5, $6)', [
        message.id,
        message.name,
        message.email,
        message.body,
        message.created,
        message.read,
      ]);
      return message;
    },

    async unreadCount() {
      const { rows } = await query('SELECT COUNT(*) AS n FROM messages WHERE read = FALSE');
      return Number(rows[0].n);
    },
  },
};

/** Short, human-readable ids: CC-4F2K9A */
export function makeId(prefix) {
  const s = Math.random().toString(36).slice(2, 8).toUpperCase();
  return `${prefix}-${s}`;
}