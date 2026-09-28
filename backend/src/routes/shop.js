import { Router } from 'express';
import { db, makeId } from '../db.js';
import { SHOP, openState, pickupSlots } from '../config.js';
import { str, email, int } from '../validate.js';

const router = Router();

/** GET /api/shop — details the header, the visit panel and the order form all read. */
router.get('/shop', (req, res) => {
  const state = openState();
  res.json({
    name: SHOP.name,
    tagline: SHOP.tagline,
    address: SHOP.address,
    phone: SHOP.phone,
    email: SHOP.email,
    currency: SHOP.currency,
    symbol: SHOP.symbol,
    hours: SHOP.hours,
    status: state,
    pickupSlots: pickupSlots(),
  });
});

/** GET /api/menu?category=coffee|bakes — the menu now lives in PostgreSQL. */
router.get('/menu', async (req, res, next) => {
  try {
    const items = await db.products.list({ category: req.query.category });
    res.json({ count: items.length, items });
  } catch (err) {
    next(err);
  }
});

router.get('/menu/:slug', async (req, res, next) => {
  try {
    const item = await db.products.find(req.params.slug);
    if (!item) return next(Object.assign(new Error('That item is not on the menu.'), { status: 404 }));
    res.json(item);
  } catch (err) {
    next(err);
  }
});

/** GET /api/reviews — approved ones, newest first. */
router.get('/reviews', async (req, res, next) => {
  try {
    const items = await db.reviews.listApproved();
    const avg = items.length ? items.reduce((s, r) => s + r.rating, 0) / items.length : 0;
    res.json({ count: items.length, average: Math.round(avg * 10) / 10, items });
  } catch (err) {
    next(err);
  }
});

/** POST /api/reviews — held for approval so nothing unmoderated goes live. */
router.post('/reviews', async (req, res, next) => {
  try {
    const review = {
      id: makeId('RV'),
      name: str(req.body.name, 'name', { label: 'name', max: 60 }),
      rating: int(req.body.rating, 'rating', { min: 1, max: 5, label: 'rating' }),
      text: str(req.body.text, 'text', { min: 4, max: 600, label: 'review' }),
      date: new Date().toISOString().slice(0, 10),
      approved: false,
    };
    await db.reviews.insert(review);
    res.status(201).json({ review, message: 'Thanks — we read every one before it goes up.' });
  } catch (err) {
    next(err);
  }
});

/** POST /api/newsletter — hands back a working discount code. */
router.post('/newsletter', async (req, res, next) => {
  try {
    const address = email(req.body.email);
    const existing = await db.subscribers.find(address);
    if (existing) return res.json({ code: 'FIRSTCUP', message: 'You are already on the list.' });
    await db.subscribers.insert(address, new Date().toISOString());
    res.status(201).json({ code: 'FIRSTCUP', message: 'Use FIRSTCUP at checkout for $2 off.' });
  } catch (err) {
    next(err);
  }
});

/** POST /api/contact */
router.post('/contact', async (req, res, next) => {
  try {
    const message = {
      id: makeId('MSG'),
      name: str(req.body.name, 'name', { label: 'name', max: 80 }),
      email: email(req.body.email),
      body: str(req.body.message, 'message', { min: 4, max: 1200, label: 'message' }),
      created: new Date().toISOString(),
      read: false,
    };
    await db.messages.insert(message);
    res.status(201).json({ id: message.id, message: 'Message sent. We reply within a day.' });
  } catch (err) {
    next(err);
  }
});

export default router;