import { Router } from 'express';
import { db, makeId } from '../db.js';
import { SHOP, openState, pickupSlots, money } from '../config.js';
import { str, phone, int, time, Invalid } from '../validate.js';

const router = Router();

/**
 * Prices are always recalculated here from the menu stored in PostgreSQL.
 * Whatever the browser sends as a price is ignored.
 */
async function priceOrder(rawItems, promoCode) {
  if (!Array.isArray(rawItems) || rawItems.length === 0) {
    throw new Invalid('items', 'Your bag is empty.');
  }
  if (rawItems.length > 30) throw new Invalid('items', 'That is a big order — please call us instead.');

  const lines = [];
  for (let i = 0; i < rawItems.length; i++) {
    const raw = rawItems[i];
    const product = await db.products.find(raw.slug);
    if (!product) throw new Invalid(`items[${i}]`, 'One of the items is no longer on the menu.');
    if (!product.available) throw new Invalid(`items[${i}]`, `${product.name} has sold out today.`);
    const qty = int(raw.qty, `items[${i}].qty`, { min: 1, max: 20, label: 'quantity' });
    lines.push({ slug: product.slug, name: product.name, unit: product.price, qty, total: money(product.price * qty) });
  }

  const subtotal = money(lines.reduce((s, l) => s + l.total, 0));

  let discount = 0;
  let promo = null;
  if (promoCode) {
    const code = String(promoCode).trim().toUpperCase();
    const rule = SHOP.promos[code];
    if (!rule) throw new Invalid('promo', `${code} is not a code we recognise.`);
    discount = money(rule.type === 'percent' ? (subtotal * rule.value) / 100 : Math.min(rule.value, subtotal));
    promo = { code, label: rule.label };
  }

  return { lines, subtotal, discount, promo, total: money(subtotal - discount) };
}

/** POST /api/orders/quote — live totals while the bag is open, nothing stored. */
router.post('/orders/quote', async (req, res, next) => {
  try {
    const { lines, subtotal, discount, promo, total } = await priceOrder(req.body.items, req.body.promo);
    res.json({ lines, subtotal, discount, promo, total, currency: SHOP.currency, symbol: SHOP.symbol });
  } catch (err) {
    next(err);
  }
});

/** POST /api/orders — place a pickup order. */
router.post('/orders', async (req, res, next) => {
  try {
    const state = openState();
    if (!state.open) throw new Invalid('shop', `We are ${state.reason}. Orders reopen with the shop.`);

    const slots = pickupSlots();
    const pickupAt = time(req.body.pickupAt, 'pickupAt');
    if (!slots.includes(pickupAt)) {
      throw new Invalid('pickupAt', 'That pickup time has passed. Choose another slot.');
    }

    const priced = await priceOrder(req.body.items, req.body.promo);

    const order = {
      id: makeId('CC'),
      customer: {
        name: str(req.body.name, 'name', { label: 'name', max: 60 }),
        phone: phone(req.body.phone),
      },
      note: req.body.note ? str(req.body.note, 'note', { max: 300, label: 'note' }) : '',
      items: priced.lines,
      subtotal: priced.subtotal,
      discount: priced.discount,
      promo: priced.promo,
      total: priced.total,
      pickupAt,
      status: 'received',
      placed: new Date().toISOString(),
    };

    await db.orders.insert(order);

    res.status(201).json({
      order,
      message: `Order ${order.id} is in. Ready for pickup at ${pickupAt}.`,
    });
  } catch (err) {
    next(err);
  }
});

/** GET /api/orders/:id — order tracking for the customer. */
router.get('/orders/:id', async (req, res, next) => {
  try {
    const order = await db.orders.find(req.params.id.toUpperCase());
    if (!order) return next(Object.assign(new Error('No order with that number.'), { status: 404 }));
    res.json(order);
  } catch (err) {
    next(err);
  }
});

export default router;