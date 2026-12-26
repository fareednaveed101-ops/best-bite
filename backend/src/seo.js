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
  const title = 'Coffee Club | Coffee Ordering & Booking Demo';
  const description = 'Explore a coffee shop website demo with an interactive menu, sample pickup orders and table booking. Try the Coffee Club experience with sample details.';
  const website = JSON.stringify({
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: SHOP.name + ' Demo',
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
  '/about-the-demo': {
    title: 'Coffee Shop Website Demo | Coffee Club',
    heading: 'About the Coffee Club website demo',
    description: 'Explore the Coffee Club coffee shop website demo, including its sample menu, pickup ordering and table booking features.',
    intro: 'Coffee Club is a demonstration of an interactive coffee shop website. The menu, prices, location and opening hours are sample data.',
    sections: [
      ['Explore the menu', 'The menu groups sample drinks and food by category. Each item shows a description, price and availability. The menu page also provides a readable overview of the available categories.'],
      ['Try the pickup flow', 'Add an available item to the bag on the homepage, choose a sample pickup time and review the total. Orders are demonstration submissions and do not arrange a real collection.'],
      ['Try table booking', 'The booking form lets you choose a date, time and party size and displays a reference after submission. Availability is based on the demo data. No real table is reserved.'],
      ['Use sample details', 'Please use fictional names and contact details when trying the forms. Demo submissions may be stored by the application.'],
    ],
    action: 'Explore the sample menu',
    href: '/menu',
  },
  '/coffee-pickup': {
    title: 'Coffee Pickup Demo | Coffee Club',
    heading: 'Coffee pickup ordering demo',
    description: 'Try the Coffee Club pickup ordering demo with sample menu items, a shopping bag and available pickup times.',
    intro: 'Try the sample pickup flow by choosing coffee or food, adding it to your bag and selecting an available demo time.',
    sections: [
      ['Choose your items', 'Browse the menu for drinks, pastries and food. Open the menu on the homepage to add available items to your bag. Items marked sold out cannot be added.'],
      ['Select a pickup time', 'Open your bag and choose from the available pickup slots. Slots depend on opening hours and preparation time. If the shop is closed, check the opening hours on the homepage before ordering.'],
      ['View the confirmation', 'Enter a fictional name and phone number at checkout. The demo displays an order reference and pickup time after submission. No real order is fulfilled.'],
    ],
    action: 'Open the ordering menu',
    href: '/#menu',
  },
  '/book-a-table': {
    title: 'Table Booking Demo | Coffee Club',
    heading: 'Coffee Club table booking demo',
    description: 'Try the Coffee Club table booking demo by choosing a sample date, time and party size.',
    intro: 'Use the demonstration booking form to choose a date, time and party size for up to ten guests.',
    sections: [
      ['Choose a date and time', 'Open the booking form and select a date and an available time. Availability depends on opening hours and the number of seats already reserved. If a slot is full, try a nearby time.'],
      ['Confirm the booking', 'Enter a fictional name and phone number along with the party size. The demo displays a reference for the selected date and time after submission.'],
      ['Review the reference', 'The reference identifies the demonstration booking. No real table is reserved.'],
    ],
    action: 'Open the booking form',
    href: '/#book',
  },
};

const demoNotice = `<div class="demo-notice">Coffee Club is a website demo. Use sample details for forms. <a href="/about-the-demo">About the demo</a></div>`;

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
${demoNotice}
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
    name: 'Coffee Club demo menu',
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
<title>Sample Coffee Menu | Coffee Club Demo</title>
<meta name="description" content="Browse the Coffee Club demo menu with sample coffee, cold drinks, pastries, food and prices. Explore the interactive ordering experience.">
<link rel="canonical" href="${html(origin)}/menu">
<meta property="og:type" content="website">
<meta property="og:title" content="Sample Coffee Menu | Coffee Club Demo">
<meta property="og:url" content="${html(origin)}/menu">
<meta property="og:description" content="Browse the Coffee Club demo menu and sample prices.">
<meta property="og:image" content="${html(origin)}/images/hero-can.webp">
<link rel="icon" type="image/png" sizes="96x96" href="/images/favicon.png">
<link rel="stylesheet" href="/css/style.css">
<script type="application/ld+json">${structured}</script>
</head><body>
<header class="head"><div class="shell head__in">
<a class="brand" href="/"><span class="brand__name">Coffee Club</span></a>
<nav class="head__nav menu-nav" aria-label="Main navigation"><a href="/">Home</a><a href="/coffee-pickup">Pickup</a><a href="/book-a-table">Book a table</a></nav>
</div></header>
${demoNotice}
<main class="shell band">
<div class="band__head"><h1>Coffee Club sample menu</h1>
<p>Browse the sample drinks, food and prices below. To try pickup ordering, return to the <a class="menu-page-link" href="/#menu">interactive menu</a>.</p></div>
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
