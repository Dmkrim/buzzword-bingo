/* screens.js – navigation, Home, Words, Progress, Settings, Onboarding */
'use strict';
const SCREENS = ['home', 'game', 'words', 'progress', 'settings', 'about'];
const SUBS = { home: 'Learn business words', words: 'Word Bank – 650 words', progress: 'Your progress', settings: 'Settings', about: 'About this app' };

const Nav = {
  cur: 'home',
  go(name, opts = {}) {
    if (name !== 'game' && G && !G.over) Game.stop();
    this.cur = name;
    $$('.screen').forEach(s => s.classList.toggle('active', s.id === 's-' + name));
    $$('.nav-btn').forEach(b => b.classList.toggle('on', b.dataset.go === (name === 'about' ? 'settings' : name)));
    document.body.classList.toggle('in-game', name === 'game');
    document.body.classList.toggle('can-back', name !== 'home');
    $('#topSub').textContent = name === 'game' ? (opts.sub || 'Play') : SUBS[name];
    Strip.setScreen(SCREENS.indexOf(name));
    armBack();
    if (name === 'home') Home.render();
    if (name === 'words') Words.render();
    if (name === 'progress') Progress.render();
    if (name === 'settings') Settings.render();
    if (name === 'about') About.render();
    const sc = $('#s-' + name); if (sc && name !== 'home') sc.scrollTop = 0;
    SFX.tap();
  },
  home() { this.go('home'); },
  back() {
    if (sheetOpen()) { if ($('#overlay').dataset.dismiss || !G || G.over) { closeSheet(); if (G && G.over && Nav.cur === 'game') Nav.home(); } return true; }
    if (this.cur === 'game') { if (G && !G.over) Game.quit(); else this.home(); return true; }
    if (this.cur === 'about') { this.go('settings'); const s = $('#s-settings'); s.scrollTop = s.scrollHeight; return true; }
    if (this.cur !== 'home') { this.home(); return true; }
    return false;
  }
};

/* Phone Back button: one history "trap" entry handled inside the app */
let exitArmed = 0;
function armBack() { if (!history.state || !history.state.trap) history.pushState({ trap: 1 }, ''); }
addEventListener('popstate', () => {
  if (Nav.back()) { armBack(); return; }
  // on Home with nothing open
  if (Date.now() - exitArmed < 2000) { history.back(); return; }
  exitArmed = Date.now(); toast('Press Back again to exit'); armBack();
});

