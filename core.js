/* core.js – state, storage, levels, sound, voice, navigation helpers */
'use strict';
const APP_VERSION = '1.2.0 (V03)';
const LEVELS_PER_CHAPTER = 10;
const TOTAL_LEVELS = BANK.length * LEVELS_PER_CHAPTER; // 100
const STORE_KEY = 'bbb_state_v1';
const BOX_DAYS = [0, 0, 1, 3, 7, 16]; // spaced repetition: days until next review for box 0..5

/* ---------- helpers ---------- */
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const ico = (name, cls = '') => `<svg class="i3d ${cls}"><use href="#${name}"/></svg>`;
const today = () => { const d = new Date(); return Math.floor((d.getTime() - d.getTimezoneOffset() * 60000) / 86400000); };
const dateKey = (n = today()) => new Date(n * 86400000).toISOString().slice(0, 10);
function rng(seed) { let s = seed >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }
function shuffle(a, r = Math.random) { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }

/* ---------- word index ---------- */
const WORDS = [];   // flat list {id, ch, t, f, m, e}
BANK.forEach((c, ci) => c.w.forEach(w => WORDS.push({ id: WORDS.length, ch: ci, t: w[0], f: w[1], m: w[2], e: w[3] })));
const CH_START = []; { let n = 0; BANK.forEach((c, i) => { CH_START[i] = n; n += c.w.length; }); }

/* ---------- 100 levels, each a different set of 9 words ---------- */
const LEVELS = (() => {
  const out = [], used = new Set();
  BANK.forEach((c, ci) => {
    const ids = c.w.map((_, k) => CH_START[ci] + k);
    const n = ids.length; // 65
    const firstLevels = Math.floor(n / 9);  // 7 levels of new words
    for (let L = 0; L < LEVELS_PER_CHAPTER; L++) {
      let set;
      if (L < firstLevels) set = ids.slice(L * 9, L * 9 + 9);
      else {
        // mix levels: leftover new words + review words from the chapter, seeded so they never change
        const r = rng(9973 * (ci + 1) + 131 * (L + 1));
        const left = L === firstLevels ? ids.slice(firstLevels * 9) : [];
        let tries = 0;
        do {
          const pool = shuffle(ids.filter(x => !left.includes(x)), r);
          set = left.concat(pool.slice(0, 9 - left.length));
          tries++;
        } while (used.has(set.slice().sort((a, b) => a - b).join(',')) && tries < 50);
      }
      used.add(set.slice().sort((a, b) => a - b).join(','));
      out.push({ ch: ci, n: ci * LEVELS_PER_CHAPTER + L, ids: set, mix: L >= firstLevels });
    }
  });
  return out;
})();

/* ---------- state ---------- */
const DEFAULT_STATE = () => ({
  onboarded: false, round: 1, unlocked: 0, stars: {}, best: {}, score: 0,
  words: {}, fav: [], daily: { last: -1, streak: 0, best: 0 }, hist: {}, bingos: 0, played: 0, bestStreak: 0,
  set: { theme: 'light', font: 'm', sound: true, vib: true, voice: '', rate: 0.95, autoread: false, remind: false }
});
let S = load();
function load() {
  try { const s = JSON.parse(localStorage.getItem(STORE_KEY)); if (s) { const d = DEFAULT_STATE(); return { ...d, ...s, set: { ...d.set, ...s.set }, daily: { ...d.daily, ...s.daily } }; } } catch (e) {}
  return DEFAULT_STATE();
}
let saveTimer = 0;
function save() { clearTimeout(saveTimer); saveTimer = setTimeout(() => { try { localStorage.setItem(STORE_KEY, JSON.stringify(S)); } catch (e) {} }, 120); }
function saveNow() { try { localStorage.setItem(STORE_KEY, JSON.stringify(S)); } catch (e) {} }

/* ---------- spaced repetition ---------- */
function wstat(id) { return S.words[id] || (S.words[id] = { s: 0, c: 0, w: 0, b: 0, d: 0 }); }
function recordWord(id, clean) {
  const st = wstat(id); st.s++;
  if (clean) { st.c++; st.b = Math.min(5, st.b + 1); }
  else { st.w++; st.b = 1; }
  st.d = today() + BOX_DAYS[st.b];
  const h = S.hist[dateKey()] || (S.hist[dateKey()] = { c: 0, w: 0 });
  clean ? h.c++ : h.w++;
  save();
}
function wordStatus(id) { const st = S.words[id]; if (!st || !st.s) return 'new'; return st.b >= 3 ? 'learned' : 'learning'; }
function learnedCount() { return Object.values(S.words).filter(w => w.b >= 3).length; }
function seenCount() { return Object.values(S.words).filter(w => w.s > 0).length; }
function reviewIds() {
  const t = today();
  const seen = Object.entries(S.words).filter(([, w]) => w.s > 0).map(([id, w]) => ({ id: +id, ...w }));
  seen.sort((a, b) => ((a.d <= t ? 0 : 1) - (b.d <= t ? 0 : 1)) || (a.b - b.b) || ((b.w - b.c) - (a.w - a.c)));
  return seen.map(x => x.id);
}
function dueCount() { const t = today(); return Object.values(S.words).filter(w => w.s > 0 && w.d <= t).length; }

