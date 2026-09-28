# Coffee Club

A café website split into two parts that can be deployed separately.

```
coffee-club/
├── backend/          Node + Express REST API
│   ├── src/
│   │   ├── server.js         entry point
│   │   ├── config.js         hours, address, prep time, promo codes
│   │   ├── database.js       PostgreSQL pool + schema
│   │   ├── db.js             data access layer over PostgreSQL
│   │   ├── validate.js       input checks + error messages
│   │   └── routes/           shop, orders, reservations, admin (incl. photo upload)
│   └── data/
│       ├── seed.json         starter menu text
│       └── product-images/   compact seed assets; npm run seed moves them into PostgreSQL
└── frontend/         static site — no build step, no framework
    ├── index.html            the public site
    ├── admin.html            staff counter view
    ├── css/                  style.css, admin.css
    ├── js/                   api.js, app.js, admin.js
    └── images/               shopfront image (product photos are stored in PostgreSQL)
```

## Run it

```bash
cd backend
npm install
npm run seed        # creates the tables (first run only) and loads the menu + photos
npm start
```

Open **http://localhost:4000** — the API serves the frontend in development, so
one command runs the whole site. The staff view is at `/admin.html`, and the
default key is `change-me` (set your own in `backend/.env`).

### Running them apart

The frontend is plain static files, so any host works (Netlify, Vercel, Nginx,
GitHub Pages). Point it at the API by setting one global before `app.js` loads:

```html
<script>window.API_BASE = 'https://api.your-domain.com';</script>
```

On the API side, set the matching origin and a real staff key:

```bash
PORT=4000 ADMIN_KEY=a-long-random-string FRONTEND_ORIGIN=https://your-domain.com npm start
```

## Changing things without touching code

| What | Where |
| --- | --- |
| Opening hours, address, phone, prep time | `backend/src/config.js` |
| Discount codes | `SHOP.promos` in `backend/src/config.js` |
| Add, edit or delete a menu item | the staff view at `/admin.html` — "**+ Add product**" or **Edit** / **Delete item** on any item |
| A product's photo | the staff view at `/admin.html` — **Upload image** / **Remove photo** on any item |
| Sold out / today's price | the staff view at `/admin.html` |

### The menu is entirely database-driven

Nothing about the menu is hardcoded in the frontend. Every product — name,
description, price, category, badge, availability, and photo — lives in
PostgreSQL. The public site (`index.html`) fetches the current menu from
`GET /api/menu` on every visit, and the category tabs at the top of the menu
are generated from whatever categories are actually in the database — add
a product in a new category (e.g. "Tea") from the admin view and a "Tea" tab
appears on the public site automatically, no code change involved.

Adding, editing or deleting a product in `/admin.html` writes straight to
the database, and the public site reflects it immediately on the next page
load (or the next time someone re-opens the menu). Deleting a product also
deletes its stored photo — nothing is left behind, and orders already placed
for that item keep their own saved copy of the name/price, so past orders
never break.

### Product photos

The site starts with **no product photos at all** — every item shows a plain
placeholder icon until a photo is added. Every photo lives in PostgreSQL
(`product_images`, as raw bytes), never as a file anyone can browse to, and
never as a temporary blob URL. The only way to add, change, or remove one is
through `/admin.html`, which is behind the staff key — a visitor to the
public site can never add, replace, or delete a photo. Accepted formats are
WEBP, JPEG and PNG, up to 3MB; the site shows a new photo immediately, with
no cache to clear.

## API

Public:

| Method | Path | Does |
| --- | --- | --- |
| GET | `/api/shop` | hours, address, open/closed now, free pickup slots |
| GET | `/api/menu?category=coffee\|bakes` | the menu |
| GET | `/api/menu/:slug` | one item |
| POST | `/api/orders/quote` | live totals for a bag, nothing saved |
| POST | `/api/orders` | place a pickup order |
| GET | `/api/orders/:id` | look up an order by its number |
| GET | `/api/reservations/availability?date=` | free times and seats left |
| POST | `/api/reservations` | book a table |
| POST | `/api/reservations/:id/cancel` | cancel a booking |
| GET · POST | `/api/reviews` | read reviews · leave one (held for approval) |
| POST | `/api/newsletter` | join the list, get a discount code |
| POST | `/api/contact` | send a message |

Staff — every request needs the header `x-admin-key`:

| Method | Path | Does |
| --- | --- | --- |
| GET | `/api/admin/summary` | today's counts and takings |
| GET | `/api/admin/orders` | all orders, newest first |
| PATCH | `/api/admin/orders/:id` | `{ "status": "making" }` |
| GET | `/api/admin/reservations` | all bookings |
| GET | `/api/admin/messages` | contact form messages |
| PATCH | `/api/admin/reviews/:id` | `{ "approved": true }` |
| POST | `/api/admin/menu` | multipart form (`name`, `price`, `category` required; `description`, `badge`, `available`, `image` optional) — adds a new item |
| PATCH | `/api/admin/menu/:slug` | JSON — any of `name`, `description`, `category`, `price`, `badge`, `available` |
| DELETE | `/api/admin/menu/:slug` | deletes the item and its photo entirely |
| POST | `/api/admin/menu/:slug/image` | multipart form, field `image` — uploads or replaces the product's photo |
| DELETE | `/api/admin/menu/:slug/image` | removes the photo; the item shows the placeholder until someone uploads another |

Errors always come back in the same shape, with a message written for the
person filling in the form:

```json
{ "error": "That slot is full. Pick a time half an hour either side.", "field": "time" }
```

## Notes

- **Prices are never trusted from the browser.** The order route re-reads every
  price from the stored menu, so editing the page cannot change the total.
- The bag lives in `localStorage`, but totals always come from the API.
- Writes are rate limited to 30 a minute per IP.
- **PostgreSQL** now stores everything: menu, product photos, orders,
  reservations, reviews, subscribers and messages. Set `DATABASE_URL` in
  `backend/.env` (see `backend/.env.example`). Tables are created
  automatically on first start; `npm run seed` loads the menu and copies the
  product photos from `frontend/images` into the database.
- No payment is taken online. Customers pay at the counter, which keeps the
  site out of card-handling territory.

## Vercel deployment

This project includes a Vercel serverless entry point and `vercel.json`.

1. Import the project into Vercel.
2. Add `DATABASE_URL` and a strong `ADMIN_KEY` as Vercel Environment Variables.
3. Deploy. The build runs `npm run seed` to create/update the database schema and starter menu.
4. The public site is `/`; the staff view is `/admin.html`.

Do not upload a real `.env` file or expose database credentials in source control. The included `.env.example` contains placeholders only.