/* ================= HOME ================= */
const Home = {
  render() {
    const next = Math.min(S.unlocked, TOTAL_LEVELS - 1);
    const starsTotal = Object.values(S.stars).reduce((a, b) => a + b, 0);
    const dailyDone = S.daily.last === today();
    const due = dueCount();
    const el = $('#s-home');
    el.innerHTML = `
      <div class="hero">
        <div class="coin3d" id="homeCoin"></div><div class="coin-shadow"></div>
        <h1>Learn Business Buzzword Bingo</h1>
        <p>${S.round > 1 ? 'Round ' + S.round + ' · ' : ''}Level ${next + 1} of ${TOTAL_LEVELS} · Chapter ${LEVELS[next].ch + 1}: ${esc(BANK[LEVELS[next].ch].t)}</p>
        <button class="btn btn-gold play-btn" id="playBtn">${ico('i-play')} Play Level ${next + 1}</button>
      </div>
      <div class="stats">
        <div class="stat">${ico('i-star', 'spin-y')}<b>${starsTotal}</b><small>Stars</small></div>
        <div class="stat" style="animation-delay:.08s">${ico('i-flame', 'flame')}<b>${S.daily.streak}</b><small>Day streak</small></div>
        <div class="stat" style="animation-delay:.16s">${ico('i-book', 'float')}<b>${learnedCount()}</b><small>Words learned</small></div>
      </div>
      <div class="quick">
        <button class="quick-card" id="dailyBtn"><svg class="i3d gift3d ${dailyDone ? '' : 'wobble'}" id="giftIco"><use href="#i-gift"/></svg>
          <b>Daily challenge</b><small>${dailyDone ? 'Done today ✓ Play again' : '9 new words for today'}</small></button>
        <button class="quick-card" id="reviewBtn">${ico('i-review', 'spin-y')}<b>Review</b>
          <small>${seenCount() < 9 ? 'Unlocks after level 1' : due + ' words due today'}</small></button>
      </div>
      <div id="chapters">${BANK.map((c, ci) => this.chapter(c, ci)).join('')}</div>
      <p class="version">Made by HiProgress · ${APP_VERSION}</p>`;
    mountCoins();
    $('#playBtn').onclick = () => Game.start('level', next);
    $('#dailyBtn').onclick = () => {
      const g = $('#giftIco'); g.classList.remove('wobble'); g.classList.add('gift-open'); SFX.bingo(); buzz(30);
      setTimeout(() => Game.start('daily'), 650);
    };
    $('#reviewBtn').onclick = () => Game.start('review');
    $$('.lvl', el).forEach(b => b.onclick = () => {
      const n = +b.dataset.n;
      if (n > S.unlocked) { toast('Finish Level ' + (S.unlocked + 1) + ' first'); buzz(30); b.animate([{ transform: 'translateX(-6px)' }, { transform: 'translateX(6px)' }, { transform: 'none' }], { duration: 300 }); return; }
      Game.start('level', n);
    });
    const cur = $('.lvl.current', el);
    if (cur && S.unlocked > 4) setTimeout(() => cur.scrollIntoView({ block: 'center', behavior: 'smooth' }), 400);
  },
  chapter(c, ci) {
    const lv = LEVELS.filter(l => l.ch === ci);
    const st = lv.reduce((a, l) => a + (S.stars[l.n] || 0), 0);
    return `<div class="chapter">
      <div class="chapter-head">${ico(c.i, 'spin-y')}<div class="grow"><b>Chapter ${ci + 1}: ${esc(c.t)}</b><small>${st} / 30 stars · 65 words</small></div></div>
      <div class="map"><div class="path">${lv.map(l => {
        const s = S.stars[l.n] || 0, locked = l.n > S.unlocked, current = l.n === S.unlocked;
        return `<button class="lvl ${s ? 'done' : ''} ${locked ? 'locked' : ''} ${current ? 'current' : ''}" data-n="${l.n}" aria-label="Level ${l.n + 1}">
          ${locked ? ico('i-lock') : l.n + 1}
          ${s ? `<span class="stars">${[1,2,3].map(i => ico('i-star', i <= s ? '' : 'off')).join('')}</span>` : ''}</button>`;
      }).join('')}</div></div></div>`;
  }
};

/* ================= WORDS ================= */
const Words = {
  filter: 'all', q: '', shown: 40,
  list() {
    const q = this.q.trim().toLowerCase();
    return WORDS.filter(w => {
      if (this.filter === 'fav' && !S.fav.includes(w.id)) return false;
      if (this.filter === 'weak' && !(S.words[w.id] && S.words[w.id].w > 0 && S.words[w.id].b < 3)) return false;
      if (/^\d+$/.test(this.filter) && w.ch !== +this.filter) return false;
      if (q && !(w.t.toLowerCase().includes(q) || w.f.toLowerCase().includes(q) || w.m.toLowerCase().includes(q))) return false;
      return true;
    });
  },
  render() {
    const el = $('#s-words');
    el.innerHTML = `
      <div class="search">${ico('i-search')}<input id="wq" type="search" placeholder="Search 650 words, slang and acronyms" value="${esc(this.q)}" autocomplete="off"></div>
      <div class="chips" id="wchips">
        <button class="chip" data-f="all">All</button>
        <button class="chip" data-f="fav">${ico('i-star')} Favorites</button>
        <button class="chip" data-f="weak">${ico('i-review')} Weak</button>
        ${BANK.map((c, i) => `<button class="chip" data-f="${i}">${ico(c.i)} ${esc(c.s)}</button>`).join('')}
      </div>
      <div class="count-line" id="wcount"></div>
      <div id="wlist"></div>`;
    $('#wq').oninput = e => { this.q = e.target.value; this.shown = 40; this.fill(); };
    $$('.chip', el).forEach(c => { c.classList.toggle('on', c.dataset.f === this.filter); c.onclick = () => {
      this.filter = c.dataset.f; this.shown = 40; $$('.chip', el).forEach(x => x.classList.toggle('on', x === c)); this.fill(); SFX.tap(); }; });
    this.fill();
  },
  fill() {
    const all = this.list(), items = all.slice(0, this.shown);
    $('#wcount').textContent = `${all.length} word${all.length === 1 ? '' : 's'} · tap a card to flip it`;
    $('#wlist').innerHTML = items.map(w => `
      <div class="wcard" data-id="${w.id}"><div class="w-in">
        <div class="wf"><div class="w-term"><span class="status-dot ${wordStatus(w.id)}"></span>${esc(w.t)}${S.fav.includes(w.id) ? ' ★' : ''}</div>
          <div class="w-ch">${w.f ? esc(w.f) + ' · ' : ''}Chapter ${w.ch + 1}: ${esc(BANK[w.ch].t)}</div>
          <div class="w-ch" style="margin-top:6px">${ico('i-review')} Tap to see the meaning</div></div>
        <div class="wf wb"><div class="learn-mean"><b>${esc(w.t)}</b>: ${esc(w.m)}</div><div class="learn-ex">“${esc(w.e)}”</div>
          <div class="learn-tools">
            <button class="icon-btn" data-say aria-label="Hear">${ico('i-speaker')}</button>
            <button class="icon-btn" data-copy aria-label="Copy">${ico('i-copy')}</button>
            <button class="icon-btn" data-share aria-label="Share">${ico('i-share')}</button>
            <button class="icon-btn ${S.fav.includes(w.id) ? 'on' : ''}" data-fav aria-label="Favorite">${ico('i-star')}</button>
          </div></div>
      </div></div>`).join('') +
      (all.length > this.shown ? `<button class="btn btn-silver btn-wide mt" id="wmore">Show more (${all.length - this.shown} left)</button>` : '') +
      (!all.length ? `<div class="card center muted">No words found.${this.filter === 'fav' ? ' Tap ★ on any word to save it here.' : ''}</div>` : '');
    $$('#wlist .wcard').forEach(c => {
      const w = WORDS[+c.dataset.id];
      c.onclick = e => { if (e.target.closest('button')) return; c.classList.toggle('flip'); SFX.tap(); };
      $('[data-say]', c).onclick = () => speak(`${w.t}. ${w.f ? w.f + '. ' : ''}${w.m}. For example: ${w.e}`);
      $('[data-copy]', c).onclick = () => copyText(wordText(w));
      $('[data-share]', c).onclick = () => shareText(wordText(w));
      $('[data-fav]', c).onclick = e => { const on = toggleFav(w.id); e.currentTarget.classList.toggle('on', on); toast(on ? 'Added to favorites' : 'Removed from favorites'); };
    });
    const m = $('#wmore'); if (m) m.onclick = () => { this.shown += 40; this.fill(); };
  }
};

