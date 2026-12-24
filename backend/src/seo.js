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
<nav class="head__nav menu-nav" aria-label="Main navigation"><a href="/">Home</a><a href="/#book">Book a table</a></nav>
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
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>${origin}/</loc></url><url><loc>${origin}/menu</loc></url></urlset>`);
  });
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
