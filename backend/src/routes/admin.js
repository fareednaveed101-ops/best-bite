import { Router } from 'express';
import multer from 'multer';
import { db } from '../db.js';
import { adminKey } from '../config.js';
import { str, Invalid } from '../validate.js';

const router = Router();

/** Photo uploads stay in memory just long enough to write the bytes to Postgres. */
const ALLOWED_TYPES = new Set(['image/webp', 'image/jpeg', 'image/png']);
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 3 * 1024 * 1024 },
  fileFilter: (req, file, cb) => cb(null, ALLOWED_TYPES.has(file.mimetype)),
});

/** Every route below needs the staff key, sent as `x-admin-key`. */
router.use((req, res, next) => {
  const sent = req.get('x-admin-key');
  if (!sent || sent !== adminKey()) {
    return res.status(401).json({ error: 'Staff key required.', field: 'key' });
  }
  next();
});

router.get('/summary', async (req, res, next) => {
  try {
    const today = new Date().toISOString().slice(0, 10);
    const orders = await db.orders.list();
    const reservations = await db.reservations.list();
    const messages = await db.messages.list();
    const reviews = await db.reviews.listAll();
    const todays = orders.filter((o) => o.placed.slice(0, 10) === today);
    res.json({
      ordersToday: todays.length,
      takingsToday: Math.round(todays.reduce((s, o) => s + o.total, 0) * 100) / 100,
      openOrders: orders.filter((o) => o.status !== 'collected' && o.status !== 'cancelled').length,
      bookingsToday: reservations.filter((r) => r.date === today && r.status === 'confirmed').length,
      unreadMessages: messages.filter((m) => !m.read).length,
      pendingReviews: reviews.filter((r) => r.approved === false).length,
      subscribers: await db.subscribers.count(),
    });
  } catch (err) {
    next(err);
  }
});

router.get('/orders', async (req, res, next) => {
  try {
    const items = await db.orders.list({ status: req.query.status });
    res.json({ count: items.length, items });
  } catch (err) {
    next(err);
  }
});

const FLOW = ['received', 'making', 'ready', 'collected', 'cancelled'];

router.patch('/orders/:id', async (req, res, next) => {
  try {
    const order = await db.orders.find(req.params.id.toUpperCase());
    if (!order) return next(Object.assign(new Error('No order with that number.'), { status: 404 }));
    const status = String(req.body.status || '');
    if (!FLOW.includes(status)) throw new Invalid('status', `Status must be one of: ${FLOW.join(', ')}.`);
    res.json(await db.orders.setStatus(order.id, status));
  } catch (err) {
    next(err);
  }
});

router.get('/reservations', async (req, res, next) => {
  try {
    const items = await db.reservations.list();
    res.json({ count: items.length, items });
  } catch (err) {
    next(err);
  }
});

router.get('/messages', async (req, res, next) => {
  try {
    const items = await db.messages.list();
    res.json({ count: items.length, items });
  } catch (err) {
    next(err);
  }
});

/** Mark a review as approved so it shows on the site. */
router.patch('/reviews/:id', async (req, res, next) => {
  try {
    const review = await db.reviews.setApproved(req.params.id, Boolean(req.body.approved));
    if (!review) return next(Object.assign(new Error('No review with that id.'), { status: 404 }));
    res.json(review);
  } catch (err) {
    next(err);
  }
});

function parsePrice(value) {
  const price = Number(value);
  if (!(price > 0) || price > 999) throw new Invalid('price', 'Price must be between 0 and 999.');
  return Math.round(price * 100) / 100;
}

/**
 * POST /api/admin/menu — add a brand-new item to the menu. Multipart so a
 * photo can be attached in the same step; the photo is optional — an item
 * can also be added first and given a photo afterwards.
 */
router.post('/menu', upload.single('image'), async (req, res, next) => {
  try {
    const name = str(req.body.name, 'name', { label: 'name', max: 80 });
    const description = req.body.description ? str(req.body.description, 'description', { min: 0, max: 400, label: 'description' }) : '';
    const category = str(req.body.category, 'category', { max: 40, label: 'category' });
    const price = parsePrice(req.body.price);
    const badge = req.body.badge ? str(req.body.badge, 'badge', { max: 24, label: 'badge' }) : null;
    const available = req.body.available === undefined ? true : req.body.available === 'true' || req.body.available === true;

    const product = await db.products.insert({ name, description, category, price, badge, available });
    if (req.file) await db.products.setImage(product.slug, req.file.mimetype, req.file.buffer);
    res.status(201).json(await db.products.find(product.slug));
  } catch (err) {
    next(err);
  }
});

/** Sell-outs, price changes and full edits, without touching the code. */
router.patch('/menu/:slug', async (req, res, next) => {
  try {
    const product = await db.products.find(req.params.slug);
    if (!product) return next(Object.assign(new Error('That item is not on the menu.'), { status: 404 }));
    const fields = {};
    if ('name' in req.body) fields.name = str(req.body.name, 'name', { label: 'name', max: 80 });
    if ('description' in req.body) fields.description = str(req.body.description, 'description', { min: 0, max: 400, label: 'description' });
    if ('category' in req.body) fields.category = str(req.body.category, 'category', { max: 40, label: 'category' });
    if ('available' in req.body) fields.available = Boolean(req.body.available);
    if ('price' in req.body) fields.price = parsePrice(req.body.price);
    if ('badge' in req.body) fields.badge = req.body.badge || null;
    res.json(await db.products.update(req.params.slug, fields));
  } catch (err) {
    next(err);
  }
});

/**
 * DELETE /api/admin/menu/:slug — removes the item completely (its photo
 * goes with it). Anyone with it already in their bag loses it on their
 * next quote — the bag never shows a broken card for a deleted item.
 */
router.delete('/menu/:slug', async (req, res, next) => {
  try {
    const gone = await db.products.remove(req.params.slug);
    if (!gone) return next(Object.assign(new Error('That item is not on the menu.'), { status: 404 }));
    res.json({ slug: req.params.slug, deleted: true });
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/admin/menu/:slug/image — multipart form, field name "image".
 * Only reachable with the staff key (the router.use check above covers
 * this route too). Replaces the photo in product_images straight away;
 * the site picks it up on the next page load because the image URL's
 * version number changes with it.
 */
router.post('/menu/:slug/image', upload.single('image'), async (req, res, next) => {
  try {
    const product = await db.products.find(req.params.slug);
    if (!product) return next(Object.assign(new Error('That item is not on the menu.'), { status: 404 }));
    if (!req.file) throw new Invalid('image', 'Choose a WEBP, JPEG or PNG photo under 3MB.');
    res.json(await db.products.setImage(req.params.slug, req.file.mimetype, req.file.buffer));
  } catch (err) {
    next(err);
  }
});

/**
 * DELETE /api/admin/menu/:slug/image — removes the stored photo.
 * The product goes back to showing the placeholder on the public site
 * until staff upload another one; the photo is gone from the database,
 * not just hidden.
 */
router.delete('/menu/:slug/image', async (req, res, next) => {
  try {
    const product = await db.products.find(req.params.slug);
    if (!product) return next(Object.assign(new Error('That item is not on the menu.'), { status: 404 }));
    res.json(await db.products.removeImage(req.params.slug));
  } catch (err) {
    next(err);
  }
});

export default router;