/* ================= PROGRESS ================= */
const Progress = {
  render() {
    const passed = Object.keys(S.stars).length;
    const stars = Object.values(S.stars).reduce((a, b) => a + b, 0);
    const tot = Object.values(S.words).reduce((a, w) => ({ c: a.c + w.c, w: a.w + w.w }), { c: 0, w: 0 });
    const acc = tot.c + tot.w ? Math.round(100 * tot.c / (tot.c + tot.w)) : 0;
    const days = []; for (let i = 13; i >= 0; i--) { const k = dateKey(today() - i); days.push({ k, h: S.hist[k] || { c: 0, w: 0 } }); }
    const maxN = Math.max(9, ...days.map(d => d.h.c + d.h.w));
    const weak = Object.entries(S.words).filter(([, w]) => w.w > 0).sort((a, b) => (b[1].w - b[1].c) - (a[1].w - a[1].c)).slice(0, 8);
    $('#s-progress').innerHTML = `
      <div class="stats stagger">
        <div class="stat">${ico('i-trophy', 'spin-y')}<b>${S.score}</b><small>Total score</small></div>
        <div class="stat">${ico('i-check')}<b>${passed}/${TOTAL_LEVELS}</b><small>Levels${S.round > 1 ? ' (R' + S.round + ')' : ''}</small></div>
        <div class="stat">${ico('i-star', 'spin-y')}<b>${stars}</b><small>Stars</small></div>
        <div class="stat">${ico('i-book', 'float')}<b>${learnedCount()}</b><small>Learned</small></div>
        <div class="stat">${ico('i-text')}<b>${seenCount()}</b><small>Words seen</small></div>
        <div class="stat">${ico('i-chart')}<b>${acc}%</b><small>Accuracy</small></div>
        <div class="stat">${ico('i-flame', 'flame')}<b>${S.daily.streak}</b><small>Day streak</small></div>
        <div class="stat">${ico('i-flame', 'flame')}<b>${S.daily.best}</b><small>Best streak</small></div>
        <div class="stat">${ico('i-portal', 'spin-y')}<b>${S.bingos}</b><small>Bingo lines</small></div>
      </div>
      <div class="card"><h2>${ico('i-calendar')} Last 14 days</h2>
        <div class="bars">${days.map((d, i) => { const n = d.h.c + d.h.w; const pct = n ? Math.max(6, 100 * n / maxN) : 4;
          return `<div class="bar3d" title="${d.k}: ${d.h.c} right, ${d.h.w} wrong"><i class="${n ? '' : 'empty'}" style="height:${pct}%;animation-delay:${i * 50}ms"></i></div>`; }).join('')}</div>
        <div class="bar-labels">${days.map(d => `<span>${d.k.slice(8)}</span>`).join('')}</div>
        <p class="muted" style="font-size:.85rem">Bars show how many words you answered each day.</p></div>
      <div class="card"><h2>${ico('i-shield')} Chapter badges</h2>
        <div class="badges">${BANK.map((c, ci) => { const done = LEVELS.filter(l => l.ch === ci).every(l => S.stars[l.n]);
          return `<div class="badge ${done ? 'done' : ''}"><div class="bc">${ico(c.i)}</div>${esc(c.s)}</div>`; }).join('')}</div></div>
      <div class="card"><h2>${ico('i-review')} Words to practice</h2>
        ${weak.length ? weak.map(([id, w]) => `<div class="weak"><span class="status-dot ${wordStatus(+id)}"></span><b>${esc(WORDS[id].t)}</b>
          <small class="muted">${w.w}× wrong</small><button class="icon-btn" data-say="${id}" aria-label="Hear">${ico('i-speaker')}</button></div>`).join('')
          : '<p class="muted">No weak words yet. Play some levels!</p>'}
        <button class="btn btn-gold btn-wide mt" id="pReview">${ico('i-review')} Review now</button></div>`;
    $$('[data-say]', $('#s-progress')).forEach(b => b.onclick = () => { const w = WORDS[+b.dataset.say]; speak(`${w.t}. ${w.m}`); });
    $('#pReview').onclick = () => Game.start('review');
  }
};

