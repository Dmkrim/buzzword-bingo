/* main.js – start the app */
'use strict';
(function init() {
  applySettings();
  mountCoins();
  Strip.start();
  $$('.nav-btn').forEach(b => b.onclick = () => Nav.go(b.dataset.go));
  $('#backBtn').onclick = () => Nav.back();
  $('#brandHome').onclick = () => { if (Nav.cur !== 'game') Nav.home(); };
  history.replaceState({ root: 1 }, '');
  Nav.go('home');
  setTimeout(() => {
    $('#splash').classList.add('hide');
    if (!S.onboarded) setTimeout(() => Onboarding.show(), 350);
  }, 1900);
  if ('serviceWorker' in navigator) {
    addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
  }
  // first tap unlocks audio on Android
  addEventListener('pointerdown', () => audio(), { once: true });
})();
