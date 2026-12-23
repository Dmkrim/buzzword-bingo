/* game.js – the 3x3 bingo game */
'use strict';
const LINES = [[0,1,2],[3,4,5],[6,7,8],[0,3,6],[1,4,7],[2,5,8],[0,4,8],[2,4,6]];
const CELL = [50, 150, 250];
let G = null;

const Game = {
  /* mode: 'level' | 'review' | 'daily' */
  start(mode, n = 0) {
    if (G && !G.over) this.stop();
    let ids, title, sub, secs;
    if (mode === 'level') {
      const L = LEVELS[n]; ids = L.ids;
      title = `Level ${n + 1}${S.round > 1 ? ' · Round ' + S.round : ''}`;
      sub = `Chapter ${L.ch + 1}: ${BANK[L.ch].t}${L.mix ? ' · Mix' : ''}`;
      secs = clueSeconds(n, S.round);
    } else if (mode === 'review') {
      const r = reviewIds(); if (r.length < 9) { toast('Play a few levels first – then review your words here'); return; }
      ids = shuffle(r.slice(0, 12)).slice(0, 9); title = 'Review'; sub = 'Your weak and due words'; secs = 20;
    } else {
      const pool = WORDS.filter(w => w.ch <= Math.max(0, Math.floor(S.unlocked / LEVELS_PER_CHAPTER))).map(w => w.id);
      ids = shuffle(pool, rng(today() * 7 + 3)).slice(0, 9); title = 'Daily challenge'; sub = dateKey(); secs = 18;
    }
    G = { mode, n, ids, grid: shuffle(ids), queue: shuffle(ids), cur: null, lives: 3, hints: 2, score: 0,
      found: new Set(), lines: new Set(), dirty: new Set(), secs, left: secs, last: 0, raf: 0, paused: false, over: false, perfect: true };
    Nav.go('game', { title, sub });
    this.render(title, sub);
    this.next(true);
  },

  render(title, sub) {
    const el = $('#s-game');
    el.innerHTML = `
      <div class="game-top">
        <div class="lvl-label"><b>${esc(title)}</b><small>${esc(sub)}</small></div>
        <div class="hearts">${[0,1,2].map(() => `<div class="heart">${ico('i-heart')}</div>`).join('')}</div>
        <div class="score-pill" id="gScore">0</div>
      </div>
      <div class="card clue">
        <div class="clue-text" id="gClue"></div>
        <div class="clue-side">
          <div class="timer" id="gTimer"><svg viewBox="0 0 56 56"><circle class="track" cx="28" cy="28" r="23" fill="none" stroke-width="6"/>
            <circle class="bar" id="gBar" cx="28" cy="28" r="23" fill="none" stroke-width="6" stroke-dasharray="144.5" stroke-dashoffset="0"/></svg><b id="gSec"></b></div>
          <button class="icon-btn" id="gHear" aria-label="Hear the meaning">${ico('i-speaker')}</button>
        </div>
      </div>
      <div class="board-wrap"><div class="board" id="gBoard">
        ${G.grid.map((id, i) => { const w = WORDS[id]; const sz = w.t.length > 16 ? 't-sm' : w.t.length > 9 ? 't-md' : 't-lg';
          return `<button class="tile deal" data-i="${i}" data-id="${id}" style="animation-delay:${i * 70}ms"><div class="inner" style="animation-delay:${i * 70}ms">
            <div class="face front ${sz}">${esc(w.t)}</div><div class="face back ${sz}">${ico('i-check')}<span>${esc(w.t)}</span>${w.f ? `<small class="full ${w.f.length > 40 ? 'xs' : w.f.length > 24 ? 'sm' : ''}">${esc(w.f)}</small>` : ''}</div></div></button>`; }).join('')}
        <svg class="beams" id="gBeams" viewBox="0 0 300 300" preserveAspectRatio="none"></svg>
      </div></div>
      <div class="game-tools">
        <button class="btn btn-silver" id="gHint">${ico('i-bulb')} 50/50 <span class="tag" id="gHints">2</span></button>
        <button class="btn btn-silver" id="gQuit">${ico('i-x')} Quit</button>
      </div>
      <p class="muted center" style="font-size:.9rem">Tap the word that matches the meaning. Wrong or late = lose a heart.</p>`;
    // One touch handler for the whole card area. It finds the nearest tile from the finger position,
    // so taps never get lost on the 3D-tilted card, between tiles, or on the tile's edge.
    const wrap = $('.board-wrap', el);
    wrap.addEventListener('pointerdown', e => {
      if (e.button > 0) return;
      const t = pickTile(e.clientX, e.clientY);
      if (!t) return;
      e.preventDefault();
      t.classList.add('press'); setTimeout(() => t.classList.remove('press'), 160);
      this.tap(t);
    });
    $$('.tile', el).forEach(t => t.addEventListener('click', e => { if (e.detail === 0) this.tap(t); }));   // keyboard
    $('#gHear').onclick = () => { if (G.cur != null) speak(WORDS[G.cur].m); };
    $('#gHint').onclick = () => this.hint();
    $('#gQuit').onclick = () => this.quit();
    setTimeout(() => $$('.tile', el).forEach(t => t.classList.remove('deal')), 1400);
    Tilt.attach($('#gBoard'));
  },

  next(first) {
    if (G.over) return;
    G.queue = G.queue.filter(id => !G.found.has(id));
    if (!G.queue.length) return this.win();
    G.cur = G.queue[0];
    $$('#gBoard .tile.gone').forEach(t => t.classList.remove('gone'));
    const c = $('#gClue'); c.textContent = WORDS[G.cur].m; c.classList.remove('swap'); void c.offsetWidth; c.classList.add('swap');
    if (S.set.autoread) speak(WORDS[G.cur].m);
    G.left = G.secs; G.last = performance.now() + (first ? 900 : 0); G.lastTick = Math.ceil(G.left);
    cancelAnimationFrame(G.raf); const g = G; G.raf = requestAnimationFrame(t => this.loop(t, g));
  },

  loop(t, g) {
    if (!G || G.over || G !== g) return;
    if (G.paused) G.last = Math.max(G.last, t);
    else if (t > G.last) { G.left -= (t - G.last) / 1000; G.last = t; }
    const frac = Math.max(0, G.left / G.secs);
    const bar = $('#gBar'), sec = $('#gSec'), tm = $('#gTimer');
    if (bar) bar.style.strokeDashoffset = String(144.5 * (1 - frac));
    const s = Math.ceil(Math.max(0, G.left));
    if (sec) sec.textContent = s;
    if (tm) tm.classList.toggle('warn', G.left <= 4);
    if (s !== G.lastTick && s <= 4 && s > 0) SFX.tick();
    G.lastTick = s;
    if (G.left <= 0) return this.timeout();
    G.raf = requestAnimationFrame(tt => this.loop(tt, g));
  },

  tap(tile) {
    if (!G || G.over) return;
    if (G.cur == null) { const c = $('#gClue'); if (c) c.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.06)' }, { transform: 'scale(1)' }], { duration: 250 }); return; }
    const id = +tile.dataset.id;
    audio();
    if (id === G.cur) {
      SFX.good(); buzz(20);
      tile.classList.add('found');
      G.found.add(id);
      G.score += 100 + Math.round(Math.max(0, G.left) * 5);
      this.checkLines();
      this.updateScore();
      G.queue.shift(); G.cur = null;
      this.next();
    } else {
      SFX.bad(); buzz([60, 40, 60]);
      tile.classList.remove('wrong'); void tile.offsetWidth; tile.classList.add('wrong');
      setTimeout(() => tile.classList.remove('wrong'), 600);
      G.dirty.add(G.cur);
      this.loseLife();
    }
  },

  timeout() {
    if (G.over) return;
    SFX.bad(); buzz([80, 50, 80]);
    G.dirty.add(G.cur);
    const t = $(`#gBoard .tile[data-id="${G.cur}"]`);
    if (t) { t.classList.add('reveal'); setTimeout(() => t.classList.remove('reveal'), 2000); }
    toast('Time is up! Look at the green word.');
    const id = G.queue.shift(); G.queue.push(id);   // ask again later
    G.cur = null;
    if (this.loseLife()) return;
    setTimeout(() => this.next(), 1000);
  },

  loseLife() {
    G.lives--; G.perfect = false;
    const hearts = $$('#s-game .heart');
    const h = hearts[G.lives]; if (h) h.classList.add('lost');
    if (G.lives <= 0) { this.lose(); return true; }
    return false;
  },

  checkLines() {
    const pos = new Set(G.grid.map((id, i) => G.found.has(id) ? i : -1));
    LINES.forEach((ln, k) => {
      if (G.lines.has(k) || !ln.every(i => pos.has(i))) return;
      G.lines.add(k); G.score += 50; S.bingos++;
      const a = ln[0], b = ln[2];
      const svg = $('#gBeams');
      const x1 = CELL[a % 3], y1 = CELL[Math.floor(a / 3)], x2 = CELL[b % 3], y2 = CELL[Math.floor(b / 3)];
      svg.insertAdjacentHTML('beforeend', `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/>`);
      const pop = document.createElement('div'); pop.className = 'bingo-pop'; pop.textContent = 'BINGO!';
      $('#gBoard').appendChild(pop); setTimeout(() => pop.remove(), 1400);
      SFX.bingo(); buzz([30, 40, 30, 40, 60]);
      const r = $('#gBoard').getBoundingClientRect();
      Confetti.burst(50, r.left + r.width / 2, r.top + r.height / 2);
    });
  },

  updateScore() { const s = $('#gScore'); if (s) { s.textContent = G.score; s.animate([{ transform: 'scale(1.35)' }, { transform: 'scale(1)' }], { duration: 300 }); } },

  hint() {
    if (!G || G.over || G.hints <= 0) { if (G && G.hints <= 0) toast('No hints left in this level'); return; }
    const wrong = $$('#gBoard .tile').filter(t => !t.classList.contains('found') && !t.classList.contains('gone') && +t.dataset.id !== G.cur);
    if (wrong.length < 2) { toast('Not enough words left to hide'); return; }
    shuffle(wrong).slice(0, Math.min(4, wrong.length - 1)).forEach(t => t.classList.add('gone'));
    G.hints--; $('#gHints').textContent = G.hints; SFX.tap(); buzz(15);
    G.perfect = false;
  },

  record() {
    G.ids.forEach(id => { if (G.found.has(id) || G.dirty.has(id)) recordWord(id, G.found.has(id) && !G.dirty.has(id)); });
    S.played++; save(); Reminder.markPlayed();
  },

  stop() { if (!G) return; G.over = true; cancelAnimationFrame(G.raf); Tilt.detach(); if ('speechSynthesis' in window) speechSynthesis.cancel(); },

  win() {
    this.stop(); this.record();
    const stars = Math.max(1, G.lives);
    if (G.perfect) G.score += 200;
    S.score += G.score;
    let roundDone = false;
    if (G.mode === 'level') {
      S.stars[G.n] = Math.max(S.stars[G.n] || 0, stars);
      S.best[G.n] = Math.max(S.best[G.n] || 0, G.score);
      if (G.n + 1 > S.unlocked) S.unlocked = Math.min(TOTAL_LEVELS, G.n + 1);
      if (G.n === TOTAL_LEVELS - 1) roundDone = true;
    } else if (G.mode === 'daily') {
      const t = today();
      if (S.daily.last !== t) { S.daily.streak = S.daily.last === t - 1 ? S.daily.streak + 1 : 1; S.daily.last = t; S.daily.best = Math.max(S.daily.best, S.daily.streak); }
    }
    saveNow();
    SFX.win(); buzz([40, 60, 40, 60, 120]);
    Confetti.burst(160);
    const nextN = G.mode === 'level' ? G.n + 1 : null;
    const sh = openSheet(`
      <div class="result-top">
        <div class="trophy">${ico('i-trophy')}</div>
        <div class="big-stars">${[1,2,3].map(i => ico('i-star', i <= stars ? '' : 'off')).join('')}</div>
        <h2>${G.mode === 'level' ? 'Level ' + (G.n + 1) + ' complete!' : G.mode === 'daily' ? 'Daily challenge done!' : 'Review done!'}</h2>
        <p class="muted">Score <b>${G.score}</b> · Bingo lines <b>${G.lines.size}</b>${G.perfect ? ' · Perfect +200' : ''}${G.mode === 'daily' ? ' · Streak <b>' + S.daily.streak + '</b> days' : ''}</p>
      </div>
      <div class="row">
        ${nextN !== null && !roundDone ? `<button class="btn btn-gold grow" data-next>${ico('i-play')} Next level</button>` : ''}
        ${roundDone ? `<button class="btn btn-gold grow" data-round>${ico('i-portal')} Start Round ${S.round + 1}</button>` : ''}
        ${G.mode !== 'level' ? `<button class="btn btn-gold grow" data-home>${ico('i-home')} Home</button>` : ''}
      </div>
      <h3 class="mt">Learn your 9 words</h3>
      ${learnList(G.ids)}
      <div class="copy-box" id="copyAll">${esc(G.ids.map(id => WORDS[id].t + ' – ' + WORDS[id].m).join('\n'))}</div>
      <button class="btn btn-gold btn-wide" data-copyall>${ico('i-copy')} Copy all 9 words</button>
      <div class="row mt">
        ${G.mode === 'level' ? `<button class="btn btn-silver grow" data-replay>${ico('i-review')} Replay</button>` : ''}
        <button class="btn btn-silver grow" data-home2>${ico('i-home')} Home</button>
      </div>`, { dismiss: false });
    wireLearn(sh);
    const mode = G.mode, n = G.n;
    $('[data-copyall]', sh).onclick = () => copyText($('#copyAll').textContent);
    const goHome = () => { closeSheet(); Nav.home(); };
    $$('[data-home],[data-home2]', sh).forEach(b => b.onclick = goHome);
    const nb = $('[data-next]', sh); if (nb) nb.onclick = () => { closeSheet(); setTimeout(() => Game.start('level', n + 1), 60); };
    const rb = $('[data-replay]', sh); if (rb) rb.onclick = () => { closeSheet(); setTimeout(() => Game.start(mode, n), 60); };
    const rd = $('[data-round]', sh); if (rd) rd.onclick = () => { closeSheet(); newRound(); };
  },

  lose() {
    this.stop(); this.record(); SFX.lose(); buzz([200, 100, 200]);
    const missed = G.ids.filter(id => !G.found.has(id) || G.dirty.has(id));
    const mode = G.mode, n = G.n;
    const sh = openSheet(`
      <div class="result-top">
        <div class="broken-hearts">${ico('i-heart')}${ico('i-heart')}${ico('i-heart')}</div>
        <h2>Out of hearts</h2>
        <p class="muted">You found ${G.found.size} of 9 words. Learn these, then try again – you've got this!</p>
      </div>
      <button class="btn btn-gold btn-wide" data-again>${ico('i-review')} Try again</button>
      <h3 class="mt">Words to learn</h3>
      ${learnList(missed)}
      <button class="btn btn-silver btn-wide mt" data-home>${ico('i-home')} Home</button>`, { dismiss: false });
    wireLearn(sh);
    $('[data-again]', sh).onclick = () => { closeSheet(); setTimeout(() => Game.start(mode, n), 60); };
    $('[data-home]', sh).onclick = () => { closeSheet(); Nav.home(); };
  },

  quit() {
    G.paused = true;
    confirmSheet('Leave this level?', 'Your progress in this level will be lost.', 'Leave', () => { this.stop(); Nav.home(); });
    overlayClose = () => { if (G && !G.over) { G.paused = false; G.last = performance.now(); } };
  }
};

