/* =====================================================================
   Coffee Club — intro sequence.
   Loaded once (see the inline bootstrap in index.html) on a visitor's
   first load of the tab. A bean drops, turns into a pool of coffee that
   rises to fill the screen, the wordmark rises into view, then the pool
   drains away once the real shop/menu/reviews fetch has actually
   finished — see the 'cc:ready' event dispatched from js/app.js. If
   that event never arrives (API down, script error) a fallback timer
   still lets the visitor in; the intro must never trap anyone.
   ===================================================================== */
(() => {
  'use strict';

  const intro = document.getElementById('intro');
  const wave = document.getElementById('introWave');
  const fillPath = document.getElementById('introFill');
  const sheenPath = document.getElementById('introSheen');
  if (!intro || !wave || !fillPath || !sheenPath) return;

  const MIN_HOLD = 550;     // ms the wordmark stays up before we're allowed to drain
  const FALLBACK_MS = 6000; // never keep a visitor waiting longer than this
  const SEGMENTS = 24;

  let W = 0, H = 0;
  function measure() {
    const r = intro.getBoundingClientRect();
    W = Math.max(1, r.width); H = Math.max(1, r.height);
    wave.setAttribute('viewBox', `0 0 ${W} ${H}`);
  }
  measure();
  let resizeRaf = 0;
  addEventListener('resize', () => { cancelAnimationFrame(resizeRaf); resizeRaf = requestAnimationFrame(measure); }, { passive: true });

  const easeOut = (p) => 1 - Math.pow(1 - p, 3);
  const easeIn = (p) => p * p * p;
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

  function wavePath(level, amp, t) {
    if (level <= 0.002) { fillPath.setAttribute('d', ''); sheenPath.setAttribute('d', ''); return; }
    const yBase = H - H * level;
    const pts = [];
    for (let i = 0; i <= SEGMENTS; i++) {
      const x = -0.06 * W + (1.12 * W) * (i / SEGMENTS);
      const y = yBase
        + amp * Math.sin(x * 0.009 + t * 0.0034)
        + amp * 0.45 * Math.sin(x * 0.021 - t * 0.0052 + 1.3);
      pts.push([x, y]);
    }
    let top = `M${pts[0][0].toFixed(1)},${pts[0][1].toFixed(1)}`;
    for (let i = 1; i < pts.length; i++) top += ` L${pts[i][0].toFixed(1)},${pts[i][1].toFixed(1)}`;
    fillPath.setAttribute('d', `${top} L${pts[pts.length - 1][0].toFixed(1)},${H} L${pts[0][0].toFixed(1)},${H} Z`);
    sheenPath.setAttribute('d', top.replace(/^M(-?[\d.]+),([\d.]+)/, (_, x, y) => `M${x},${(parseFloat(y) - 2.5).toFixed(1)}`));
  }

  const bean = () => intro.classList.add('is-dropping');
  const showFill = () => intro.classList.add('is-filled');
  const reveal = () => intro.classList.add('is-revealed');
  const hideRevealed = () => intro.classList.remove('is-revealed', 'is-filled');

  function finish() {
    intro.classList.add('is-leaving');
    document.documentElement.classList.remove('intro-active');
    const done = () => { intro.hidden = true; };
    intro.addEventListener('transitionend', done, { once: true });
    setTimeout(done, 700); // fallback if the transitionend event is missed
  }

  const start = performance.now();
  let raf = 0;

  function rise(now, t0) {
    const p = clamp((now - t0) / 900, 0, 1);
    const level = easeOut(p) * 0.62;
    const amp = 16 * (1 - p) + 1.5;
    wavePath(level, amp, now - t0);
    if (p < 1) { raf = requestAnimationFrame((n) => rise(n, t0)); return; }
    showFill(); reveal();
    waitToDrain(now, level);
  }

  function waitToDrain(revealedAt, level) {
    function poll(now) {
      const ready = window.__introReady && window.__introReady.done;
      const timedOut = now - start > FALLBACK_MS;
      const held = now - revealedAt > MIN_HOLD;
      // gentle idle ripple while we wait for the real data to arrive
      wavePath(level, 2.2, now - revealedAt);
      if ((ready && held) || timedOut) { drain(now, level); return; }
      raf = requestAnimationFrame(poll);
    }
    raf = requestAnimationFrame(poll);
  }

  function drain(t0, fromLevel) {
    hideRevealed();
    function step(now) {
      const p = clamp((now - t0) / 720, 0, 1);
      const level = fromLevel * (1 - easeIn(p));
      const amp = 3 + 7 * p;
      wavePath(level, amp, now - t0);
      if (p < 1) { raf = requestAnimationFrame(step); return; }
      finish();
    }
    raf = requestAnimationFrame(step);
  }

  // 1. bean drops (pure CSS animation, triggered by this class)
  bean();
  // 2. once it lands, the pool rises and the wordmark comes up with it
  setTimeout(() => { raf = requestAnimationFrame((n) => rise(n, n)); }, 430);
})();
