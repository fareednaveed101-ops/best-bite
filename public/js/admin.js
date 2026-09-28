/* =====================================================================
   Counter view. The staff key is held in sessionStorage, so it is gone
   when the tab closes.
   ===================================================================== */
(() => {
  'use strict';

  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const KEY = 'cc.staffkey';
  const FLOW = ['received', 'making', 'ready', 'collected'];

  let key = sessionStorage.getItem(KEY) || '';
  let timer;
  let products = []; // last menu load, so Edit can pre-fill without another request

  const CATEGORY_ICON = {
    coffee: '☕', tea: '🍵', pastries: '🥐', bakes: '🥐',
    sandwiches: '🥪', desserts: '🍰', 'cold drinks': '🥤',
  };
  const categoryIcon = (category) => CATEGORY_ICON[String(category || '').toLowerCase()] || '🍽️';

  let toastTimer;
  function toast(message) {
    const el = $('#toast');
    el.textContent = message;
    el.classList.add('on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('on'), 2400);
  }

  const money = (n) => `$${Number(n).toFixed(2)}`;
  const clock = (iso) => new Date(iso).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });

  /* ---------------------------------------------------------- sign in */
  $('#keyForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const err = $('[data-err="key"]');
    err.classList.remove('on');
    const entered = new FormData(e.currentTarget).get('key');
    try {
      await window.api.admin.summary(entered);
      key = entered;
      sessionStorage.setItem(KEY, key);
      show();
    } catch (error) {
      err.textContent = error.message;
      err.classList.add('on');
    }
  });

  $('#signOut').addEventListener('click', () => {
    sessionStorage.removeItem(KEY);
    key = '';
    clearInterval(timer);
    $('#board').hidden = true;
    $('#keyForm').hidden = false;
    $('#signOut').hidden = true;
  });

  $('#refresh').addEventListener('click', () => refresh());

  /* ---------------------------------------------------------- painting */
  function paintTiles(s) {
    $('#tiles').innerHTML = `
      <div><dt>Orders today</dt><dd>${s.ordersToday}</dd></div>
      <div><dt>Takings today</dt><dd>${money(s.takingsToday)}</dd></div>
      <div><dt>Still open</dt><dd>${s.openOrders}</dd></div>
      <div><dt>Tables today</dt><dd>${s.bookingsToday}</dd></div>
      <div><dt>On the list</dt><dd>${s.subscribers}</dd></div>`;
  }

  function paintOrders(items) {
    if (!items.length) {
      $('#orders').innerHTML = '<li class="hint" style="display:block">No orders yet today. They land here the moment someone checks out.</li>';
      return;
    }
    $('#orders').innerHTML = items.map((o) => `
      <li data-status="${o.status}">
        <div>
          <div class="oid">${o.id}</div>
          <div class="ometa">Pickup ${o.pickupAt} · placed ${clock(o.placed)} · ${o.customer.name} · ${o.customer.phone}</div>
          <div class="olines">${o.items.map((l) => `<div><span>${l.qty}×</span> ${l.name}</div>`).join('')}</div>
          ${o.note ? `<div class="ometa">Note: ${o.note}</div>` : ''}
          <div class="osum">${money(o.total)}${o.promo ? ` · ${o.promo.code}` : ''}</div>
        </div>
        <div class="steps">
          ${FLOW.map((s) => `<button type="button" data-id="${o.id}" data-status="${s}" aria-current="${o.status === s}">${s}</button>`).join('')}
        </div>
      </li>`).join('');
  }

  function paintBookings(items) {
    if (!items.length) {
      $('#bookings').innerHTML = '<tr><td colspan="6" class="hint">No tables booked yet.</td></tr>';
      return;
    }
    $('#bookings').innerHTML = items.map((r) => `
      <tr class="${r.status === 'cancelled' ? 'off' : ''}">
        <td>${r.id}</td>
        <td>${r.date} ${r.time}</td>
        <td>${r.guests}</td>
        <td>${r.name}</td>
        <td>${r.phone}</td>
        <td>${r.note || '—'}</td>
      </tr>`).join('');
  }

  function paintStock(items) {
    products = items;
    $('#stock').innerHTML = items.map((p) => `
      <li>
        ${p.image
          ? `<img class="stock__thumb" src="${p.image}" alt="" loading="lazy">`
          : `<span class="stock__thumb stock__thumb--empty" aria-hidden="true">${categoryIcon(p.category)}</span>`}
        <span class="stock__info"><b>${p.name}</b><small>${money(p.price)} · ${p.category}</small></span>
        <span class="stock__actions">
          <button class="toggle" type="button" data-slug="${p.slug}" data-on="${p.available}">
            ${p.available ? 'On sale' : 'Sold out'}
          </button>
          <label class="upload">
            ${p.image ? 'Change image' : 'Upload image'}
            <input type="file" accept="image/webp,image/jpeg,image/png" data-upload="${p.slug}" hidden>
          </label>
          ${p.image ? `<button class="remove" type="button" data-remove="${p.slug}">Remove photo</button>` : ''}
          <button class="edit" type="button" data-edit="${p.slug}">Edit</button>
          <button class="remove" type="button" data-delete="${p.slug}">Delete item</button>
        </span>
      </li>`).join('');
  }

  /* ---------------------------------------------------------- actions */
  $('#orders').addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-status]');
    if (!btn) return;
    try {
      await window.api.admin.setOrderStatus(key, btn.dataset.id, btn.dataset.status);
      toast(`${btn.dataset.id} → ${btn.dataset.status}`);
      refresh();
    } catch (err) { toast(err.message); }
  });

  $('#stock').addEventListener('click', async (e) => {
    const toggleBtn = e.target.closest('.toggle');
    if (toggleBtn) {
      const next = toggleBtn.dataset.on !== 'true';
      try {
        await window.api.admin.setMenuItem(key, toggleBtn.dataset.slug, { available: next });
        toast(next ? 'Back on sale' : 'Marked sold out');
        refresh();
      } catch (err) { toast(err.message); }
      return;
    }

    const removeBtn = e.target.closest('[data-remove]');
    if (removeBtn) {
      const slug = removeBtn.dataset.remove;
      if (!confirm('Remove this photo? The item will show the placeholder until someone uploads another.')) return;
      const li = removeBtn.closest('li');
      li.classList.add('busy');
      try {
        await window.api.admin.deleteImage(key, slug);
        toast('Photo removed');
        refresh();
      } catch (err) {
        toast(err.message);
        li.classList.remove('busy');
      }
      return;
    }

    const editBtn = e.target.closest('[data-edit]');
    if (editBtn) {
      const product = products.find((p) => p.slug === editBtn.dataset.edit);
      if (product) openProductPanel('edit', product);
      return;
    }

    const deleteBtn = e.target.closest('[data-delete]');
    if (deleteBtn) {
      const slug = deleteBtn.dataset.delete;
      const product = products.find((p) => p.slug === slug);
      if (!confirm(`Delete "${product ? product.name : slug}" from the menu? This cannot be undone.`)) return;
      const li = deleteBtn.closest('li');
      li.classList.add('busy');
      try {
        await window.api.admin.deleteProduct(key, slug);
        toast('Item deleted');
        refresh();
      } catch (err) {
        toast(err.message);
        li.classList.remove('busy');
      }
    }
  });

  $('#stock').addEventListener('change', async (e) => {
    const input = e.target.closest('[data-upload]');
    if (!input || !input.files[0]) return;
    const slug = input.dataset.upload;
    const file = input.files[0];
    const li = input.closest('li');
    li.classList.add('busy');
    try {
      await window.api.admin.uploadImage(key, slug, file);
      toast('Photo updated');
      refresh();
    } catch (err) {
      toast(err.message);
    } finally {
      li.classList.remove('busy');
      input.value = ''; // lets the same file be picked again later
    }
  });

  /* ---------------------------------------------------------- add / edit product */
  const productScrim = $('#productScrim');
  const productPanel = $('#productPanel');
  const productForm = $('#productForm');
  const categorySelect = $('#productCategorySelect');
  const categoryCustomField = $('#productCategoryCustomField');
  const KNOWN_CATEGORIES = new Set(Array.from(categorySelect.options).map((o) => o.value));
  let editingSlug = null;

  function clearProductErrors() {
    $$('.err', productForm).forEach((e) => { e.textContent = ''; e.classList.remove('on'); });
    $$('.field', productForm).forEach((f) => f.classList.remove('bad'));
  }
  function showProductError(err) {
    const target = err.field ? $(`[data-err="${err.field}"]`, productForm) : null;
    if (target) {
      target.textContent = err.message;
      target.classList.add('on');
      target.closest('.field')?.classList.add('bad');
    } else {
      const out = $('[data-err="form"]', productForm);
      out.textContent = err.message;
      out.classList.add('on');
    }
  }

  function openProductPanel(mode, product) {
    editingSlug = mode === 'edit' ? product.slug : null;
    clearProductErrors();
    productForm.reset();
    $('#productPanelTitle').textContent = mode === 'edit' ? `Edit ${product.name}` : 'Add product';
    $('#productSubmit').textContent = mode === 'edit' ? 'Save changes' : 'Save product';
    // Photo is managed by the dedicated Upload / Remove photo buttons on
    // an existing item, so the file picker only appears when adding new.
    $('#productImageField').hidden = mode === 'edit';

    if (mode === 'edit') {
      productForm.name.value = product.name;
      productForm.description.value = product.description || '';
      productForm.price.value = product.price;
      productForm.badge.value = product.badge || '';
      productForm.available.value = String(product.available);
      if (KNOWN_CATEGORIES.has(product.category)) {
        categorySelect.value = product.category;
        categoryCustomField.hidden = true;
      } else {
        categorySelect.value = '__custom';
        categoryCustomField.hidden = false;
        productForm.categoryCustom.value = product.category;
      }
    } else {
      categorySelect.value = 'Coffee';
      categoryCustomField.hidden = true;
      productForm.available.value = 'true';
    }

    productScrim.hidden = false;
    productPanel.classList.add('open');
    productPanel.setAttribute('aria-hidden', 'false');
    document.body.classList.add('locked');
    productForm.name.focus();
  }

  function closeProductPanel() {
    productPanel.classList.remove('open');
    productPanel.setAttribute('aria-hidden', 'true');
    productScrim.hidden = true;
    document.body.classList.remove('locked');
    editingSlug = null;
  }

  $('#addProductBtn').addEventListener('click', () => openProductPanel('add'));
  $('#productClose').addEventListener('click', closeProductPanel);
  productScrim.addEventListener('click', closeProductPanel);
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && productPanel.classList.contains('open')) closeProductPanel(); });

  categorySelect.addEventListener('change', () => {
    categoryCustomField.hidden = categorySelect.value !== '__custom';
    if (categorySelect.value === '__custom') productForm.categoryCustom.focus();
  });

  productForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    clearProductErrors();
    const data = new FormData(productForm);
    const category = data.get('categorySelect') === '__custom'
      ? String(data.get('categoryCustom') || '').trim()
      : data.get('categorySelect');
    if (!category) return showProductError({ field: 'category', message: 'Pick a category or type your own.' });

    const btn = $('#productSubmit');
    btn.disabled = true;
    btn.textContent = 'Saving…';
    try {
      if (editingSlug) {
        await window.api.admin.setMenuItem(key, editingSlug, {
          name: data.get('name'),
          description: data.get('description'),
          category,
          price: data.get('price'),
          badge: data.get('badge') || null,
          available: data.get('available') === 'true',
        });
        toast('Item updated');
      } else {
        const file = data.get('image');
        await window.api.admin.createProduct(key, {
          name: data.get('name'),
          description: data.get('description'),
          category,
          price: data.get('price'),
          badge: data.get('badge') || '',
          available: data.get('available'),
        }, file && file.size ? file : null);
        toast('Product added');
      }
      closeProductPanel();
      refresh();
    } catch (err) {
      showProductError(err);
    } finally {
      btn.disabled = false;
      btn.textContent = editingSlug ? 'Save changes' : 'Save product';
    }
  });

  /* ---------------------------------------------------------- loop */
  async function refresh() {
    try {
      const [summary, orders, bookings, menu] = await Promise.all([
        window.api.admin.summary(key),
        window.api.admin.orders(key),
        window.api.admin.reservations(key),
        window.api.menu(),
      ]);
      paintTiles(summary);
      paintOrders(orders.items);
      paintBookings(bookings.items);
      paintStock(menu.items);
    } catch (err) {
      if (err.status === 401) { sessionStorage.removeItem(KEY); location.reload(); return; }
      toast(err.message);
    }
  }

  function show() {
    $('#keyForm').hidden = true;
    $('#board').hidden = false;
    $('#signOut').hidden = false;
    refresh();
    clearInterval(timer);
    timer = setInterval(refresh, 20_000);
  }

  if (key) show();
})();