/* nearest playable tile to a finger position (tile area + 14 px around it) */
function pickTile(x, y) {
  let best = null, bestD = 1e9;
  $$('#gBoard .tile').forEach(t => {
    if (t.classList.contains('found') || t.classList.contains('gone')) return;
    const r = t.getBoundingClientRect(), pad = 14;
    if (x < r.left - pad || x > r.right + pad || y < r.top - pad || y > r.bottom + pad) return;
    const d = Math.hypot(x - (r.left + r.width / 2), y - (r.top + r.height / 2));
    if (d < bestD) { bestD = d; best = t; }
  });
  return best;
}

function newRound() {
  S.round++; S.unlocked = 0; S.stars = {}; saveNow();
  const sh = openSheet(`<div class="center"><div class="portal"><i></i><i></i><i></i><b>Round ${S.round}</b></div>
    <h2>Welcome to Round ${S.round}!</h2><p>All 100 levels start again – tiles in a new order and a faster timer. Your words and scores are kept.</p>
    <button class="btn btn-gold btn-wide" data-go>${ico('i-play')} Play Level 1</button></div>`, { center: true, dismiss: false });
  Confetti.burst(200);
  SFX.win();
  $('[data-go]', sh).onclick = () => { closeSheet(); setTimeout(() => Game.start('level', 0), 60); };
}