/* ================= SETTINGS ================= */
const Settings = {
  render() {
    const s = S.set;
    const sw = (k, on) => `<button class="switch ${on ? 'on' : ''}" data-sw="${k}" role="switch" aria-checked="${on}" aria-label="${k}"></button>`;
    const code = 'BBB1:' + btoa(unescape(encodeURIComponent(JSON.stringify(S))));
    $('#s-settings').innerHTML = `
      <div class="card"><h2>${ico('i-moon')} Look</h2>
        <div class="set-row">${ico('i-moon')}<div class="lbl">Theme<small>Light or dark silver</small></div>
          <div class="seg" data-seg="theme"><button data-v="light">Light</button><button data-v="dark">Dark</button></div></div>
        <div class="set-row">${ico('i-text')}<div class="lbl">Text size</div>
          <div class="seg" data-seg="font"><button data-v="m">A</button><button data-v="l">A+</button><button data-v="xl">A++</button></div></div>
      </div>
      <div class="card"><h2>${ico('i-sound')} Sound & feel</h2>
        <div class="set-row">${ico('i-sound')}<div class="lbl">Sounds</div>${sw('sound', s.sound)}</div>
        <div class="set-row">${ico('i-vibrate')}<div class="lbl">Vibration<small>Haptic feedback on taps</small></div>${sw('vib', s.vib)}</div>
      </div>
      <div class="card"><h2>${ico('i-speaker')} Voice</h2>
        <div class="set-row">${ico('i-speaker')}<div class="lbl">Read clues aloud<small>Automatically for every clue</small></div>${sw('autoread', s.autoread)}</div>
        <div class="set-row">${ico('i-globe')}<div class="lbl">Voice</div><select id="voiceSel"></select></div>
        <div class="set-row"><div class="lbl">Speed <b id="rateVal">${s.rate.toFixed(2)}×</b><input type="range" id="rate" min="0.6" max="1.4" step="0.05" value="${s.rate}"></div></div>
        <button class="btn btn-silver btn-wide" id="testVoice">${ico('i-play')} Test voice</button>
      </div>
      <div class="card"><h2>${ico('i-bell')} Reminder</h2>
        <div class="set-row">${ico('i-bell')}<div class="lbl">Daily reminder<small>A gentle nudge if you haven't played today. You can turn it off any time.</small></div>${sw('remind', s.remind)}</div>
      </div>
      <div class="card"><h2>${ico('i-key')} Backup</h2>
        <p class="muted">Save this code to move your progress to a new phone.</p>
        <div class="copy-box" style="max-height:90px;overflow:auto;font-size:.75rem">${esc(code)}</div>
        <button class="btn btn-gold btn-wide" id="copyCode">${ico('i-copy')} Copy my backup code</button>
        <textarea id="restoreBox" class="mt" placeholder="Paste a backup code here"></textarea>
        <button class="btn btn-silver btn-wide mt" id="restoreBtn">${ico('i-review')} Restore progress</button>
      </div>
      <div class="card">
        <button class="link-row link-btn" id="aboutBtn">${ico('i-info')}<span class="grow">About<small>Version ${APP_VERSION}, our apps, privacy</small></span><span class="chev" aria-hidden="true">›</span></button>
        <button class="btn btn-silver btn-wide mt" id="tour">${ico('i-play')} Show the tutorial again</button>
        <button class="btn btn-silver btn-wide mt" id="resetBtn" style="color:var(--red)">${ico('i-trash')} Reset app</button>
      </div>`;
    const root = $('#s-settings');
    $$('[data-seg]', root).forEach(g => { const k = g.dataset.seg; $$('button', g).forEach(b => { b.classList.toggle('on', b.dataset.v === S.set[k]);
      b.onclick = () => { S.set[k] = b.dataset.v; save(); applySettings(); $$('button', g).forEach(x => x.classList.toggle('on', x === b)); SFX.tap(); }; }); });
    $$('[data-sw]', root).forEach(b => b.onclick = async () => {
      const k = b.dataset.sw; let v = !S.set[k];
      if (k === 'remind' && v) v = await Reminder.enable();
      if (k === 'remind' && !v) Reminder.disable();
      S.set[k] = v; save(); b.classList.toggle('on', v); b.setAttribute('aria-checked', v); SFX.tap(); if (k === 'vib' && v) buzz(40);
    });
    this.fillVoices();
    $('#rate').oninput = e => { S.set.rate = +e.target.value; $('#rateVal').textContent = S.set.rate.toFixed(2) + '×'; save(); };
    $('#voiceSel').onchange = e => { S.set.voice = e.target.value; save(); };
    $('#testVoice').onclick = () => speak('Let\u2019s touch base after lunch and circle back on the deliverables.');
    $('#copyCode').onclick = () => copyText(code);
    $('#restoreBtn').onclick = () => {
      const t = $('#restoreBox').value.trim();
      try { if (!t.startsWith('BBB1:')) throw 0; const o = JSON.parse(decodeURIComponent(escape(atob(t.slice(5)))));
        if (typeof o !== 'object' || !o.set) throw 0;
        confirmSheet('Restore progress?', 'This replaces the progress on this phone.', 'Restore', () => { S = { ...DEFAULT_STATE(), ...o }; saveNow(); applySettings(); toast('Progress restored ✓'); Nav.home(); });
      } catch (e) { toast('This backup code is not valid'); }
    };
    $('#aboutBtn').onclick = () => Nav.go('about');
    $('#tour').onclick = () => Onboarding.show();
    $('#resetBtn').onclick = () => confirmSheet('Reset the app?', 'All levels, stars, words and settings will be deleted. This cannot be undone.', 'Reset', () => {
      localStorage.removeItem(STORE_KEY); S = DEFAULT_STATE(); S.onboarded = true; saveNow(); applySettings(); toast('App reset'); Nav.home(); });
  },
  fillVoices() {
    const sel = $('#voiceSel'); if (!sel) return;
    if (!VOICES.length) { sel.innerHTML = '<option value="">Phone default</option>'; return; }
    sel.innerHTML = '<option value="">Automatic (US English)</option>' + VOICES.map(v => `<option value="${esc(v.name)}" ${v.name === S.set.voice ? 'selected' : ''}>${esc(v.name)} (${esc(v.lang)})</option>`).join('');
  }
};
if ('speechSynthesis' in window) speechSynthesis.addEventListener('voiceschanged', () => Settings.fillVoices());

