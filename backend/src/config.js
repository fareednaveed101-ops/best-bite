/**
 * Everything the shop owner is likely to want to change lives here:
 * opening hours, address, pickup timing and promo codes.
 */
export const SHOP = {
  name: 'Coffee Club',
  tagline: 'Fresh coffee, ready when you get here.',
  address: '14 Mill Lane, Faisalabad',
  phone: '+92 300 0000000',
  email: 'hello@coffeeclub.example',
  currency: 'USD',
  symbol: '$',
  /** 0 = Sunday. null = closed that day. Times are 24h, shop local time. */
  hours: {
    0: null,
    1: { open: '07:30', close: '16:30' },
    2: { open: '07:30', close: '16:30' },
    3: { open: '07:30', close: '16:30' },
    4: { open: '07:30', close: '16:30' },
    5: { open: '07:30', close: '17:30' },
    6: { open: '08:30', close: '17:30' },
  },
  /** Minutes we need before a pickup order is ready. */
  prepMinutes: 12,
  /** Pickup slots are offered every N minutes. */
  slotMinutes: 15,
  maxGuestsPerTable: 10,
  promos: {
    CLUB10: { type: 'percent', value: 10, label: '10% off your order' },
    FIRSTCUP: { type: 'fixed', value: 2, label: '$2 off your first order' },
  },
};

const ADMIN_KEY = process.env.ADMIN_KEY || 'change-me';
export const adminKey = () => ADMIN_KEY;

/**
 * The menu's categories, defined once here. The admin panel's category
 * picker and the public menu's filter tabs both read this list, so a
 * category is never hardcoded into a page — add one here and it shows
 * up everywhere. "value" is what gets stored on the product; "label"
 * is what people see.
 */
export const CATEGORIES = [
  { value: 'coffee', label: 'Coffee' },
  { value: 'tea', label: 'Tea' },
  { value: 'cold-drinks', label: 'Cold Drinks' },
  { value: 'pastries', label: 'Pastries' },
  { value: 'sandwiches', label: 'Sandwiches' },
  { value: 'desserts', label: 'Desserts' },
  { value: 'other', label: 'Other' },
];

const hhmm = (s) => { const [h, m] = s.split(':').map(Number); return h * 60 + m; };
const pad = (n) => String(n).padStart(2, '0');
const fromMinutes = (m) => `${pad(Math.floor(m / 60) % 24)}:${pad(m % 60)}`;

/** Is the shop serving right now? Returns status plus the day's hours. */
export function openState(now = new Date()) {
  const today = SHOP.hours[now.getDay()];
  const mins = now.getHours() * 60 + now.getMinutes();
  if (!today) return { open: false, reason: 'closed today', today: null };
  if (mins < hhmm(today.open)) return { open: false, reason: `opens at ${today.open}`, today };
  if (mins >= hhmm(today.close)) return { open: false, reason: 'closed for today', today };
  const left = hhmm(today.close) - mins;
  return { open: true, reason: left <= 45 ? `closing in ${left} min` : `open until ${today.close}`, today, minutesLeft: left };
}

/** The next few pickup times we can realistically promise. */
export function pickupSlots(now = new Date(), count = 6) {
  const today = SHOP.hours[now.getDay()];
  if (!today) return [];
  const close = hhmm(today.close);
  let t = Math.max(hhmm(today.open), now.getHours() * 60 + now.getMinutes() + SHOP.prepMinutes);
  t = Math.ceil(t / SHOP.slotMinutes) * SHOP.slotMinutes;
  const out = [];
  while (t <= close - 5 && out.length < count) { out.push(fromMinutes(t)); t += SHOP.slotMinutes; }
  return out;
}

export const money = (n) => Math.round(n * 100) / 100;
