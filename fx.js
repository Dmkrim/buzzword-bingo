/* fx.js – 3D coin, confetti, product strip, overlays, tilt */
'use strict';

/* ---------- 3D spinning coin (your icon on both faces + metal edge) ---------- */
function coinHTML() {
  let edge = '';
  for (let i = 1; i <= 10; i++) edge += `<div class="edge" style="transform:translateZ(-${i}px)"></div>`;
  return `<div class="coin-spin"><div class="face" style="transform:translateZ(1px)"></div>${edge}<div class="face back" style="transform:translateZ(-11px) rotateY(180deg)"></div><div class="gleam"></div></div>`;
}
function mountCoins() { $$('.coin3d').forEach(c => { if (!c.dataset.m) { c.innerHTML = coinHTML(); c.dataset.m = 1; } }); }

/* ---------- confetti (3D flipping pieces) ---------- */
const Confetti = (() => {
  let cv, ctx, parts = [], raf = 0;
  const colors = ['#ffd24a', '#fff6c8', '#e0a11b', '#ffffff', '#cfd6de', '#8b97a4', '#d63c3c'];
  function resize() { cv.width = innerWidth * devicePixelRatio; cv.height = innerHeight * devicePixelRatio; }
  function burst(n = 140, x = innerWidth / 2, y = innerHeight * .35) {
    if (!cv) { cv = $('#confetti'); ctx = cv.getContext('2d'); addEventListener('resize', resize); }
    resize();
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, v = 4 + Math.random() * 9;
      parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 6, r: 5 + Math.random() * 7, rot: Math.random() * 6, vr: (Math.random() - .5) * .4,
        flip: Math.random() * 6, vf: .1 + Math.random() * .25, c: colors[i % colors.length], life: 0 });
    }
    if (!raf) loop();
  }
  function loop() {
    ctx.clearRect(0, 0, cv.width, cv.height);
    const d = devicePixelRatio;
    parts.forEach(p => {
      p.vy += .25; p.vx *= .99; p.x += p.vx; p.y += p.vy; p.rot += p.vr; p.flip += p.vf; p.life++;
      const sy = Math.cos(p.flip); // 3D flip
      ctx.save(); ctx.translate(p.x * d, p.y * d); ctx.rotate(p.rot); ctx.scale(1, sy);
      ctx.fillStyle = p.c; ctx.globalAlpha = Math.max(0, 1 - p.life / 180);
      ctx.fillRect(-p.r * d / 2, -p.r * d / 4, p.r * d, p.r * d / 2); ctx.restore();
    });
    parts = parts.filter(p => p.life < 180 && p.y < innerHeight + 40);
    raf = parts.length ? requestAnimationFrame(loop) : (ctx.clearRect(0, 0, cv.width, cv.height), 0);
  }
  return { burst };
})();

/* ---------- product strip: different products per screen, new ones every 10 s ---------- */
const Strip = (() => {
  const PER = 3; let screenIdx = 0, tick = 0, timer = 0;
  const order = shuffle(PRODUCTS.map((_, i) => i), rng(20261220));
  function pick(slot) { const base = screenIdx * 17 + tick * PER + slot; return PRODUCTS[order[base % order.length]]; }
  function card(p) {
    return `<img src="${PRODUCT_IMG + p[2]}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.style.visibility='hidden'"><span>${esc(p[0])}</span>`;
  }
  function render(animate) {
    const el = $('#strip');
    if (!el.dataset.ready) {
      el.innerHTML = `<a class="ad" href="${PRODUCTS_SITE}" target="_blank" rel="noopener">HIPROGRESS</a>` +
        Array.from({ length: PER }, (_, i) => `<a class="pcard" target="_blank" rel="noopener"></a>`).join('');
      el.dataset.ready = 1;
    }
    $$('.pcard', el).forEach((a, i) => {
      const p = pick(i);
      const fill = () => { a.href = PRODUCTS_SITE + p[1] + '.html'; a.innerHTML = card(p); a.setAttribute('aria-label', p[0]); };
      if (!animate) { fill(); return; }
      setTimeout(() => {
        a.classList.remove('in'); a.classList.add('out');
        setTimeout(() => { fill(); a.classList.remove('out'); a.classList.add('in'); }, 430);
      }, i * 160);
    });
  }
  function setScreen(i) { if (i === screenIdx && $('#strip').dataset.ready) return; screenIdx = i; tick = 0; render(true); restart(); }
  function restart() { clearInterval(timer); timer = setInterval(() => { tick++; render(true); }, 10000); }
  function start() { render(false); restart(); }
  return { start, setScreen };
})();

/* ---------- overlay sheet ---------- */
let overlayClose = null;
function openSheet(html, { center = false, onClose = null, dismiss = true } = {}) {
  const o = $('#overlay');
  o.innerHTML = `<div class="sheet ${center ? 'center' : ''}">${html}</div>`;
  o.hidden = false; overlayClose = onClose;
  o.onclick = e => { if (dismiss && e.target === o) closeSheet(); };
  o.dataset.dismiss = dismiss ? '1' : '';
  return $('.sheet', o);
}
function sheetOpen() { return !$('#overlay').hidden; }
function closeSheet() {
  const o = $('#overlay'); if (o.hidden) return false;
  o.hidden = true; o.innerHTML = '';
  const cb = overlayClose; overlayClose = null;
  if (cb) cb();
  return true;
}
function confirmSheet(title, text, okLabel, onOk) {
  const sh = openSheet(`<h2>${esc(title)}</h2><p>${esc(text)}</p>
    <div class="row mt"><button class="btn btn-silver grow" data-x>Cancel</button><button class="btn btn-gold grow" data-ok>${esc(okLabel)}</button></div>`, { center: true });
  $('[data-x]', sh).onclick = () => closeSheet();
  $('[data-ok]', sh).onclick = () => { closeSheet(); onOk(); };
}

/* ---------- tilt the board with the phone (3D) ---------- */
const Tilt = (() => {
  let target = null, on = false, pressing = false;
  function set(x, y) { if (target && !pressing) target.style.transform = `rotateY(${x}deg) rotateX(${-y}deg)`; }
  function handler(e) {
    if (!target) return;
    set(Math.max(-8, Math.min(8, (e.gamma || 0) / 4)), Math.max(-8, Math.min(8, ((e.beta || 45) - 45) / 5)));
  }
  function pointer(e) {
    if (!target || e.pointerType !== 'mouse') return;      // touch never moves the board
    const r = target.getBoundingClientRect();
    set(((e.clientX - r.left) / r.width - .5) * 8, ((e.clientY - r.top) / r.height - .5) * 8);
  }
  function attach(el) {
    target = el;
    if (!on) {
      on = true;
      addEventListener('deviceorientation', handler); addEventListener('pointermove', pointer);
      addEventListener('pointerdown', () => { pressing = true; }, true);
      addEventListener('pointerup', () => { setTimeout(() => pressing = false, 250); }, true);
      addEventListener('pointercancel', () => { pressing = false; }, true);
    }
  }
  function detach() { if (target) target.style.transform = ''; target = null; }
  return { attach, detach };
})();