/* ================= ABOUT ================= */
const About = {
  render() {
    const play = id => 'https://play.google.com/store/apps/details?id=com.hiprogress.' + id;
    const link = (href, icon, title, sub) => `<a class="link-row" href="${href}" target="_blank" rel="noopener">${ico(icon)}<span class="grow">${title}<small>${sub}</small></span><span class="chev" aria-hidden="true">›</span></a>`;
    $('#s-about').innerHTML = `
      <div class="hero about-hero">
        <div class="coin3d"></div><div class="coin-shadow"></div>
        <h1>Learn Business Buzzword Bingo</h1>
        <p>Version ${APP_VERSION}</p>
      </div>
      <div class="card"><h2>${ico('i-book')} What it is</h2>
        <p>A bingo game that teaches the words people use at work: office talk, business slang, and US government and Army terms.</p>
        <p><b>${WORDS.length} words</b> in <b>${BANK.length} chapters</b> and <b>${TOTAL_LEVELS} levels</b>. Every word has a simple meaning and an example sentence.</p></div>
      <div class="card"><h2>${ico('i-play')} How to play</h2>
        <p>Read the meaning, then tap the matching word before the time runs out. A wrong or late answer costs a heart. Fill a row, column or diagonal for a BINGO bonus.</p></div>
      <div class="card"><h2>${ico('i-star')} More from HiProgress</h2>
        ${link('https://products.hiprogress.com', 'i-globe', 'HiProgress products', 'See everything we make')}
        ${link(play('productpath'), 'c-tech', 'Product Path', 'Create your new product')}
        ${link(play('promotionwarfare'), 'c-strat', 'Promotion Warfare', 'Career strategy')}
        ${link(play('problemsolver'), 'c-office', 'Business Problems Solver', 'Solve business problems step by step')}</div>
      <div class="card"><h2>${ico('i-shield')} Privacy</h2>
        <p>No account and no sign-in. Your progress is saved only on your phone.</p>
        ${link('privacy.html', 'i-shield', 'Privacy policy', 'Read the full text')}</div>
      <p class="version">Made by HiProgress</p>`;
    mountCoins();
  }
};

