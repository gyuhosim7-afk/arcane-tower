// Bootstrap: shows startup errors instead of a silent blank screen, then loads the game.
const box = document.getElementById('bootErr');
let errCount = 0;
const show = m => {
  if (!box) return;
  if (errCount++ > 6) return;
  box.style.display = 'block';
  box.textContent += m + '\n';
  if (errCount > 6) box.textContent += '(같은 오류가 반복되어 표시를 멈췄습니다)\n';
};
window.addEventListener('error', e => {
  if (e.message) show('ERROR: ' + e.message + (e.filename ? ' @ ' + e.filename.split('/').pop() + ':' + e.lineno : ''));
});
window.addEventListener('unhandledrejection', e => show('REJECT: ' + ((e.reason && e.reason.message) || e.reason)));

const step = async (label, fn) => {
  try { await fn(); show('OK ' + label); }
  catch (e) { show('FAIL ' + label + ': ' + ((e && e.message) || e)); throw e; }
};

if (location.search.includes('diag')) {
  (async () => {
    try {
      await step('data', () => import('./data.js'));
      await step('audio', () => import('./audio.js'));
      await step('three', () => import('../vendor/three/three.module.js'));
      await step('art', () => import('./art.js'));
      await step('main', () => import('./main.js'));
      show('DIAG DONE');
    } catch (e) { show('DIAG STOPPED'); }
  })();
} else {
  // 무료 3D 모델(glb)을 먼저 불러온 뒤 게임을 켠다 (실패해도 직접 만든 모델로 계속 진행)
  import('./toon.js')
    .then(t => t.preloadModels(new URL('../', import.meta.url).href))
    .catch(() => {})
    .then(() => import('./main.js'))
    .catch(e => {
    show('BOOT FAIL: ' + ((e && e.message) || e));
    if (e && e.stack) show(String(e.stack).split('\n').slice(0, 5).join('\n'));
  });
}
