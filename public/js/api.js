/**
 * One place that knows how to talk to the backend.
 *
 * If the frontend is served by the API itself, leave API_BASE empty.
 * If you host them apart, set it to the API origin, e.g.
 *   window.API_BASE = 'https://api.coffeeclub.example';
 */
window.API_BASE = window.API_BASE || '';

/** Thrown for any non-2xx reply, carrying the field the backend blamed. */
class ApiError extends Error {
  constructor(message, field, status) {
    super(message);
    this.field = field;
    this.status = status;
  }
}
window.ApiError = ApiError;

async function request(path, { method = 'GET', body, headers = {} } = {}) {
  const isForm = body instanceof FormData;
  let res;
  try {
    res = await fetch(`${window.API_BASE}/api${path}`, {
      method,
      // For FormData, the browser sets its own Content-Type with the
      // multipart boundary — sending one ourselves would break the upload.
      headers: { ...(body && !isForm ? { 'Content-Type': 'application/json' } : {}), ...headers },
      body: isForm ? body : body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError('Cannot reach the kitchen. Check your connection and try again.', null, 0);
  }

  const payload = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(payload.error || 'Something went wrong.', payload.field, res.status);
  return payload;
}

window.api = {
  shop: () => request('/shop'),
  menu: () => request('/menu'),
  reviews: () => request('/reviews'),
  quote: (items, promo) => request('/orders/quote', { method: 'POST', body: { items, promo } }),
  placeOrder: (payload) => request('/orders', { method: 'POST', body: payload }),
  availability: (date) => request(`/reservations/availability?date=${encodeURIComponent(date)}`),
  book: (payload) => request('/reservations', { method: 'POST', body: payload }),
  subscribe: (email) => request('/newsletter', { method: 'POST', body: { email } }),

  admin: {
    summary: (key) => request('/admin/summary', { headers: { 'x-admin-key': key } }),
    orders: (key) => request('/admin/orders', { headers: { 'x-admin-key': key } }),
    reservations: (key) => request('/admin/reservations', { headers: { 'x-admin-key': key } }),
    setOrderStatus: (key, id, status) =>
      request(`/admin/orders/${id}`, { method: 'PATCH', body: { status }, headers: { 'x-admin-key': key } }),
    setMenuItem: (key, slug, patch) =>
      request(`/admin/menu/${slug}`, { method: 'PATCH', body: patch, headers: { 'x-admin-key': key } }),
    createProduct: (key, fields, file) => {
      const form = new FormData();
      Object.entries(fields).forEach(([k, v]) => form.append(k, v));
      if (file) form.append('image', file);
      return request('/admin/menu', { method: 'POST', body: form, headers: { 'x-admin-key': key } });
    },
    deleteProduct: (key, slug) =>
      request(`/admin/menu/${slug}`, { method: 'DELETE', headers: { 'x-admin-key': key } }),
    uploadImage: (key, slug, file) => {
      const form = new FormData();
      form.append('image', file);
      return request(`/admin/menu/${slug}/image`, { method: 'POST', body: form, headers: { 'x-admin-key': key } });
    },
    deleteImage: (key, slug) =>
      request(`/admin/menu/${slug}/image`, { method: 'DELETE', headers: { 'x-admin-key': key } }),
  },
};
