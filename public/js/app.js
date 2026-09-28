/* =====================================================================
   Coffee Club — page behaviour.
   The bag lives in localStorage; every total comes back from the API so
   the browser can never talk itself into a cheaper price.
   ===================================================================== */
(() => {
  'use strict';

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const BAG_KEY = 'cc.bag.v1';

  const state = {
    shop: null,
    products: [],
    filter: 'all',
    bag: load(),
    promo: '',
    quote: null,
  };

  function load() {
    try { return JSON.parse(localStorage.getItem(BAG_KEY)) || {}; } catch { return {}; }
  }
  function persist() {
    try { localStorage.setItem(BAG_KEY, JSON.stringify(state.bag)); } catch { /* private mode */ }
  }

  const price = (n) => `${state.shop?.symbol || '$'}${Number(n).toFixed(2)}`;
  const bagItems = () => Object.entries(state.bag).map(([slug, qty]) => ({ slug, qty }));
  const bagCount = () => Object.values(state.bag).reduce((a, b) => a + b, 0);

  const CATEGORY_ICON = {
    coffee: '☕', tea: '🍵', pastries: '🥐', bakes: '🥐',
    sandwiches: '🥪', desserts: '🍰', 'cold drinks': '🥤',
  };
  const categoryIcon = (category) => CATEGORY_ICON[String(category || '').toLowerCase()] || '🍽️';

  /* ---------------------------------------------------------- toast */
  let toastTimer;
  function toast(message) {
    const el = $('#toast');
    el.textContent = message;
    el.classList.add('on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('on'), 2600);
  }

  /* ---------------------------------------------------------- form errors */
  function clearErrors(form) {
    $$('.err', form).forEach((e) => { e.textContent = ''; e.classList.remove('on'); });
    $$('.field', form).forEach((f) => f.classList.remove('bad'));
  }
  function showError(form, err) {
    const target = err.field ? $(`[data-err="${err.field}"]`, form) : null;
    if (target) {
      target.textContent = err.message;
      target.classList.add('on');
      target.closest('.field')?.classList.add('bad');
      target.scrollIntoView({ block: 'center', behavior: 'smooth' });
    } else {
      say(form, err.message, false);
    }
  }
  function say(form, message, ok) {
    const out = $('.result', form);
    if (!out) return toast(message);
    out.textContent = message;
    out.className = `result on ${ok ? 'ok' : 'no'}`;
  }

  /* ---------------------------------------------------------- header */
  const head = $('#head');
  addEventListener('scroll', () => head.classList.toggle('stuck', scrollY > 8), { passive: true });

  const menuBtn = $('#menuBtn');
  const mobnav = $('#mobnav');
  menuBtn.addEventListener('click', () => {
    const open = menuBtn.getAttribute('aria-expanded') === 'true';
    menuBtn.setAttribute('aria-expanded', String(!open));
    mobnav.classList.toggle('open', !open);
  });
  $$('#mobnav a').forEach((a) => a.addEventListener('click', () => {
    menuBtn.setAttribute('aria-expanded', 'false');
    mobnav.classList.remove('open');
  }));

  /* ---------------------------------------------------------- shop details */
  function paintShop(shop) {
    state.shop = shop;

    const chip = $('#status');
    chip.dataset.state = shop.status.open ? 'open' : 'shut';
    $('#statusText').textContent = shop.status.open
      ? `Open now — ${shop.status.reason}`
      : `Closed — ${shop.status.reason}`;

    const today = shop.hours[new Date().getDay()];
    $('#heroHours').textContent = today ? `${today.open} – ${today.close}` : 'Closed today';
    $('#heroAddr').textContent = shop.address.split(',')[0];

    $('#findAddr').textContent = shop.address;
    const phone = $('#findPhone');
    phone.textContent = shop.phone;
    phone.href = `tel:${shop.phone.replace(/\s/g, '')}`;

    const todayIndex = new Date().getDay();
    $('#hoursBody').innerHTML = [1, 2, 3, 4, 5, 6, 0].map((d) => {
      const h = shop.hours[d];
      return `<tr class="${d === todayIndex ? 'now' : ''}">
        <td>${DAYS[d]}</td>
        <td>${h ? `${h.open} – ${h.close}` : 'Closed'}</td>
      </tr>`;
    }).join('');

    const slots = $('#pickupAt');
    slots.innerHTML = shop.pickupSlots.length
      ? shop.pickupSlots.map((t) => `<option value="${t}">${t}</option>`).join('')
      : '<option value="">No slots left today</option>';
  }

  /* ---------------------------------------------------------- menu */
  function paintMenu() {
    const grid = $('#grid');
    const items = state.filter === 'all'
      ? state.products
      : state.products.filter((p) => p.category === state.filter);

    if (!items.length) {
      grid.innerHTML = '<li class="hint">Nothing here right now. Try another section.</li>';
      return;
    }

    grid.innerHTML = items.map((p) => `
      <li class="item">
        <div class="item__shot">
          ${p.image
            ? `<img src="${p.image}" alt="${p.alt}" loading="lazy" decoding="async">`
            : `<div class="noimg" aria-hidden="true"><span>${categoryIcon(p.category)}</span></div>`}
          ${p.badge && p.available ? `<span class="item__badge">${p.badge}</span>` : ''}
          ${p.available ? '' : '<span class="item__out">Sold out today</span>'}
        </div>
        <div class="item__body">
          <span class="item__cat">${p.category}</span>
          <h3>${p.name}</h3>
          <p>${p.description}</p>
          <div class="item__foot">
            <span class="price">${price(p.price)}</span>
            <button class="add" type="button" data-add="${p.slug}" ${p.available ? '' : 'disabled'}>
              ${p.available ? 'Add' : 'Sold out'}
            </button>
          </div>
        </div>
      </li>`).join('');
  }

  /** One tab per distinct category actually in the menu, "Everything" always first. */
  function paintTabs() {
    const tabs = $('#tabs');
    const categories = [...new Set(state.products.map((p) => p.category))].sort((a, b) => a.localeCompare(b));
    const extra = categories.map((c) => `<button role="tab" aria-selected="false" data-filter="${c}">${c}</button>`).join('');
    tabs.innerHTML = `<button role="tab" aria-selected="true" data-filter="all">Everything</button>${extra}`;
    $$('.tabs button', tabs).forEach((tab) => tab.addEventListener('click', () => {
      $$('.tabs button', tabs).forEach((t) => t.setAttribute('aria-selected', String(t === tab)));
      state.filter = tab.dataset.filter;
      paintMenu();
    }));
  }

  document.addEventListener('click', (e) => {
    const slug = e.target.closest('[data-add]')?.dataset.add;
    if (!slug) return;
    state.bag[slug] = (state.bag[slug] || 0) + 1;
    persist();
    const item = state.products.find((p) => p.slug === slug);
    toast(`${item.name} added`);
    $('#bagBtn').classList.add('pulse');
    setTimeout(() => $('#bagBtn').classList.remove('pulse'), 500);
    refreshBag();
  });

  /* ---------------------------------------------------------- bag */
  const bag = $('#bag');
  const scrim = $('#scrim');

  function openBag(open) {
    bag.classList.toggle('open', open);
    bag.setAttribute('aria-hidden', String(!open));
    scrim.hidden = !open;
    document.body.classList.toggle('locked', open);
    $('#bagBtn').setAttribute('aria-expanded', String(open));
    if (open) $('#bagClose').focus();
  }
  $('#bagBtn').addEventListener('click', () => openBag(!bag.classList.contains('open')));
  $('#bagClose').addEventListener('click', () => openBag(false));
  scrim.addEventListener('click', () => openBag(false));
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && bag.classList.contains('open')) openBag(false); });

  /** Redraw the bag and ask the API for the real totals. */
  async function refreshBag() {
    const items = bagItems();
    $('#bagCount').textContent = String(bagCount());
    $('#bagEmpty').hidden = items.length > 0;
    $('#bagFoot').hidden = items.length === 0;

    $('#bagList').innerHTML = items.map(({ slug, qty }) => {
      const p = state.products.find((x) => x.slug === slug);
      if (!p) return '';
      return `<li>
        ${p.image
          ? `<img src="${p.image}" alt="" loading="lazy">`
          : `<div class="noimg noimg--sm" aria-hidden="true"><span>${categoryIcon(p.category)}</span></div>`}
        <div>
          <div class="bag__name">${p.name}</div>
          <div class="bag__unit">${price(p.price)} each</div>
        </div>
        <span class="qty">
          <button type="button" data-step="-1" data-slug="${slug}" aria-label="One less ${p.name}">&minus;</button>
          <span>${qty}</span>
          <button type="button" data-step="1" data-slug="${slug}" aria-label="One more ${p.name}">+</button>
        </span>
      </li>`;
    }).join('');

    if (!items.length) { state.quote = null; return; }

    try {
      state.quote = await window.api.quote(items, state.promo || undefined);
      $('#promoErr').classList.remove('on');
      paintTotals();
    } catch (err) {
      if (err.field === 'promo') {
        state.promo = '';
        $('#promoErr').textContent = err.message;
        $('#promoErr').classList.add('on');
        state.quote = await window.api.quote(items).catch(() => null);
        paintTotals();
      } else {
        toast(err.message);
      }
    }
  }

  function paintTotals() {
    if (!state.quote) return;
    const { subtotal, discount, promo, total } = state.quote;
    $('#totals').innerHTML = `
      <div><dt>Subtotal</dt><dd>${price(subtotal)}</dd></div>
      ${discount ? `<div class="off"><dt>${promo.code} — ${promo.label}</dt><dd>-${price(discount)}</dd></div>` : ''}
      <div class="sum"><dt>To pay at the counter</dt><dd>${price(total)}</dd></div>`;
  }

  $('#bagList').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-step]');
    if (!btn) return;
    const { slug, step } = btn.dataset;
    const next = (state.bag[slug] || 0) + Number(step);
    if (next <= 0) delete state.bag[slug]; else state.bag[slug] = Math.min(next, 20);
    persist();
    refreshBag();
  });

  $('#promoBtn').addEventListener('click', () => {
    state.promo = $('#promoInput').value.trim().toUpperCase();
    refreshBag();
  });

  /* ---------------------------------------------------------- checkout */
  $('#orderForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const form = e.currentTarget;
    clearErrors(form);
    const btn = $('#placeBtn');
    btn.disabled = true;
    btn.textContent = 'Sending…';

    const data = Object.fromEntries(new FormData(form));
    try {
      const { order } = await window.api.placeOrder({
        items: bagItems(),
        promo: state.promo || undefined,
        name: data.name,
        phone: data.phone,
        pickupAt: data.pickupAt,
      });
      state.bag = {};
      state.promo = '';
      persist();
      form.reset();
      await refreshBag();
      openBag(false);
      confirmOrder(order);
    } catch (err) {
      showError(form, err);
    } finally {
      btn.disabled = false;
      btn.textContent = 'Place order';
    }
  });

  /** Replaces the bag contents with the order number, so it is easy to screenshot. */
  function confirmOrder(order) {
    $('#bagEmpty').hidden = true;
    $('#bagFoot').hidden = true;
    $('#bagList').innerHTML = `
      <li style="display:block">
        <div class="result on ok">
          <strong>Order ${order.id}</strong><br>
          Ready at ${order.pickupAt}. Pay at the counter: ${price(order.total)}.<br>
          Show this number when you arrive.
        </div>
      </li>`;
    openBag(true);
    toast(`Order ${order.id} placed`);
  }

  /* ---------------------------------------------------------- reviews */
  function paintReviews({ items, average, count }) {
    $('#reviewAvg').textContent = count
      ? `${average} out of 5, from ${count} people who left a note in the shop.`
      : 'No reviews yet.';
    $('#quotes').innerHTML = items.slice(0, 4).map((r) => `
      <li>
        <p class="stars" aria-label="${r.rating} out of 5">${'★'.repeat(r.rating)}${'☆'.repeat(5 - r.rating)}</p>
        <blockquote>${r.text}</blockquote>
        <footer>${r.name} · ${new Date(r.date).toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</footer>
      </li>`).join('');
  }

  /* ---------------------------------------------------------- booking */
  const bookForm = $('#bookForm');
  const dateInput = $('#bookDate');
  let chosenTime = '';

  (function setUpBooking() {
    const today = new Date();
    const iso = (d) => d.toISOString().slice(0, 10);
    dateInput.min = iso(today);
    const max = new Date(today); max.setDate(max.getDate() + 60);
    dateInput.max = iso(max);
    dateInput.value = iso(today);

    $('#bookGuests').innerHTML = Array.from({ length: 10 }, (_, i) =>
      `<option value="${i + 1}"${i === 1 ? ' selected' : ''}>${i + 1} ${i === 0 ? 'person' : 'people'}</option>`).join('');
  })();

  async function loadSlots() {
    const wrap = $('#bookSlots');
    chosenTime = '';
    wrap.innerHTML = '<p class="hint">Looking for free tables…</p>';
    try {
      const { open, slots } = await window.api.availability(dateInput.value);
      if (!open) { wrap.innerHTML = '<p class="hint">We are closed that day. Try another date.</p>'; return; }
      wrap.innerHTML = slots.map((s) => `
        <button class="slot" type="button" role="radio" aria-pressed="false"
          data-time="${s.time}" ${s.seatsLeft <= 0 ? 'disabled' : ''}
          title="${s.seatsLeft} seats left">${s.time}</button>`).join('');
    } catch (err) {
      wrap.innerHTML = `<p class="hint">${err.message}</p>`;
    }
  }

  dateInput.addEventListener('change', loadSlots);
  $('#bookSlots').addEventListener('click', (e) => {
    const btn = e.target.closest('.slot');
    if (!btn || btn.disabled) return;
    $$('.slot').forEach((s) => s.setAttribute('aria-pressed', String(s === btn)));
    chosenTime = btn.dataset.time;
  });

  bookForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    clearErrors(bookForm);
    if (!chosenTime) {
      return showError(bookForm, { field: 'time', message: 'Choose a time from the list.' });
    }
    const data = Object.fromEntries(new FormData(bookForm));
    const btn = $('button[type="submit"]', bookForm);
    btn.disabled = true;
    try {
      const res = await window.api.book({ ...data, time: chosenTime, guests: Number(data.guests) });
      say(bookForm, res.message, true);
      bookForm.reset();
      dateInput.value = new Date().toISOString().slice(0, 10);
      loadSlots();
    } catch (err) {
      showError(bookForm, err);
    } finally {
      btn.disabled = false;
    }
  });

  /* ---------------------------------------------------------- newsletter */
  $('#subForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const form = e.currentTarget;
    clearErrors(form);
    try {
      const res = await window.api.subscribe($('#subEmail').value);
      say(form, `${res.message} Code: ${res.code}`, true);
      form.reset();
    } catch (err) {
      say(form, err.message, false);
    }
  });

  /* ---------------------------------------------------------- start */
  (async function start() {
    try {
      const [shop, menu, reviews] = await Promise.all([
        window.api.shop(),
        window.api.menu(),
        window.api.reviews(),
      ]);
      paintShop(shop);
      state.products = menu.items;
      paintTabs();
      paintMenu();
      paintReviews(reviews);
      loadSlots();
      // Drop anything that left the menu since the bag was saved.
      Object.keys(state.bag).forEach((slug) => {
        if (!state.products.some((p) => p.slug === slug && p.available)) delete state.bag[slug];
      });
      persist();
      refreshBag();
      window.dispatchEvent(new CustomEvent('cc:ready', { detail: { ok: true } }));
    } catch (err) {
      $('#grid').innerHTML = `<li class="hint">${err.message} The menu will load once the API is running.</li>`;
      $('#statusText').textContent = 'Hours unavailable';
      window.dispatchEvent(new CustomEvent('cc:ready', { detail: { ok: false } }));
    }
  })();

  /* ---------------------------------------------------------- hero scene mouse parallax */
  const heroScene = $('#heroScene');
  if (heroScene) {
    let tx = 0, ty = 0, rx = 0, ry = 0;
    let cx = 0, cy = 0, crx = 0, cry = 0;

    heroScene.addEventListener('mousemove', (e) => {
      const r = heroScene.getBoundingClientRect();
      const px = (e.clientX - r.left) / r.width;
      const py = (e.clientY - r.top) / r.height;
      tx = (px - 0.5) * 28;
      ty = (py - 0.5) * 28;
      rx = (py - 0.5) * 5;
      ry = (px - 0.5) * 5;
    });

    heroScene.addEventListener('mouseleave', () => {
      tx = 0; ty = 0; rx = 0; ry = 0;
    });

    (function loop() {
      cx += (tx - cx) * 0.06;
      cy += (ty - cy) * 0.06;
      crx += (rx - crx) * 0.06;
      cry += (ry - cry) * 0.06;
      heroScene.style.transform = `perspective(900px) rotateX(${crx}deg) rotateY(${cry}deg)`;
      requestAnimationFrame(loop);
    })();
  }

  /* ---------------------------------------------------------- hero can: rotates as the page scrolls */
  const heroCan = $('#heroCan');
  if (heroScene && heroCan && !(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches)) {
    let scrollTicking = false;
    function applyScrollRotation() {
      const r = heroScene.getBoundingClientRect();
      // 0 while the hero sits fully in view, rising toward 1 as it scrolls up out of the viewport
      const progress = Math.min(1, Math.max(0, -r.top / (r.height * 0.85)));
      const deg = progress * 12; // gentle turn — up to 12deg as the hero scrolls away
      heroCan.style.transform = `rotate(${deg.toFixed(2)}deg)`;
      scrollTicking = false;
    }
    window.addEventListener('scroll', () => {
      if (!scrollTicking) { scrollTicking = true; requestAnimationFrame(applyScrollRotation); }
    }, { passive: true });
    window.addEventListener('resize', applyScrollRotation);
    applyScrollRotation();
  }

})();
