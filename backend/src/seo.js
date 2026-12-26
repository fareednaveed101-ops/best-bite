import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { db } from './db.js';
import { SHOP } from './config.js';

const DEFAULT_SITE = 'https://coffeeclub-seven.vercel.app';

function siteOrigin() {
  const url = new URL(process.env.SITE_URL || DEFAULT_SITE);
  return url.origin;
}

function html(value) {
  return String(value ?? '').replace(/[&<>"']/g, (character) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[character]);
}

function metadata(origin) {
  const title = 'Coffee Club | Coffee Menu, Pickup & Table Booking';
  const description = 'Explore the Coffee Club menu, order coffee and fresh bakes for pickup, or book a table. See opening hours and visit details.';
  const website = JSON.stringify({
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: SHOP.name,
    url: origin + '/',
  }).replace(/</g, '\\u003c');
  return `<link rel="canonical" href="${html(origin)}/">
<meta property="og:type" content="website">
<meta property="og:title" content="${html(title)}">
<meta property="og:description" content="${html(description)}">
<meta property="og:url" content="${html(origin)}/">
<meta property="og:image" content="${html(origin)}/images/hero-can.webp">
<meta name="twitter:card" content="summary_large_image">
<script type="application/ld+json">${website}</script>`;
}

function menuCards(products) {
  return products.map((product) => `<li class="item">
  <div class="item__shot">${product.image
    ? `<img src="${html(product.image)}" alt="${html(product.alt || product.name)}" loading="lazy">`
    : '<div class="noimg" aria-hidden="true"><span>☕</span></div>'}</div>
  <div class="item__body">
    <span class="item__cat">${html(product.category)}</span>
    <h3>${html(product.name)}</h3>
    <p>${html(product.description)}</p>
    <div class="item__foot"><span class="price">${html(SHOP.symbol)}${Number(product.price).toFixed(2)}</span>
    ${product.available ? '' : '<span>Sold out today</span>'}</div>
  </div>
</li>`).join('');
}

function categoryId(category) {
  return 'category-' + String(category).toLowerCase().replace(/[^a-z0-9]+/g, '-');
}

const servicePages = {
  '/coffee-pickup': {
    title: 'Coffee Pickup Orders | Coffee Club',
    heading: 'Coffee pickup orders',
    description: 'Learn how to choose coffee and food from the Coffee Club menu, select a pickup time and place an order.',
    intro: 'Choose coffee and food from the menu, add items to your bag and select an available pickup time before placing your order.',
    sections: [
      ['Choose your items', 'Browse the menu for drinks, pastries and food. Open the menu on the homepage to add available items to your bag. Items marked sold out cannot be added.'],
      ['Select a pickup time', 'Open your bag and choose from the available pickup slots. Slots depend on opening hours and preparation time. If the shop is closed, check the opening hours on the homepage before ordering.'],
      ['Place and collect your order', 'Enter the name and phone number requested at checkout. After placing the order, keep the order reference and pickup time shown in the confirmation. Collect your order at the counter.'],
    ],
    action: 'Open the ordering menu',
    href: '/#menu',
  },
  '/book-a-table': {
    title: 'Book a Table | Coffee Club',
    heading: 'Book a table at Coffee Club',
    description: 'Find out how to book a Coffee Club table for up to ten guests and check available times.',
    intro: 'Use the table booking form to choose a date, time and party size for up to ten guests.',
    sections: [
      ['Choose a date and time', 'Open the booking form and select a date and an available time. Availability depends on opening hours and the number of seats already reserved. If a slot is full, try a nearby time.'],
      ['Confirm the booking', 'Enter your name, phone number and party size. Submit the form and keep the reference number displayed in the confirmation. The booking is for the date and time you selected.'],
      ['Keep your reference', 'Save the booking reference shown after confirmation. If you need to ask about your reservation, have that reference ready when contacting the shop.'],
    ],
    action: 'Open the booking form',
    href: '/#book',
  },
};

function servicePage(origin, path, page) {
  const breadcrumbs = JSON.stringify({
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Coffee Club', item: origin + '/' },
      { '@type': 'ListItem', position: 2, name: page.heading, item: origin + path },
    ],
  }).replace(/</g, '\\u003c');
  const sections = page.sections.map(([heading, text]) =>
    `<section class="menu-section"><h2>${html(heading)}</h2><p>${html(text)}</p></section>`
  ).join('');
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${html(page.title)}</title><meta name="description" content="${html(page.description)}">
<link rel="canonical" href="${html(origin + path)}">
<meta property="og:type" content="website"><meta property="og:title" content="${html(page.title)}">
<meta property="og:description" content="${html(page.description)}"><meta property="og:url" content="${html(origin + path)}">
<meta property="og:image" content="${html(origin)}/images/hero-can.webp"><meta name="twitter:card" content="summary_large_image">
<link rel="icon" type="image/png" sizes="96x96" href="/images/favicon.png"><link rel="stylesheet" href="/css/style.css">
<script type="application/ld+json">${breadcrumbs}</script></head><body>
<header class="head"><div class="shell head__in"><a class="brand" href="/"><span class="brand__name">Coffee Club</span></a>
<nav class="head__nav menu-nav" aria-label="Main navigation"><a href="/menu">Menu</a><a href="/coffee-pickup">Pickup</a><a href="/book-a-table">Book a table</a></nav></div></header>
<main class="shell band"><nav aria-label="Breadcrumb"><a class="menu-page-link" href="/">Home</a> · ${html(page.heading)}</nav>
<div class="band__head"><h1>${html(page.heading)}</h1><p>${html(page.intro)}</p></div>
<p><a class="btn btn--gold" href="${html(page.href)}">${html(page.action)}</a></p>
${sections}
<p><a class="menu-page-link" href="/menu">View the full menu</a> · <a class="menu-page-link" href="/">Home and opening hours</a></p>
</main></body></html>`;
}

function menuPage(origin, products) {
  const groups = new Map();
  for (const product of products) {
    if (!groups.has(product.category)) groups.set(product.category, []);
    groups.get(product.category).push(product);
  }
  const sections = [...groups.entries()];
  const label = (category) => String(category).replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
  const index = sections.map(([category]) =>
    `<a class="menu-page-link" href="#${categoryId(category)}">${html(label(category))}</a>`
  ).join('');
  const content = sections.map(([category, items]) => `<section class="menu-section" id="${categoryId(category)}">
    <h2>${html(label(category))}</h2><ul class="grid">${menuCards(items)}</ul>
  </section>`).join('');
  const structured = JSON.stringify({
    '@context': 'https://schema.org',
    '@type': 'Menu',
    name: 'Coffee Club menu',
    url: origin + '/menu',
    hasMenuSection: sections.map(([category, items]) => ({
      '@type': 'MenuSection',
      name: label(category),
      hasMenuItem: items.map((item) => ({
        '@type': 'MenuItem',
        name: item.name,
        description: item.description,
        offers: { '@type': 'Offer', price: item.price, priceCurrency: SHOP.currency },
      })),
    })),
  }).replace(/</g, '\\u003c');
  return `<!doctype html>
<html lang="en"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Coffee Menu | Coffee Club</title>
<meta name="description" content="Browse the Coffee Club coffee, cold drinks, pastries and food menu with current prices. Visit the homepage to order for pickup or book a table.">
<link rel="canonical" href="${html(origin)}/menu">
<meta property="og:type" content="website">
<meta property="og:title" content="Coffee Menu | Coffee Club">
<meta property="og:url" content="${html(origin)}/menu">
<meta property="og:description" content="Browse the Coffee Club menu and prices.">
<meta property="og:image" content="${html(origin)}/images/hero-can.webp">
<link rel="icon" type="image/png" sizes="96x96" href="/images/favicon.png">
<link rel="stylesheet" href="/css/style.css">
<script type="application/ld+json">${structured}</script>
</head><body>
<header class="head"><div class="shell head__in">
<a class="brand" href="/"><span class="brand__name">Coffee Club</span></a>
<nav class="head__nav menu-nav" aria-label="Main navigation"><a href="/">Home</a><a href="/coffee-pickup">Pickup</a><a href="/book-a-table">Book a table</a></nav>
</div></header>
<main class="shell band">
<div class="band__head"><h1>Coffee Club menu</h1>
<p>Browse our drinks and food below. To order for pickup, return to the <a class="menu-page-link" href="/#menu">interactive menu</a>.</p></div>
<nav class="menu-index" aria-label="Menu categories">${index}</nav>
${content}
<p><a class="menu-page-link" href="/#book">Book a table</a> · <a class="menu-page-link" href="/">Back to Coffee Club</a></p>
</main></body></html>`;
}

export function installSeoRoutes(app, frontend) {
  app.get('/robots.txt', (req, res) => {
    res.type('text/plain').send(`User-agent: *\nAllow: /\nDisallow: /api/\nAllow: /api/images/products/\nDisallow: /admin.html\nSitemap: ${siteOrigin()}/sitemap.xml\n`);
  });
  app.get('/sitemap.xml', (req, res) => {
    const origin = html(siteOrigin());
    res.type('application/xml').send(`<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${['/', '/menu', ...Object.keys(servicePages)].map(path => `<url><loc>${origin}${path}</loc></url>`).join('')}</urlset>`);
  });
  for (const [path, page] of Object.entries(servicePages)) {
    app.get(path, (req, res) => res.type('html').send(servicePage(siteOrigin(), path, page)));
  }
  app.get('/menu', async (req, res, next) => {
    try {
      const products = await db.products.list();
      res.type('html').send(menuPage(siteOrigin(), products));
    } catch (error) {
      next(error);
    }
  });
  app.get('/index.html', (req, res) => res.redirect(301, '/'));
  app.get('/', async (req, res, next) => {
    try {
      let page = await readFile(join(frontend, 'index.html'), 'utf8');
      page = page.replace('<!-- SEO: site metadata -->', metadata(siteOrigin()));
      try {
        const products = await db.products.list();
        if (products.length) {
          page = page.replace(
            /(<ul class="grid" id="grid" aria-live="polite">)[\s\S]*?(<\/ul>)/,
            (_, start, end) => start + menuCards(products) + end,
          );
        }
      } catch {
        // Keep the original page available if the menu database is unavailable.
      }
      res.type('html').send(page);
    } catch (error) {
      next(error);
    }
  });
}