/* ---------- timing ---------- */
function clueSeconds(levelN, round) {
  const base = 22 - Math.floor(levelN / 10) * 1.2;      // 22 s → ~11 s
  return Math.max(8, Math.round(base - (round - 1) * 3));
}

/* ---------- sound (generated, no files) ---------- */
let AC = null;
function audio() { if (!AC) { try { AC = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) {} } return AC; }
function tone(freq, dur, type = 'sine', vol = .15, when = 0) {
  const ac = audio(); if (!ac) return;
  const t = ac.currentTime + when, o = ac.createOscillator(), g = ac.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .01); g.gain.exponentialRampToValueAtTime(.001, t + dur);
  o.connect(g).connect(ac.destination); o.start(t); o.stop(t + dur + .02);
}
const SFX = {
  tap() { if (S.set.sound) tone(660, .06, 'triangle', .08); },
  good() { if (S.set.sound) { tone(880, .12, 'sine', .14); tone(1320, .18, 'sine', .1, .08); } },
  bad() { if (S.set.sound) { tone(180, .22, 'sawtooth', .09); tone(140, .25, 'square', .05, .05); } },
  bingo() { if (S.set.sound) [523, 659, 784, 1047].forEach((f, i) => tone(f, .22, 'triangle', .13, i * .09)); },
  win() { if (S.set.sound) [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, .3, 'sine', .13, i * .12)); },
  lose() { if (S.set.sound) [392, 330, 262].forEach((f, i) => tone(f, .35, 'triangle', .12, i * .18)); },
  tick() { if (S.set.sound) tone(1000, .03, 'square', .03); }
};
function buzz(p) { if (S.set.vib && navigator.vibrate) { try { navigator.vibrate(p); } catch (e) {} } }

/* ---------- voice (offline speech on the phone) ---------- */
let VOICES = [];
function loadVoices() { if (!('speechSynthesis' in window)) return; VOICES = speechSynthesis.getVoices().filter(v => /^en/i.test(v.lang)); }
if ('speechSynthesis' in window) { loadVoices(); speechSynthesis.onvoiceschanged = loadVoices; }
function speak(text) {
  if (!('speechSynthesis' in window)) { toast('Voice is not available on this phone'); return; }
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  const v = VOICES.find(v => v.name === S.set.voice) || VOICES.find(v => /en-US/i.test(v.lang)) || VOICES[0];
  if (v) { u.voice = v; u.lang = v.lang; } else u.lang = 'en-US';
  u.rate = S.set.rate || 1;
  speechSynthesis.speak(u);
}

/* ---------- toast / copy / share ---------- */
let toastT = 0;
function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), 2200); }
async function copyText(text) {
  try { await navigator.clipboard.writeText(text); toast('Copied ✓'); }
  catch (e) { const ta = document.createElement('textarea'); ta.value = text; document.body.appendChild(ta); ta.select(); try { document.execCommand('copy'); toast('Copied ✓'); } catch (_) { toast('Copy failed'); } ta.remove(); }
  buzz(15);
}
async function shareText(text) {
  if (navigator.share) { try { await navigator.share({ title: 'Learn Business Buzzword Bingo', text }); } catch (e) {} }
  else copyText(text);
}
function wordText(w) { return `${w.t}${w.f ? ' (' + w.f + ')' : ''} – ${w.m}.\nExample: ${w.e}\n\nLearned with Learn Business Buzzword Bingo`; }
function toggleFav(id) { const i = S.fav.indexOf(id); if (i >= 0) S.fav.splice(i, 1); else S.fav.push(id); save(); buzz(10); return i < 0; }

/* ---------- theme & font ---------- */
function applySettings() {
  document.documentElement.dataset.theme = S.set.theme;
  document.documentElement.dataset.font = S.set.font;
  const m = document.querySelector('meta[name=theme-color]'); if (m) m.content = S.set.theme === 'dark' ? '#2c333b' : '#cfd6de';
}
