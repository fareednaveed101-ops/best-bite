/**
 * Small validation helpers. Every message is written for the person
 * filling in the form, not for the developer.
 */
export class Invalid extends Error {
  constructor(field, message) { super(message); this.field = field; this.status = 400; }
}

const clean = (v) => (typeof v === 'string' ? v.trim() : '');

export function str(value, field, { min = 1, max = 200, label } = {}) {
  const v = clean(value);
  const name = label || field;
  if (v.length < min) throw new Invalid(field, `Add your ${name}.`);
  if (v.length > max) throw new Invalid(field, `Keep your ${name} under ${max} characters.`);
  return v;
}

export function phone(value, field = 'phone') {
  const v = clean(value);
  if (!/^[+\d][\d\s\-()]{6,19}$/.test(v)) throw new Invalid(field, 'Add a phone number we can reach you on.');
  return v;
}

export function email(value, field = 'email') {
  const v = clean(value).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v)) throw new Invalid(field, 'That email address looks incomplete.');
  return v;
}

export function int(value, field, { min = 1, max = 99, label } = {}) {
  const n = Number(value);
  if (!Number.isInteger(n) || n < min || n > max) {
    throw new Invalid(field, `Choose a ${label || field} between ${min} and ${max}.`);
  }
  return n;
}

export function time(value, field = 'time') {
  const v = clean(value);
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(v)) throw new Invalid(field, 'Pick a time.');
  return v;
}

export function date(value, field = 'date') {
  const v = clean(value);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v) || Number.isNaN(Date.parse(v))) throw new Invalid(field, 'Pick a date.');
  const day = new Date(`${v}T00:00:00`);
  const today = new Date(); today.setHours(0, 0, 0, 0);
  if (day < today) throw new Invalid(field, 'That date has already passed.');
  return v;
}