/* ================= REMINDER (optional, best effort) ================= */
const Reminder = {
  async enable() {
    if (!('Notification' in window) || !('serviceWorker' in navigator)) { toast('Reminders are not supported on this phone'); return false; }
    const p = await Notification.requestPermission();
    if (p !== 'granted') { toast('Please allow notifications to get reminders'); return false; }
    try {
      const reg = await navigator.serviceWorker.ready;
      if ('periodicSync' in reg) {
        const st = await navigator.permissions.query({ name: 'periodic-background-sync' }).catch(() => ({ state: 'granted' }));
        if (st.state === 'granted') { await reg.periodicSync.register('bbb-daily', { minInterval: 24 * 60 * 60 * 1000 }); toast('Daily reminder is on'); return true; }
      }
    } catch (e) {}
    toast('Reminder is on. Your phone decides the exact time.');
    return true;
  },
  async disable() { try { const reg = await navigator.serviceWorker.ready; if ('periodicSync' in reg) await reg.periodicSync.unregister('bbb-daily'); } catch (e) {} },
  async markPlayed() { try { const c = await caches.open('bbb-meta'); await c.put('last-played', new Response(dateKey())); } catch (e) {} }
};

/* ================= ONBOARDING ================= */
const Onboarding = {
  slides: [
    ['i-book', 'Learn the language of work', 'Office talk, startup slang, finance, sales, HR, suppliers, US government contracting and Army words – 650 of them, explained simply.'],
    ['i-play', 'Play a 3×3 bingo card', 'Read (or hear) a meaning, then tap the matching word. Wrong or too slow costs a heart. Finish with a heart left to pass.'],
    ['i-star', 'Bingo lines = bonus', 'Complete a row, column or diagonal for a BINGO bonus. Earn up to 3 stars per level – 100 levels in 10 chapters.'],
    ['i-review', 'It remembers what you forget', 'Words you miss come back in Review until you know them. Play the Daily challenge to keep your streak.']
  ],
  show(i = 0) {
    const [ic, h, p] = this.slides[i], last = i === this.slides.length - 1;
    const sh = openSheet(`<div class="onb"><div class="big-ico">${ico(ic)}</div><h2>${esc(h)}</h2><p>${esc(p)}</p>
      <div class="dots">${this.slides.map((_, k) => `<i class="${k === i ? 'on' : ''}"></i>`).join('')}</div>
      <div class="row">${i ? '<button class="btn btn-silver grow" data-prev>Back</button>' : '<button class="btn btn-silver grow" data-skip>Skip</button>'}
      <button class="btn btn-gold grow" data-next>${last ? ico('i-play') + ' Start playing' : 'Next'}</button></div></div>`, { center: true, dismiss: false });
    $('[data-next]', sh).onclick = () => { closeSheet(); if (last) this.done(); else this.show(i + 1); };
    const pv = $('[data-prev]', sh); if (pv) pv.onclick = () => { closeSheet(); this.show(i - 1); };
    const sk = $('[data-skip]', sh); if (sk) sk.onclick = () => { closeSheet(); this.done(); };
  },
  done() { S.onboarded = true; saveNow(); }
};