/* learn cards used in results and review */
function learnList(ids) {
  return `<div class="learn-list">${ids.map(id => { const w = WORDS[id]; return `
    <div class="learn" data-id="${id}">
      <div class="learn-term"><span class="status-dot ${wordStatus(id)}"></span>${esc(w.t)}</div>
      ${w.f ? `<div class="learn-full">${esc(w.f)}</div>` : ''}
      <div class="learn-mean">${esc(w.m)}</div>
      <div class="learn-ex">“${esc(w.e)}”</div>
      <div class="learn-tools">
        <button class="icon-btn" data-say aria-label="Hear">${ico('i-speaker')}</button>
        <button class="icon-btn" data-copy aria-label="Copy">${ico('i-copy')}</button>
        <button class="icon-btn" data-share aria-label="Share">${ico('i-share')}</button>
        <button class="icon-btn ${S.fav.includes(id) ? 'on' : ''}" data-fav aria-label="Favorite">${ico('i-star')}</button>
      </div></div>`; }).join('')}</div>`;
}
function wireLearn(root) {
  $$('.learn', root).forEach(c => {
    const w = WORDS[+c.dataset.id];
    $('[data-say]', c).onclick = () => speak(`${w.t}. ${w.f ? w.f + '. ' : ''}${w.m}. For example: ${w.e}`);
    $('[data-copy]', c).onclick = () => copyText(wordText(w));
    $('[data-share]', c).onclick = () => shareText(wordText(w));
    $('[data-fav]', c).onclick = e => { const on = toggleFav(w.id); e.currentTarget.classList.toggle('on', on); toast(on ? 'Added to favorites' : 'Removed from favorites'); };
  });
}

document.addEventListener('visibilitychange', () => {
  if (!G || G.over) return;
  if (document.hidden) G.paused = true; else { G.paused = false; G.last = performance.now(); }
});
