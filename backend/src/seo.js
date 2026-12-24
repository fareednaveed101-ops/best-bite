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

export function installSeoRoutes(app, frontend) {
  app.get('/robots.txt', (req, res) => {
    res.type('text/plain').send(`User-agent: *\nAllow: /\nDisallow: /api/\nDisallow: /admin.html\nSitemap: ${siteOrigin()}/sitemap.xml\n`);
  });
  app.get('/sitemap.xml', (req, res) => {
    res.type('application/xml').send(`<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>${html(siteOrigin())}/</loc></url></urlset>`);
  });
  app.get(['/', '/index.html'], async (req, res, next) => {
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
