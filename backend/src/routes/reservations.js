import { Router } from 'express';
import { db, makeId } from '../db.js';
import { SHOP } from '../config.js';
import { str, phone, int, time, date, Invalid } from '../validate.js';

const router = Router();

/** How many people we can seat in one 30-minute window. */
const CAPACITY = 24;

/** GET /api/reservations/availability?date=YYYY-MM-DD */
router.get('/reservations/availability', async (req, res, next) => {
  try {
    const day = date(req.query.date, 'date');
    const hours = SHOP.hours[new Date(`${day}T00:00:00`).getDay()];
    if (!hours) return res.json({ date: day, open: false, slots: [] });

    const toMin = (s) => { const [h, m] = s.split(':').map(Number); return h * 60 + m; };
    const slots = [];
    for (let t = toMin(hours.open); t <= toMin(hours.close) - 60; t += 30) {
      const at = `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`;
      const load = await db.reservations.windowLoad(day, at);
      slots.push({ time: at, seatsLeft: Math.max(0, CAPACITY - load) });
    }
    res.json({ date: day, open: true, slots });
  } catch (err) {
    next(err);
  }
});

/** POST /api/reservations — book a table. */
router.post('/reservations', async (req, res, next) => {
  try {
    const day = date(req.body.date);
    const at = time(req.body.time);
    const guests = int(req.body.guests, 'guests', { min: 1, max: SHOP.maxGuestsPerTable, label: 'party size' });

    const hours = SHOP.hours[new Date(`${day}T00:00:00`).getDay()];
    if (!hours) throw new Invalid('date', 'We are closed that day. Try another.');
    if (at < hours.open || at > hours.close) {
      throw new Invalid('time', `On that day we are open ${hours.open} to ${hours.close}.`);
    }
    const load = await db.reservations.windowLoad(day, at);
    if (load + guests > CAPACITY) {
      throw new Invalid('time', 'That slot is full. Pick a time half an hour either side.');
    }

    const booking = {
      id: makeId('TB'),
      name: str(req.body.name, 'name', { label: 'name', max: 60 }),
      phone: phone(req.body.phone),
      date: day,
      time: at,
      guests,
      note: req.body.note ? str(req.body.note, 'note', { max: 300, label: 'note' }) : '',
      status: 'confirmed',
      created: new Date().toISOString(),
    };

    await db.reservations.insert(booking);

    res.status(201).json({
      reservation: booking,
      message: `Table for ${guests} held at ${at} on ${day}. Reference ${booking.id}.`,
    });
  } catch (err) {
    next(err);
  }
});

/** POST /api/reservations/:id/cancel */
router.post('/reservations/:id/cancel', async (req, res, next) => {
  try {
    const booking = await db.reservations.find(req.params.id.toUpperCase());
    if (!booking) return next(Object.assign(new Error('No booking with that reference.'), { status: 404 }));
    const cancelled = await db.reservations.cancel(booking.id);
    res.json({ reservation: cancelled, message: 'Booking cancelled. The table is back in the pool.' });
  } catch (err) {
    next(err);
  }
});

export default router;