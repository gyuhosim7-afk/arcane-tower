// Low-poly art factory: meshes, tower room, particles, telegraphs.
import * as THREE from '../vendor/three/three.module.js';
import { updateModels as toonUpdate } from './toon.js';
import { hasModel, makeModel, updateModelAnims } from './models.js';
import { createDarkSlime, createDarkBat, createDarkSkeleton, createDarkWraith, createDarkWolf, createDarkGolem, createDarkDemon, createDarkTroll, createDarkWisp, createDarkDragon, createSkeletonKing, fitHeight } from './dark.js';
import { makeSpriteObject, ENEMY_SPRITES, BOSS_SPRITES, DEEP_BOSS_SPRITES, hoodPal, R } from './pixels.js';
export { faceCamera } from './pixels.js';

export const IS_MOBILE = matchMedia('(pointer:coarse)').matches || innerWidth < 860;
const LOW = IS_MOBILE || innerWidth < 1200;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
// ?low 는 테스트용 저사양 모드 — 조명·그림자·개수를 줄여 확인이 빠르게 한다
const TEST_LOW = new URLSearchParams(location.search).has('low');

// Pixel look: render at a low internal resolution and let CSS scale it up with
// nearest-neighbour sampling.  Virtual width is high enough that the original
// 12~26px sprites keep their detail on screen.
export const PIXEL_W = 960;
// Keep tall screens near the intended 960x540 pixel-art render budget.
const MAX_PIXEL_AREA = PIXEL_W * 540;
let pixelScale = 1;
export function getPixelScale() { return pixelScale; }

export function makeRenderer(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
  renderer.setPixelRatio(1);
  renderer.shadowMap.enabled = !IS_MOBILE && !TEST_LOW;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.25;
  canvas.style.imageRendering = 'pixelated';
  return renderer;
}

// keep roughly 540 virtual rows like a chunky 2x-scaled pixel game
export function resizePixelCanvas(renderer, w, h) {
  const baseW = PIXEL_W;
  const baseH = Math.max(300, Math.round(PIXEL_W * (h / Math.max(1, w))));
  const scale = Math.min(1, Math.sqrt(MAX_PIXEL_AREA / (baseW * baseH)));
  const renderW = Math.max(1, Math.floor(baseW * scale));
  const renderH = Math.max(1, Math.floor(baseH * scale));
  renderer.setSize(renderW, renderH, false);
  pixelScale = renderH / 540;
  return { w: renderW, h: renderH };
}

// texture filtering: nearest keeps the dot edges crisp at any internal scale
export function pixelate(tex) {
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  return tex;
}

// ---------- shared textures / materials ----------
const glowTex = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grd.addColorStop(0, 'rgba(255,255,255,1)');
  grd.addColorStop(0.35, 'rgba(255,255,255,.5)');
  grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd; g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
})();
export { glowTex };

export function glowSprite(color, size) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glowTex, color, transparent: true, blending: THREE.AdditiveBlending,
    depthWrite: false, toneMapped: false,
  }));
  s.scale.set(size, size, 1);
  return s;
}

// ---------- stone / cloth textures (픽셀 노이즈로 단색 벽의 밋밋함을 없앤다) ----------
const texCache = new Map();
function stoneTexture(base, accent, contrast = 0.1, size = 64) {
  const key = `stone:${base}:${accent}:${contrast}:${size}`;
  if (texCache.has(key)) return texCache.get(key);
  const c = document.createElement('canvas'); c.width = c.height = size;
  const g = c.getContext('2d');
  const bc = new THREE.Color(base), ac = new THREE.Color(accent);
  g.fillStyle = `#${bc.getHexString()}`; g.fillRect(0, 0, size, size);
  // 2~4px 단위의 거친 돌 결
  for (let y = 0; y < size; y += 2) {
    for (let x = 0; x < size; x += 2) {
      const n = (Math.random() - 0.5) * contrast + (Math.sin(x * 0.4 + y * 0.7) * 0.03);
      const col = bc.clone().lerp(ac, Math.max(0, Math.min(1, 0.5 + n))).multiplyScalar(0.86 + Math.random() * 0.28);
      g.fillStyle = `#${col.getHexString()}`;
      g.fillRect(x, y, 2, 2);
    }
  }
  // 균열 — 어두운 1px 선
  g.strokeStyle = 'rgba(0,0,0,.34)'; g.lineWidth = 1;
  for (let i = 0; i < 7; i++) {
    let x = Math.random() * size, y = Math.random() * size;
    g.beginPath(); g.moveTo(x, y);
    for (let k = 0; k < 5; k++) { x += (Math.random() - 0.5) * 12; y += (Math.random() - 0.5) * 12; g.lineTo(x, y); }
    g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.magFilter = THREE.NearestFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  texCache.set(key, t);
  return t;
}

// 바닥에 깔리는 부드러운 빛 웅덩이
export function groundGlow(color, size = 6, opacity = 0.4) {
  const m = new THREE.Mesh(
    new THREE.CircleGeometry(size, 24),
    new THREE.MeshBasicMaterial({
      map: glowTex, color, transparent: true, opacity,
      blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
    }),
  );
  m.rotation.x = -Math.PI / 2;
  m.position.y = 0.09;
  return m;
}

// 바닥 모자이크 — 동심원 돌판 + 방사형 이음선 + 발광 균열을 한 장에 그린다
function floorTexture(T) {
  const key = `floor:${T.floor}:${T.floor2}:${T.accent}`;
  if (texCache.has(key)) return texCache.get(key);
  const S = 512;
  const c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d');
  const base = new THREE.Color(T.floor), alt = new THREE.Color(T.floor2);
  const ac = new THREE.Color(T.accent);
  g.fillStyle = `#${base.getHexString()}`; g.fillRect(0, 0, S, S);
  const cx = S / 2, cy = S / 2;
  // 동심원 돌판
  const rings = 9;
  for (let r = rings; r >= 1; r--) {
    const r0 = (r - 1) / rings * (S / 2), r1 = r / rings * (S / 2);
    const segs = Math.max(6, r * 4);
    for (let i = 0; i < segs; i++) {
      const a0 = (i / segs) * Math.PI * 2, a1 = ((i + 1) / segs) * Math.PI * 2;
      const cc = base.clone().lerp(alt, Math.random() * 0.9).multiplyScalar(0.88 + Math.random() * 0.22);
      g.fillStyle = `#${cc.getHexString()}`;
      g.beginPath();
      g.arc(cx, cy, r1, a0, a1); g.arc(cx, cy, r0, a1, a0, true); g.closePath(); g.fill();
      // 이음선
      g.strokeStyle = 'rgba(4,4,14,.42)'; g.lineWidth = 1.4; g.stroke();
    }
    g.strokeStyle = 'rgba(4,4,14,.55)'; g.lineWidth = 2.2;
    g.beginPath(); g.arc(cx, cy, r1, 0, Math.PI * 2); g.stroke();
  }
  // 표면 노이즈
  for (let i = 0; i < 5200; i++) {
    const x = Math.random() * S, y = Math.random() * S;
    g.fillStyle = `rgba(${Math.random() < 0.5 ? '0,0,0' : '255,255,255'},${Math.random() * 0.05})`;
    g.fillRect(x, y, 2, 2);
  }
  // 발광 균열 — 강조색이 스며 나온다
  g.strokeStyle = `#${ac.getHexString()}`;
  g.lineWidth = 1.6; g.globalAlpha = 0.5;
  for (let i = 0; i < 10; i++) {
    let a = Math.random() * Math.PI * 2, r = 20 + Math.random() * (S / 2 - 30);
    let x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r;
    g.beginPath(); g.moveTo(x, y);
    for (let k = 0; k < 6; k++) {
      a += (Math.random() - 0.5) * 0.6; const step = 8 + Math.random() * 18;
      x += Math.cos(a) * step; y += Math.sin(a) * step; g.lineTo(x, y);
    }
    g.stroke();
  }
  g.globalAlpha = 1;
  const t = new THREE.CanvasTexture(c);
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  texCache.set(key, t);
  return t;
}

// 걸개 깃발 — 테마 강조색 천이 기둥 사이에 늘어져 방에 색을 준다
function bannerMesh(T, w = 2.1, h = 5.4) {
  const key = `banner:${T.stone}:${T.accent}`;
  if (!texCache.has(key)) {
    const c = document.createElement('canvas'); c.width = 64; c.height = 160;
    const g = c.getContext('2d');
    const st = new THREE.Color(T.stone), ac = new THREE.Color(T.accent);
    g.fillStyle = `#${st.clone().multiplyScalar(1.6).getHexString()}`; g.fillRect(0, 0, 64, 160);
    g.fillStyle = `#${ac.getHexString()}`;
    g.globalAlpha = 0.85; g.fillRect(6, 0, 6, 160); g.fillRect(52, 0, 6, 160);
    g.globalAlpha = 0.5; g.fillRect(16, 0, 3, 160); g.fillRect(45, 0, 3, 160);
    g.globalAlpha = 1;
    // 중앙 문양
    g.strokeStyle = `#${ac.getHexString()}`; g.lineWidth = 3;
    g.beginPath(); g.arc(32, 74, 15, 0, Math.PI * 2); g.stroke();
    g.beginPath(); g.moveTo(32, 51); g.lineTo(32, 97); g.moveTo(9, 74); g.lineTo(55, 74); g.stroke();
    g.beginPath(); g.arc(32, 74, 7, 0, Math.PI * 2); g.fill();
    // 아래 끝 물결
    g.fillStyle = `#${st.getHexString()}`;
    for (let x = 0; x < 64; x += 8) { g.beginPath(); g.moveTo(x, 160); g.lineTo(x + 4, 150); g.lineTo(x + 8, 160); g.fill(); }
    const t = new THREE.CanvasTexture(c);
    t.magFilter = THREE.NearestFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
    t.colorSpace = THREE.SRGBColorSpace;
    texCache.set(key, t);
  }
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(w, h, 1, 6),
    new THREE.MeshStandardMaterial({
      map: texCache.get(key), side: THREE.DoubleSide, roughness: 0.9, metalness: 0,
      emissive: T.accent, emissiveMap: texCache.get(key), emissiveIntensity: 0.16,
    }),
  );
  m.userData.banner = { h };
  return m;
}

const matCache = new Map();
export function mat(color, opts = {}) {
  const key = color + JSON.stringify(opts);
  if (!matCache.has(key)) {
    const material = new THREE.MeshStandardMaterial({
      color, roughness: 0.78, metalness: 0.06, flatShading: true, ...opts,
    });
    material.userData.shared = true;
    matCache.set(key, material);
  }
  return matCache.get(key);
}
export function basic(color, opts = {}) {
  return new THREE.MeshBasicMaterial({ color, toneMapped: false, ...opts });
}

function shadowify(obj, on = !IS_MOBILE) {
  obj.traverse(o => { if (o.isMesh) { o.castShadow = on; o.receiveShadow = on; } });
  return obj;
}

// ---------- the player (원작 도트 마법사) ----------
let heroSprite = null;
export function createPlayer() {
  const g = new THREE.Group();
  const pal = hoodPal(['#6c4c8e', '#44306c', '#22163a', '#d070ff'], '#c9a6ff');
  heroSprite = hasModel('kkMage')
    ? makeModel('kkMage', { height: 2.1, bright: true, shadow: false, anim: 'idle', hide: ['Spellbook', '1H_Wand'] })
    : makeSpriteObject(R.hood, pal, 2.3, { glow: 0.18, shadow: false, dark: 1.9 });
  g.add(heroSprite);

  // 이름은 예전 3D 모델과 맞춰 둔다 (장비 색·애니메이션이 이 객체들을 쓴다)
  const bodyMat = new THREE.MeshBasicMaterial({ visible: false });
  const trimMat = new THREE.MeshBasicMaterial({ color: 0xa678ff });
  const skirt = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.01, 0.01), bodyMat);
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.01, 0.01), bodyMat);
  const staff = new THREE.Group();
  const orb = new THREE.Mesh(new THREE.SphereGeometry(0.01), trimMat);
  const orbGlow = glowSprite(0xa678ff, 1.0); orbGlow.position.set(0.6, 1.7, 0.2);
  const chestGlow = new THREE.Mesh(new THREE.SphereGeometry(0.01), trimMat);
  chestGlow.position.set(0, 1.5, 0.2);
  const armR = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.01, 0.01), bodyMat);
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.01, 0.01), bodyMat);
  const hem = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.01, 0.01), bodyMat);
  const eyeL = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.01, 0.01), bodyMat);
  const eyeR = eyeL.clone();
  const light = new THREE.PointLight(0xa678ff, 7, 9, 2);
  light.position.set(0.5, 1.9, 0.2);
  staff.add(orb, orbGlow);
  g.add(skirt, torso, staff, chestGlow, armR, head, hem, eyeL, eyeR, light);

  g.userData = { skirt, staff, orb, orbGlow, light, head, armR, eyeL, eyeR, chestGlow, torso, hem, pixel: true };
  return g;
}

// 장비 색을 픽셀 그림에 입힌다
export function tintHero(g, robeHex, trimHex) {
  if (!heroSprite) return;
  const m = heroSprite.userData.pixelMat;
  if (m && heroSprite.userData.model) { /* 귀여운 모델은 원래 색 그대로 둔다 */ }
  else if (m) m.color.set(new THREE.Color(0xffffff).lerp(new THREE.Color(robeHex), 0.35));
  g.userData.orbGlow.material.color.set(trimHex);
}

// ---------- pixel enemies (원작 2D 도트를 3D로 세운다) ----------
export function createEnemyMesh(type) {
  // 귀여운 무료 모델 (KayKit 해골 · Quaternius Ultimate Monsters, 모두 CC0)
  const M = { sat: 0.8, dark: 1.0, anim: 'walk' };
  const KK_ENEMY = {
    // 몹: KayKit 해골 4종 + Quaternius Bestiary(임프·퍼글린)
    slime: ['kkSkelMinion', { height: 1.8, anim: 'walk', eyeGlow: 0xff5a10 }],
    bat: ['beImp', { ...M, height: 1.9, clips: 'ual', variant: 1 }],
    skeleton: ['kkSkelWarrior', { height: 2.0, anim: 'walk', eyeGlow: 0xff5a10 }],
    wraith: ['kkSkelRogue', { height: 2.0, anim: 'walk', eyeGlow: 0x6affe8, rim: 0x3affd8 }],
    riftfang: ['bePuglin', { ...M, height: 1.9, clips: 'ual', variant: 3 }],
    abyssalArcanist: ['kkSkelMage', { height: 2.3, anim: 'walk', tint: 0x7a3aff, tintK: 0.35, eyeGlow: 0xc94cff, rim: 0x9a3aff }],
    obsidianGuard: ['bePuglin', { ...M, height: 2.6, clips: 'ual', variant: 1, rim: 0xff5a7a }],
  };
  if (KK_ENEMY[type] && hasModel(KK_ENEMY[type][0])) {
    const g = makeModel(KK_ENEMY[type][0], KK_ENEMY[type][1]);
    g.userData.baseY = 0; g.userData.fly = false; g.userData.ground = true; // 땅을 걷는 모델
    const hg = glowSprite(0xffffff, 1.6); hg.position.y = 1.0; hg.material.opacity = 0; g.add(hg);
    g.userData.hitGlow = hg;
    return g;
  }
  if (type === 'slime' || type === 'bat' || type === 'skeleton') {
    // 디아블로풍 3D 모델 (픽셀 대신)
    const g = type === 'bat' ? createDarkBat() : type === 'skeleton' ? createDarkSkeleton() : createDarkSlime();
    g.userData.baseY = 0; g.userData.fly = type === 'bat';
    const hg = glowSprite(0xffffff, 1.6);
    hg.position.y = 0.8; hg.material.opacity = 0; g.add(hg);
    g.userData.hitGlow = hg;
    return g;
  }
  const CREATURE = {
    wraith: () => createDarkWraith(),
    riftfang: () => createDarkWolf(),
    obsidianGuard: () => createDarkGolem({ color: 0x241c2c, glow: 0xff5a7a, spikes: true }),
  };
  if (CREATURE[type]) {
    const spec0 = ENEMY_SPRITES[type];
    const g = fitHeight(CREATURE[type](), spec0?.h || 2);
    g.userData.baseY = 0; g.userData.fly = !!spec0?.fly; g.userData.dark = true;
    const hg = glowSprite(0xffffff, 1.6); hg.position.y = 0.9; hg.material.opacity = 0; g.add(hg);
    g.userData.hitGlow = hg;
    return g;
  }
  if (type === 'abyssalArcanist' && hasModel('witch')) {
    const g = makeModel('witch', { height: 2.3, tint: 0x5a2a8a, tintK: 0.6, dark: 0.75, rim: 0xc94cff, anim: 'walk' });
    g.userData.baseY = 0; g.userData.fly = false;
    const hg = glowSprite(0xffffff, 1.6); hg.position.y = 1.1; hg.material.opacity = 0; g.add(hg);
    g.userData.hitGlow = hg;
    return g;
  }
  const spec = ENEMY_SPRITES[type] || ENEMY_SPRITES.slime;
  const g = makeSpriteObject(spec.rows(), spec.map, spec.h || 1.7, { glow: 0.16, toon: true });
  g.userData.pixel = true;
  g.userData.baseY = 0;
  g.userData.fly = !!spec.fly;
  const hg = glowSprite(0xffffff, 1.6);
  hg.position.y = (spec.h || 1.7) * 0.55; hg.material.opacity = 0; g.add(hg);
  g.userData.hitGlow = hg;
  return g;
}

export function createBossMesh(tier = 0) {
  const spec = BOSS_SPRITES[tier % BOSS_SPRITES.length];
  const MAKERS = [
    () => createSkeletonKing(),
    () => createDarkDemon({ color: 0x5a1810, glow: 0xff6a1a }),
    () => createDarkTroll(),
    () => createDarkWisp({ color: 0xffe36e, dark: 0x2a0a4a }),
    () => createDarkGolem({ color: 0x2a1a14, glow: 0xff7a1a, spikes: true }),
  ];
  const BOSS_MODEL = [
    ['kkSkelWarrior', { eyeGlow: 0xff3a10, tint: 0xd8c8a0, tintK: 0.15 }],
    ['umDemon', { sat: 0.85, dark: 1.0 }],
    ['umYeti', { sat: 0.85, dark: 1.0 }],
    ['umGolem', { sat: 0.85, dark: 1.05, tint: 0xffe36e, tintK: 0.3 }],
    ['umTribal', { sat: 0.85, dark: 1.0, tint: 0xff7a1a, tintK: 0.25 }],
  ][tier % 5];
  const g = hasModel(BOSS_MODEL[0])
    ? makeModel(BOSS_MODEL[0], { height: spec.h || 4.4, anim: 'walk', ...BOSS_MODEL[1] })
    : fitHeight(MAKERS[tier % 5](), spec.h || 4.4);
  const color = [0x8f7bff, 0xff6a3d, 0x5fc8ff, 0xffe36e, 0x9bd45e][tier % 5];
  const glow = glowSprite(color, 4.5); glow.material.opacity = 0.4; glow.position.y = (spec.h || 4.4) * 0.5; g.add(glow);
  const light = new THREE.PointLight(color, 12, 18, 2); light.position.y = (spec.h || 4.4) * 0.6; g.add(light);
  g.userData = { ...g.userData, halo: glow, glow, light, pixel: true, fly: !!spec.fly };
  return g;
}

export function createDeepBossMesh(key) {
  const spec = DEEP_BOSS_SPRITES[key] || DEEP_BOSS_SPRITES.dreadMarshal;
  const MODEL_BOSS = {
    dreadMarshal: ['kkKnight', { tint: 0x3a2050, tintK: 0.5, dark: 0.85, rim: 0xc94cff, hide: ['2H_Sword', '1H_Sword_Offhand', 'Badge_Shield', 'Rectangle_Shield', 'Round_Shield'] }],
    voidTyrant: ['umImp', { sat: 0.8, tint: 0x7a2aff, tintK: 0.45, rim: 0xc94cff }],
    underdeepGatekeeper: ['umOrcSkull', { sat: 0.8, tint: 0x8a1a3a, tintK: 0.35, rim: 0xff3a6a }],
    underdeepCore: ['umDragon', { sat: 0.85, tint: 0x6a1a8a, tintK: 0.35, rim: 0xff3a6a }],
    underdeepLord: ['kkSkelMage', { tint: 0xff3a3a, tintK: 0.3, eyeGlow: 0xff2a2a, rim: 0xff3a3a }],
    underdeepOrigin: ['umDemon', { sat: 0.85, tint: 0xffc84a, tintK: 0.35, rim: 0xffd84a }],
  };
  const DEEP_MAKERS = {
    voidTyrant: () => createDarkDemon({ color: 0x2a1036, glow: 0xc94cff, wing: 0x2a0a3a, eye: 0xff7ad9 }),
    underdeepGatekeeper: () => createDarkGolem({ color: 0x1c1422, glow: 0xff3a6a, spikes: true }),
    underdeepCore: () => createDarkDragon({ color: 0x24102c, glow: 0xff3a6a }),
    underdeepOrigin: () => createDarkDemon({ color: 0x4a1418, glow: 0xffd84a, wing: 0x3a0a10, eye: 0xff3a3a, crown: 0xffd84a }),
  };
  const mb = MODEL_BOSS[key];
  const g = mb && hasModel(mb[0])
    ? makeModel(mb[0], { height: spec.h || 4.6, anim: 'walk', ...mb[1] })
    : DEEP_MAKERS[key] ? fitHeight(DEEP_MAKERS[key](), spec.h || 4.6)
      : makeSpriteObject(spec.rows(), spec.map, spec.h || 4.6, { glow: 0.3, toon: true, dark: 0.62 });
  const color = DEEP_BOSS_COLORS[key] || 0xc94cff;
  const glow = glowSprite(color, 4.8); glow.material.opacity = 0.4; glow.position.y = (spec.h || 4.6) * 0.5; g.add(glow);
  const light = new THREE.PointLight(color, 13, 20, 2); light.position.y = (spec.h || 4.6) * 0.6; g.add(light);
  const halo = new THREE.Mesh(new THREE.TorusGeometry(1.5, 0.07, 6, 26), basic(color, { transparent: true, opacity: 0.6 }));
  halo.rotation.x = Math.PI / 2; halo.position.y = (spec.h || 4.6) * 0.75; g.add(halo);
  g.userData = { ...g.userData, halo, glow, light, pixel: true, fly: !!spec.fly };
  return g;
}

export const DEEP_BOSS_COLORS = {
  dreadMarshal: 0xff7ad9, voidTyrant: 0xc94cff, underdeepGatekeeper: 0xc94cff,
  underdeepCore: 0xff3a6a, underdeepLord: 0x3ff0e0, underdeepOrigin: 0x3ff0e0,
};

function _unusedEnemyMesh(type) {
  const g = new THREE.Group();
  const defs = {
    slime: () => {
      const body = new THREE.Mesh(new THREE.IcosahedronGeometry(0.62, 0), mat(0x4fc47a, { emissive: 0x0d3b1e, emissiveIntensity: 0.5 }));
      body.position.y = 0.5; body.scale.y = 0.78; g.add(body);
      const eyeMat = basic(0x0a1a0e);
      for (const s of [-1, 1]) {
        const e = new THREE.Mesh(new THREE.SphereGeometry(0.09, 6, 5), eyeMat);
        e.position.set(0.2 * s, 0.6, 0.5); g.add(e);
        const hl = new THREE.Mesh(new THREE.SphereGeometry(0.03, 4, 3), basic(0xffffff));
        hl.position.set(0.2 * s + 0.03, 0.63, 0.57); g.add(hl);
      }
      const core = glowSprite(0x8effb0, 0.9); core.position.y = 0.5; g.add(core);
      g.userData.anim = 'bounce';
      return body;
    },
    skeleton: () => {
      const bone = mat(0xe4dfcd);
      const skull = new THREE.Mesh(new THREE.IcosahedronGeometry(0.3, 0), bone);
      skull.position.y = 1.55; g.add(skull);
      const jaw = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.1, 0.22), bone);
      jaw.position.set(0, 1.37, 0.09); g.add(jaw);
      for (const s of [-1, 1]) {
        const socket = new THREE.Mesh(new THREE.SphereGeometry(0.075, 5, 4), basic(0xff5a3c));
        socket.position.set(0.11 * s, 1.6, 0.24); g.add(socket);
      }
      const spine = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.8, 4), bone);
      spine.position.y = 1.05; g.add(spine);
      for (let i = 0; i < 3; i++) {
        const rib = new THREE.Mesh(new THREE.TorusGeometry(0.24 - i * 0.03, 0.033, 4, 7, Math.PI), bone);
        rib.rotation.set(Math.PI / 2, 0, Math.PI); rib.position.set(0, 1.32 - i * 0.14, 0.02); g.add(rib);
      }
      const pelvis = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.16, 0.18), bone);
      pelvis.position.y = 0.62; g.add(pelvis);
      for (const s of [-1, 1]) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.04, 0.6, 4), bone);
        leg.position.set(0.13 * s, 0.3, 0); g.add(leg);
        const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.035, 0.62, 4), bone);
        arm.position.set(0.32 * s, 1.15, 0); arm.rotation.z = 0.25 * s; g.add(arm);
      }
      const bow = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.025, 4, 8, Math.PI * 1.1), mat(0x6b4a2f));
      bow.position.set(-0.42, 1.15, 0.22); bow.rotation.set(0, 0, -1.1); g.add(bow);
      const glow = glowSprite(0xff7a50, 0.9); glow.position.y = 1.6; g.add(glow);
      g.userData.anim = 'walk';
      return skull;
    },
    bat: () => {
      const body = new THREE.Mesh(new THREE.IcosahedronGeometry(0.26, 0), mat(0x6a3d9e, { emissive: 0x210a3b, emissiveIntensity: 0.6 }));
      body.position.y = 1.25; g.add(body);
      for (const s of [-1, 1]) {
        const wing = new THREE.Mesh(new THREE.ConeGeometry(0.34, 0.75, 3), mat(0x4a2a72, { side: THREE.DoubleSide }));
        wing.position.set(0.36 * s, 1.3, -0.05); wing.rotation.set(0, 0, s * Math.PI / 2); wing.scale.z = 0.16;
        g.add(wing);
        if (s < 0) g.userData.wingL = wing; else g.userData.wingR = wing;
        const eye = new THREE.Mesh(new THREE.SphereGeometry(0.04, 4, 3), basic(0xffe36e));
        eye.position.set(0.08 * s, 1.31, 0.22); g.add(eye);
      }
      g.userData.anim = 'fly';
      return body;
    },
    wraith: () => {
      const cloak = new THREE.Mesh(new THREE.ConeGeometry(0.5, 1.5, 6, 1), mat(0x1d6f6a, { emissive: 0x0a3f3c, emissiveIntensity: 0.8, transparent: true, opacity: 0.85 }));
      cloak.position.y = 1.0; g.add(cloak);
      const skull = new THREE.Mesh(new THREE.IcosahedronGeometry(0.22, 0), basic(0xbdffe8));
      skull.position.y = 1.72; g.add(skull);
      for (const s of [-1, 1]) {
        const eye = new THREE.Mesh(new THREE.SphereGeometry(0.05, 4, 3), basic(0x053a36));
        eye.position.set(0.08 * s, 1.75, 0.2); g.add(eye);
      }
      const glow = glowSprite(0x6fe6d8, 1.5); glow.position.y = 1.2; g.add(glow);
      g.userData.anim = 'float';
      return cloak;
    },
  };
  const body = defs[type]();
  g.userData.body = body;
  shadowify(g);
  return g;
}

let roomGroup = null;
// 넓은 투기장 안에서 몸을 숨길 수 있는 엄폐물 목록 (원형 충돌)
export const ROOM_OBSTACLES = [];
export function setObstacles(list) {
  ROOM_OBSTACLES.length = 0;
  for (const o of list) ROOM_OBSTACLES.push(o);
}

// 하늘 대신 수직 그라데이션 배경 — 단색보다 깊어 보인다
export function skyGradient(bg, accent) {
  const key = `sky:${bg}:${accent}`;
  if (!texCache.has(key)) {
    const c = document.createElement('canvas'); c.width = 8; c.height = 256;
    const g = c.getContext('2d');
    const grd = g.createLinearGradient(0, 0, 0, 256);
    const deep = new THREE.Color(bg);
    const halo = new THREE.Color(accent).multiplyScalar(0.34);
    grd.addColorStop(0, `#${deep.clone().multiplyScalar(0.55).getHexString()}`);
    grd.addColorStop(0.45, `#${deep.clone().lerp(halo, 0.35).getHexString()}`);
    grd.addColorStop(1, `#${deep.getHexString()}`);
    g.fillStyle = grd; g.fillRect(0, 0, 8, 256);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.magFilter = THREE.LinearFilter;
    texCache.set(key, t);
  }
  const tex = texCache.get(key);
  tex.mapping = THREE.EquirectangularReflectionMapping;
  return tex;
}
const gradientBg = (T) => skyGradient(T.bg, T.accent);

export function buildRoom(scene, T, floor) {
  if (roomGroup) {
    scene.remove(roomGroup);
    roomGroup.traverse(o => { if (o.geometry) o.geometry.dispose(); });
  }
  const g = new THREE.Group();
  scene.add(g);
  roomGroup = g;
  const obstacles = [];

  // --- 바닥: 넓은 원형 + 모자이크 텍스처 ---
  const R_OUT = 25;
  const fTex = floorTexture(T);
  fTex.repeat.set(1, 1);
  const floorMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(R_OUT, R_OUT + 1.2, 1.1, 64, 1),
    new THREE.MeshStandardMaterial({ map: fTex, color: 0xffffff, roughness: 0.9, metalness: 0.05 }),
  );
  floorMesh.position.y = -0.55; floorMesh.receiveShadow = true; g.add(floorMesh);

  // 바깥쪽은 부드럽게 어두워지게 (딱딱한 원형 경계 대신 그라데이션)
  const duskTex = (() => {
    const k = 'duskmask';
    if (!texCache.has(k)) {
      const c = document.createElement('canvas'); c.width = c.height = 256;
      const g2 = c.getContext('2d');
      const grd = g2.createRadialGradient(128, 128, 60, 128, 128, 128);
      grd.addColorStop(0, 'rgba(4,3,10,0)');
      grd.addColorStop(0.62, 'rgba(4,3,10,.14)');
      grd.addColorStop(1, 'rgba(4,3,10,.72)');
      g2.fillStyle = grd; g2.fillRect(0, 0, 256, 256);
      const t = new THREE.CanvasTexture(c);
      t.colorSpace = THREE.SRGBColorSpace;
      texCache.set(k, t);
    }
    return texCache.get(k);
  })();
  const outerDusk = new THREE.Mesh(
    new THREE.CircleGeometry(R_OUT + 1.2, 64),
    new THREE.MeshBasicMaterial({ map: duskTex, transparent: true, depthWrite: false, toneMapped: false }),
  );
  outerDusk.rotation.x = -Math.PI / 2; outerDusk.position.y = 0.085; g.add(outerDusk);

  // 가운데 마당 표시 — 바닥을 덮지 않는 얇은 테만
  const pitRim = new THREE.Mesh(new THREE.RingGeometry(7.4, 7.8, 64),
    basic(T.accent, { transparent: true, opacity: 0.3, side: THREE.DoubleSide, depthWrite: false }));
  pitRim.rotation.x = -Math.PI / 2; pitRim.position.y = 0.12; g.add(pitRim);

  // --- 가운데 룬: 여러 겹 링 + 회전하는 문양 ---
  const rune1 = new THREE.Mesh(new THREE.RingGeometry(3.4, 4.4, 12), basic(T.accent, { transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false }));
  rune1.rotation.x = -Math.PI / 2; rune1.position.y = 0.14; g.add(rune1);
  const rune2 = new THREE.Mesh(new THREE.RingGeometry(11.6, 11.9, 96), basic(T.accent, { transparent: true, opacity: 0.14, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false }));
  rune2.rotation.x = -Math.PI / 2; rune2.position.y = 0.14; g.add(rune2);

  const emblem = new THREE.Group();
  emblem.position.y = 0.16;
  const eRings = [
    { ri: 2.5, ro: 2.66, op: 0.5, spin: 1 },
    { ri: 4.9, ro: 5.0, op: 0.34, spin: -1 },
    { ri: 8.2, ro: 8.4, op: 0.22, spin: 1 },
  ];
  const spinRings = [];
  for (const r of eRings) {
    const ring = new THREE.Mesh(new THREE.RingGeometry(r.ri, r.ro, 72),
      basic(T.accent, { transparent: true, opacity: r.op, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false }));
    ring.rotation.x = -Math.PI / 2; ring.userData.spin = r.spin; emblem.add(ring); spinRings.push(ring);
  }
  // 12방위 룬 표식
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const mark = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.5),
      basic(T.accent, { transparent: true, opacity: 0.42, blending: THREE.AdditiveBlending, depthWrite: false }));
    mark.rotation.set(-Math.PI / 2, 0, -a + Math.PI / 4);
    mark.position.set(Math.cos(a) * 6.6, 0, Math.sin(a) * 6.6);
    emblem.add(mark);
  }
  // 중앙 발광 웅덩이
  const pulse = new THREE.Mesh(new THREE.CircleGeometry(2.2, 32),
    basic(T.accent, { transparent: true, opacity: 0.1, blending: THREE.AdditiveBlending, depthWrite: false }));
  pulse.rotation.x = -Math.PI / 2; emblem.add(pulse);
  g.add(emblem);

  // --- 엄폐 기둥 6개 (가운데 홀과 외곽 사이) ---
  const covers = [];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.26;
    const cr = 12.4;
    const x = Math.cos(a) * cr, z = Math.sin(a) * cr;
    const block = new THREE.Group();
    const hi = 3.0 + (i % 2) * 0.6;
    // 그림자 속에서도 기둥이 새까맣게 죽지 않도록 약한 자체 발광을 준다.
    // 재질은 기둥마다 따로 둬서 카메라가 가까우면 반투명으로 흐려지게 한다.
    const colTex = stoneTexture(T.stone, T.floor2, 0.3, 48);
    colTex.repeat.set(2, 2);
    const colMat = new THREE.MeshStandardMaterial({ map: colTex, color: 0xffffff, roughness: 0.86, metalness: 0.1, emissive: 0x2a2640, emissiveIntensity: 0.9 }).clone();
    const col = new THREE.Mesh(new THREE.CylinderGeometry(1.25, 1.5, hi, 10), colMat);
    col.position.y = hi / 2; col.castShadow = true; col.receiveShadow = true; block.add(col);
    const capMat = mat(T.floor2, { emissive: 0x24203a, emissiveIntensity: 0.85 }).clone();
    const cap = new THREE.Mesh(new THREE.BoxGeometry(3.0, 0.34, 3.0), capMat);
    cap.position.y = hi + 0.17; cap.rotation.y = Math.PI / 4; block.add(cap);
    // 밑동 넓은 받침
    const foot = new THREE.Mesh(new THREE.CylinderGeometry(1.7, 1.85, 0.36, 8), mat(T.floor2, { emissive: 0x201c33, emissiveIntensity: 0.8 }));
    foot.position.y = 0.18; block.add(foot);
    const rune = new THREE.Mesh(new THREE.RingGeometry(1.55, 1.75, 12), basic(T.accent, { transparent: true, opacity: 0.5, side: THREE.DoubleSide }));
    rune.rotation.x = -Math.PI / 2; rune.position.y = 0.2; block.add(rune);
    // 기둥을 감는 발광 띠
    const bandMat = basic(T.accent, { transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false });
    const band = new THREE.Mesh(new THREE.TorusGeometry(1.32, 0.055, 4, 20), bandMat);
    band.rotation.x = Math.PI / 2; band.position.y = hi * 0.72; block.add(band);
    const band2 = band.clone(); band2.position.y = hi * 0.34; band2.scale.setScalar(1.06); block.add(band2);
    const pillarGlow = groundGlow(T.accent, 2.4, 0.16); block.add(pillarGlow);
    block.position.set(x, 0, z);
    block.userData.mats = [colMat, capMat];
    g.add(block);
    covers.push(block);
    obstacles.push({ x, z, r: 1.75, h: hi, cover: block });
  }

  // --- 사방 테두리 단: 바닥과 벽 사이를 잇는 얇은 턱 (열린 링이라 바닥을 덮지 않는다) ---
  for (let t = 0; t < 2; t++) {
    const rr = 20.6 + t * 1.9;
    const step = new THREE.Mesh(
      new THREE.RingGeometry(rr, rr + 1.9, 64),
      basic(t % 2 ? T.floor2 : T.stone, { side: THREE.DoubleSide }),
    );
    step.rotation.x = -Math.PI / 2;
    step.position.y = 0.13 + t * 0.02;
    g.add(step);
  }

  // --- 벽과 횃불: 더 높고 넓게 ---
  const lights = [];
  const N = 26;
  const wallTex = stoneTexture(T.stone, T.floor2, 0.26, 64);
  wallTex.repeat.set(3, 1);
  const wallMat = new THREE.MeshStandardMaterial({ map: wallTex, color: 0xffffff, roughness: 0.94, metalness: 0.06, emissive: 0x252039, emissiveIntensity: 1.0 });
  for (let i = 0; i < N; i++) {
    const a = (i / N) * Math.PI * 2;
    const x = Math.cos(a) * R_OUT, z = Math.sin(a) * R_OUT;
    const wall = new THREE.Mesh(new THREE.BoxGeometry(7.2, 2.6, 1.2), wallMat);
    wall.position.set(x, 1.0, z); wall.rotation.y = -a + Math.PI / 2; wall.receiveShadow = true; g.add(wall);
    const cap = new THREE.Mesh(new THREE.BoxGeometry(7.5, 0.24, 1.45), mat(T.floor2, { emissive: 0x201c33, emissiveIntensity: 0.9 }));
    cap.position.set(x, 2.44, z); cap.rotation.y = wall.rotation.y; g.add(cap);
    // 벽 하단 발광 띠 — 방의 윤곽을 잡아 준다
    if (i % 2 === 0) {
      const strip = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 0.1),
        basic(T.accent, { transparent: true, opacity: 0.45, blending: THREE.AdditiveBlending, depthWrite: false }));
      strip.position.set(Math.cos(a) * (R_OUT - 0.62), 1.75, Math.sin(a) * (R_OUT - 0.62));
      strip.rotation.y = -a - Math.PI / 2;
      g.add(strip);
    }
  }
  // 아치형 높은 기둥
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2 + Math.PI / 12;
    const x = Math.cos(a) * 23, z = Math.sin(a) * 23;
    const pTex = stoneTexture(T.stone, T.floor2, 0.28, 48); pTex.repeat.set(1.6, 3);
    const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.95, 11, 8),
      new THREE.MeshStandardMaterial({ map: pTex, color: 0xffffff, roughness: 0.88, metalness: 0.08, emissive: 0x2a2640, emissiveIntensity: 0.95 }));
    pillar.position.set(x, 5.5, z); pillar.castShadow = true; g.add(pillar);
    const base = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.5, 0.6, 8), mat(T.floor2, { emissive: 0x201c33, emissiveIntensity: 0.85 }));
    base.position.set(x, 0.3, z); g.add(base);
    const top = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 0.75, 0.7, 8), mat(T.floor2, { emissive: 0x201c33, emissiveIntensity: 0.85 }));
    top.position.set(x, 11.1, z); g.add(top);
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.8, 0.08, 5, 12), basic(T.accent, { transparent: true, opacity: 0.6 }));
    band.position.set(x, 6.4, z); band.rotation.x = Math.PI / 2; g.add(band);
    if (i % 2 === 0) {
      const torch = new THREE.Group();
      const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 0.9, 5), mat(0x4a3423));
      stick.position.y = 0.5; stick.rotation.z = 0.35; torch.add(stick);
      const flame = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.62, 6), basic(T.flame, { transparent: true, opacity: 0.92 }));
      flame.position.set(-0.16, 1.0, 0); torch.add(flame);
      const core = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.4, 5), basic(0xffffff, { transparent: true, opacity: 0.8 }));
      core.position.set(-0.16, 0.94, 0); torch.add(core);
      const glow = glowSprite(T.flame, 2.6); glow.position.set(-0.16, 1.0, 0); torch.add(glow);
      torch.position.set(x * 0.96, 4.2, z * 0.96);
      // 횃불이 벽 쪽을 향하도록
      torch.rotation.y = -a + Math.PI;
      g.add(torch);
      // 바닥에 내려앉는 불빛 웅덩이
      const pool = groundGlow(T.flame, 4.2, 0.1);
      pool.position.set(x * 0.9, 0.1, z * 0.9); pool.userData.baseOpacity = 0.1; g.add(pool);
      if (lights.length < (LOW ? 2 : 5)) {
        const pl = new THREE.PointLight(T.flame, 34, 26, 2);
        pl.position.set(x * 0.94, 5.2, z * 0.94); g.add(pl);
        lights.push({ pl, flame, core, pool, base: 34, seed: Math.random() * 10 });
      }
    }
  }

  // --- 기둥 사이 걸개와 아치 ---
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + Math.PI / 12;
    const x = Math.cos(a) * 23, z = Math.sin(a) * 23;
    const ban = bannerMesh(T, 2.4, 6.2);
    ban.position.set(x * 0.97, 7.4, z * 0.97);
    // 안쪽(방 중앙)을 향하게 — 바깥을 향하면 안에서 안 보인다
    ban.rotation.y = Math.atan2(-Math.cos(a), -Math.sin(a));
    g.add(ban);
    // 기둥 위를 잇는 아치
    const a2 = a + Math.PI / 12;
    const mx = Math.cos(a2) * 22.4, mz = Math.sin(a2) * 22.4;
    const arch = new THREE.Mesh(
      new THREE.TorusGeometry(3.5, 0.26, 4, 14, Math.PI * 0.92),
      mat(T.stone, { emissive: 0x2a2640, emissiveIntensity: 0.9 }),
    );
    arch.position.set(mx, 10.2, mz);
    arch.rotation.set(0, -a2 + Math.PI / 2, Math.PI * 0.04);
    g.add(arch);
  }

  // --- 매달린 수정 샹들리에: 방 중심의 초점 ---
  const chand = new THREE.Group();
  const chainMat = mat(0x2a2640, { metalness: 0.6, emissive: 0x1a1530, emissiveIntensity: 1 });
  const chain = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 6, 4), chainMat);
  chain.position.y = 3; chand.add(chain);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(2.0, 0.12, 5, 16), basic(T.accent, { transparent: true, opacity: 0.7 }));
  ring.rotation.x = Math.PI / 2; chand.add(ring);
  const crystals = [];
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const cr = new THREE.Mesh(new THREE.OctahedronGeometry(0.34, 0),
      basic(T.accent, { transparent: true, opacity: 0.85 }));
    cr.position.set(Math.cos(a) * 2.0, -0.34, Math.sin(a) * 2.0);
    chand.add(cr); crystals.push({ mesh: cr, phase: i * 0.9 });
  }
  const chandGlow = glowSprite(T.accent, 9); chandGlow.position.y = -0.2; chand.add(chandGlow);
  chand.position.set(0, 14.5, 0);
  g.add(chand);
  const chandLight = new THREE.PointLight(T.accent, 40, 30, 2);
  chandLight.position.set(0, 13, 0); g.add(chandLight);

  // --- 위에서 내려오는 빛줄기 (신전 분위기) ---
  if (!TEST_LOW) {
    for (let i = 0; i < (LOW ? 2 : 4); i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      const shaft = new THREE.Mesh(
        new THREE.ConeGeometry(3.2, 18, 12, 1, true),
        new THREE.MeshBasicMaterial({
          color: T.accent, transparent: true, opacity: 0.05, blending: THREE.AdditiveBlending,
          depthWrite: false, side: THREE.DoubleSide, toneMapped: false,
        }),
      );
      shaft.position.set(Math.cos(a) * 14, 9, Math.sin(a) * 14);
      g.add(shaft);
    }
  }

  // --- 먼 첨탑 (떠다니는 잔해는 가까이서 종이 조각처럼 보여 뺐다) ---
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    const spire = new THREE.Mesh(new THREE.ConeGeometry(1.8, 16 + Math.random() * 12, 6),
      mat(T.stone, { emissive: 0x2a2640, emissiveIntensity: 0.85 }));
    spire.position.set(Math.cos(a) * 44, 3, Math.sin(a) * 44); g.add(spire);
  }

  // --- 중앙 보조 조명: 안쪽 벽면이 새까맣게 죽지 않게 ---
  const fill = new THREE.PointLight(T.accent, 90, 70, 2);
  fill.position.set(0, 11, 0);
  g.add(fill);

  // --- 떠도는 마법 입자 ---
  const moteGeo = new THREE.PlaneGeometry(1, 1);
  const moteMat = new THREE.MeshBasicMaterial({ map: glowTex, color: T.accent, transparent: true, opacity: 0.5,
    blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
  const motes = new THREE.InstancedMesh(moteGeo, moteMat, LOW ? 50 : 110);
  const dummy = new THREE.Object3D();
  const moteData = [];
  for (let i = 0; i < motes.count; i++) {
    const a = Math.random() * Math.PI * 2, r = Math.random() * 23;
    moteData.push({ a, r, y: 0.5 + Math.random() * 8, s: 0.4 + Math.random() * 1.4, sp: 0.15 + Math.random() * 0.4 });
  }
  g.add(motes);

  setObstacles(obstacles);
  g.userData = { rune1, rune2, motes, moteData, dummy, lights, floorMesh, covers, emblem, spinRings, pulse, crystals, chand, chandGlow, chandLight };

  scene.background = gradientBg(T);
  scene.fog = new THREE.FogExp2(T.fog, 0.013);
  return g;
}

export function getRoom() { return roomGroup; }

export function animateRoom(room, t, dt, camera) {
  if (!room) return;
  const d = room.userData;
  d.camera = camera;
  d.rune1.rotation.z += dt * 0.18;
  d.rune2.rotation.z -= dt * 0.09;
  d.rune1.material.opacity = 0.18 + Math.sin(t * 1.6) * 0.07;
  if (d.spinRings) {
    for (const ring of d.spinRings) ring.rotation.z += dt * 0.05 * ring.userData.spin;
  }
  if (d.pulse) {
    const k = 0.5 + Math.sin(t * 1.2) * 0.5;
    d.pulse.material.opacity = 0.06 + k * 0.1;
    d.pulse.scale.setScalar(0.92 + k * 0.14);
  }
  if (d.chand) {
    d.chand.rotation.y += dt * 0.12;
    d.chand.position.y = 14.5 + Math.sin(t * 0.7) * 0.18;
    for (const c of d.crystals) {
      c.mesh.rotation.y += dt * 1.4; c.mesh.rotation.x += dt * 0.7;
      c.mesh.position.y = -0.34 + Math.sin(t * 2 + c.phase) * 0.12;
      c.mesh.material.opacity = 0.6 + Math.sin(t * 2.6 + c.phase) * 0.28;
    }
    if (d.chandGlow) d.chandGlow.scale.setScalar(8.4 + Math.sin(t * 1.8) * 0.8);
    if (d.chandLight) d.chandLight.intensity = 34 + Math.sin(t * 2.1) * 7;
  }
  for (const L of d.lights) {
    const flick = 0.82 + Math.sin(t * 7 + L.seed) * 0.1 + Math.sin(t * 17 + L.seed) * 0.05;
    L.pl.intensity = L.base * flick;
    L.flame.scale.y = 0.9 + Math.sin(t * 9 + L.seed) * 0.14;
    L.flame.scale.x = 1 + Math.sin(t * 13 + L.seed) * 0.08;
    if (L.core) L.core.scale.y = 0.85 + Math.sin(t * 21 + L.seed) * 0.16;
    if (L.pool) L.pool.material.opacity = (L.pool.userData.baseOpacity || 0.1) * (0.7 + flick * 0.45);
  }
  for (let i = 0; i < d.motes.count; i++) {
    const m = d.moteData[i];
    const a = m.a + t * m.sp * 0.15;
    d.dummy.position.set(Math.cos(a) * m.r, m.y + Math.sin(t * m.sp + i) * 0.5, Math.sin(a) * m.r);
    // 부드러운 불티가 카메라를 향하도록
    if (d.camera) d.dummy.quaternion.copy(d.camera.quaternion);
    else d.dummy.rotation.set(t * m.sp, t * m.sp * 1.3, 0);
    d.dummy.scale.setScalar(m.s * 0.24 * (0.7 + Math.sin(t * 2 + i) * 0.25));
    d.dummy.updateMatrix();
    d.motes.setMatrixAt(i, d.dummy.matrix);
  }
  d.motes.instanceMatrix.needsUpdate = true;
  room.children.forEach(o => {
    if (o.userData.float) {
      const f = o.userData.float;
      o.position.y = f.y + Math.sin(t * f.speed + f.off) * 0.7;
      o.rotation.y += dt * 0.08;
    }
  });
}

// 충격 링 / 별빛 텍스처
const ringTex = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d');
  g.strokeStyle = '#fff'; g.lineWidth = 5;
  g.beginPath(); g.arc(32, 32, 25, 0, Math.PI * 2); g.stroke();
  g.lineWidth = 2; g.globalAlpha = 0.5;
  g.beginPath(); g.arc(32, 32, 16, 0, Math.PI * 2); g.stroke();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
})();
const starTex = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(32, 32, 0, 32, 32, 20);
  grd.addColorStop(0, 'rgba(255,255,255,1)');
  grd.addColorStop(0.4, 'rgba(255,255,255,.55)');
  grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd; g.beginPath(); g.arc(32, 32, 20, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#fff';
  for (const r of [0, Math.PI / 2]) {
    g.save(); g.translate(32, 32); g.rotate(r);
    g.beginPath(); g.moveTo(0, -30); g.lineTo(3.2, 0); g.lineTo(0, 30); g.lineTo(-3.2, 0); g.fill();
    g.restore();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
})();

// 충격 링 / 별빛 텍스처 (위에서 정의)
export class ImpactFX {
  constructor(scene, max = 24) {
    this.scene = scene;
    this.pool = [];
    const ringGeo = new THREE.PlaneGeometry(1, 1);
    for (let i = 0; i < max; i++) {
      const grp = new THREE.Group();
      const ring = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({
        map: ringTex, color: 0xffffff, transparent: true, opacity: 0,
        blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false,
      }));
      grp.add(ring);
      const star = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({
        map: starTex, color: 0xffffff, transparent: true, opacity: 0,
        blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false,
      }));
      grp.add(star);
      grp.visible = false;
      scene.add(grp);
      this.pool.push({ grp, ring, star, life: 0, max: 1, size: 1, boss: false });
    }
    this.i = 0;
  }
  spawn(pos, color = 0xffffff, size = 1, boss = false) {
    const o = this.pool[this.i = (this.i + 1) % this.pool.length];
    o.life = o.max = boss ? 0.32 : 0.22;
    o.size = size * (boss ? 1.6 : 1);
    o.boss = boss;
    o.grp.position.copy(pos);
    o.grp.visible = true;
    o.ring.material.color.setHex(color);
    o.star.material.color.setHex(color);
    o.star.rotation.z = Math.random() * Math.PI * 2;
  }
  update(dt, camera) {
    for (const o of this.pool) {
      if (o.life <= 0) continue;
      o.life -= dt;
      if (o.life <= 0) { o.grp.visible = false; continue; }
      const k = 1 - o.life / o.max;         // 0 → 1
      const ease = 1 - (1 - k) * (1 - k);
      const s = o.size * (0.3 + ease * 1.0);
      o.ring.scale.setScalar(s);
      // 카메라 바로 앞(자기 중심 폭발 등)에서는 화면을 덮으므로 가까우면 지운다
      let near = 1;
      if (camera) {
        o.grp.quaternion.copy(camera.quaternion);
        near = clamp((camera.position.distanceTo(o.grp.position) - 1.6) / 3.2, 0, 1);
      }
      if (near <= 0.01) { o.grp.visible = false; continue; }
      o.ring.material.opacity = (1 - k) * (o.boss ? 0.85 : 0.6) * near;
      o.star.scale.setScalar(s * 0.62);
      o.star.material.opacity = (1 - k) * 0.55 * near;
      o.star.rotation.z += dt * 4;
    }
  }
}

// ---------- particle pool (one instanced mesh) ----------
export class Particles {
  constructor(scene, max = IS_MOBILE ? 260 : 520) {
    this.max = max; this.i = 0; this.alive = 0; this.colorsDirty = false;
    // 각진 입체 대신 카메라를 향하는 부드러운 발광 쿼드 — 연기·불티처럼 보인다
    const geo = new THREE.PlaneGeometry(1, 1);
    const m = new THREE.MeshBasicMaterial({
      map: glowTex, transparent: true, opacity: 1, blending: THREE.AdditiveBlending,
      depthWrite: false, toneMapped: false,
    });
    this.mesh = new THREE.InstancedMesh(geo, m, max);
    this.mesh.frustumCulled = false;
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    scene.add(this.mesh);
    this.data = Array.from({ length: max }, () => ({
      p: new THREE.Vector3(), v: new THREE.Vector3(), life: 0, max: 1, size: 1, spin: 0, color: new THREE.Color(),
    }));
    this.dummy = new THREE.Object3D();
    for (let i = 0; i < max; i++) {
      this.dummy.position.set(0, -999, 0); this.dummy.scale.setScalar(0); this.dummy.updateMatrix();
      this.mesh.setMatrixAt(i, this.dummy.matrix);
      this.mesh.setColorAt(i, new THREE.Color(1, 1, 1));
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }
  spawn(pos, color, count = 8, opt = {}) {
    const { speed = 4, up = 2.5, life = 0.55, size = 1, gravity = 7, spread = 1, dir = null } = opt;
    for (let n = 0; n < count; n++) {
      const i = this.i;
      const d = this.data[i];
      this.i = (this.i + 1) % this.max;
      if (d.life <= 0) this.alive++;
      d.p.copy(pos);
      d.v.set((Math.random() - 0.5) * 2, Math.random(), (Math.random() - 0.5) * 2).normalize().multiplyScalar(speed * (0.35 + Math.random()));
      if (dir) d.v.addScaledVector(dir, speed * 0.55 * spread);
      d.v.y += up * (0.4 + Math.random() * 0.8);
      d.color.set(color);
      this.mesh.setColorAt(i, d.color);
      this.colorsDirty = true;
      d.max = d.life = life * (0.65 + Math.random() * 0.7);
      d.size = size * (0.5 + Math.random());
      d.gravity = gravity; d.spin = Math.random() * 8;
      d.v.x += (Math.random() - 0.5) * 1.4; d.v.z += (Math.random() - 0.5) * 1.4;
    }
  }
  update(dt, camera) {
    if (this.alive === 0) return;
    const dmy = this.dummy;
    let matrixDirty = false;
    for (let i = 0; i < this.max; i++) {
      const d = this.data[i];
      if (d.life <= 0) continue;
      d.life -= dt;
      if (d.life <= 0) {
        dmy.position.set(0, -999, 0); dmy.scale.setScalar(0); dmy.updateMatrix(); this.mesh.setMatrixAt(i, dmy.matrix);
        this.alive--; matrixDirty = true; continue;
      }
      d.v.y -= d.gravity * dt;
      d.v.multiplyScalar(1 - dt * 1.6);
      d.p.addScaledVector(d.v, dt);
      if (d.p.y < 0.06) { d.p.y = 0.06; d.v.y *= -0.35; d.v.x *= 0.7; d.v.z *= 0.7; }
      const k = d.life / d.max;
      dmy.position.copy(d.p);
      // 카메라를 향하게 — 멀리서도 같은 모양의 둥근 불티로 보인다
      if (camera) dmy.quaternion.copy(camera.quaternion);
      else dmy.rotation.set(d.spin * d.life, d.spin * d.life * 0.7, 0);
      dmy.scale.setScalar(Math.max(0.001, 0.28 * d.size * (0.4 + k * 0.9)));
      dmy.updateMatrix();
      this.mesh.setMatrixAt(i, dmy.matrix);
      matrixDirty = true;
    }
    if (matrixDirty) this.mesh.instanceMatrix.needsUpdate = true;
    if (this.colorsDirty && this.mesh.instanceColor) {
      this.mesh.instanceColor.needsUpdate = true;
      this.colorsDirty = false;
    }
  }
  burst(pos, color, count, opt) {
    this.spawn(pos, color, count, opt);
  }
}

// ---------- telegraph rings ----------
export class Telegraphs {
  constructor(scene) {
    this.scene = scene; this.list = [];
    this.pool = [];
    for (let i = 0; i < 14; i++) this.pool.push(this.make());
  }
  make() {
    const g = new THREE.Group();
    const disc = new THREE.Mesh(new THREE.CircleGeometry(1, 40), new THREE.MeshBasicMaterial({
      color: 0xff2a2a, transparent: true, opacity: 0.26, depthWrite: false, side: THREE.DoubleSide, toneMapped: false,
    }));
    disc.rotation.x = -Math.PI / 2; g.add(disc);
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.9, 1.0, 44), new THREE.MeshBasicMaterial({
      color: 0xff5a3d, transparent: true, opacity: 0.9, depthWrite: false, side: THREE.DoubleSide, toneMapped: false,
    }));
    ring.rotation.x = -Math.PI / 2; g.add(ring);
    const fill = new THREE.Mesh(new THREE.CircleGeometry(1, 40), new THREE.MeshBasicMaterial({
      color: 0xff4d2a, transparent: true, opacity: 0.0, depthWrite: false, side: THREE.DoubleSide, toneMapped: false,
    }));
    fill.rotation.x = -Math.PI / 2; fill.position.y = 0.002; g.add(fill);
    g.visible = false;
    this.scene.add(g);
    return { g, disc, ring, fill, active: false, x: 0, z: 0, r: 0, t: 0, dur: 1, onDone: null };
  }
  show(x, z, r, dur, color = 0xff3a2a, onDone = null) {
    const t = this.pool.find(o => !o.active) || this.pool[0];
    t.active = true; t.x = x; t.z = z; t.r = r; t.t = 0; t.dur = dur; t.onDone = onDone; t.fired = false;
    t.g.position.set(x, 0.08, z); t.g.visible = true;
    t.disc.material.color.setHex(color);
    t.ring.material.color.setHex(color);
    t.fill.material.color.setHex(color);
    t.disc.scale.setScalar(r);
    t.ring.scale.setScalar(r);
    t.fill.scale.setScalar(0.001);
    t.fill.material.opacity = 0.0;
    return t;
  }
  update(dt) {
    for (const t of this.list) { /* legacy */ }
    for (const t of this.pool) {
      if (!t.active) continue;
      t.t += dt;
      const k = Math.min(1, t.t / t.dur);
      t.fill.scale.setScalar(Math.max(0.001, t.r * k));
      t.fill.material.opacity = 0.12 + k * 0.24 + Math.sin(t.t * 22) * 0.05;
      t.ring.material.opacity = 0.6 + Math.sin(t.t * 18) * 0.3;
      t.ring.scale.setScalar(t.r * (1 + Math.sin(t.t * 9) * 0.02));
      if (k >= 1 && !t.fired) {
        t.fired = true;
        t.onDone?.();
        t.active = false; t.g.visible = false;
      }
    }
  }
}

// ---------- projectile visuals ----------
export function createProjMesh(color, big = false) {
  const g = new THREE.Group();
  const core = new THREE.Mesh(new THREE.IcosahedronGeometry(big ? 0.24 : 0.15, 1), basic(color));
  g.add(core);
  const glow = glowSprite(color, big ? 1.8 : 1.2); g.add(glow);
  const trailGeo = new THREE.ConeGeometry(big ? 0.2 : 0.13, big ? 1.6 : 1.1, 5, 1, true);
  const trail = new THREE.Mesh(trailGeo, basic(color, { transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false }));
  trail.rotation.x = Math.PI / 2; trail.position.z = -0.6; g.add(trail);
  const light = IS_MOBILE ? null : new THREE.PointLight(color, 3, 5, 2);
  if (light) g.add(light);
  g.userData = { core, glow, trail, light };
  return g;
}

// ---------- floating pickups ----------
export function createPickupMesh(kind, color) {
  const g = new THREE.Group();
  if (kind === 'gold') {
    const m = mat(0xffcf6e, { metalness: 0.8, roughness: 0.25, emissive: 0x6b4400, emissiveIntensity: 0.6 });
    const coin = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.05, 8), m);
    coin.rotation.x = Math.PI / 2; g.add(coin);
    const gl = glowSprite(0xffcf6e, 0.8); g.add(gl);
  } else if (kind === 'hp') {
    const m = mat(0xff5f7a, { emissive: 0x5a0014, emissiveIntensity: 0.8 });
    const a = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.1, 0.1), m);
    const b = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.34, 0.1), m);
    g.add(a, b);
    const gl = glowSprite(0xff6a84, 0.9); g.add(gl);
  } else {
    const m = mat(color, { emissive: new THREE.Color(color).multiplyScalar(0.4).getHex(), emissiveIntensity: 0.9 });
    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 0), m); g.add(gem);
    const gl = glowSprite(color, 1.0); g.add(gl);
    g.userData.spin = gem;
  }
  return g;
}

export function disposeObject(obj) {
  obj.traverse(o => {
    if (o.geometry) o.geometry.dispose();
    const materials = Array.isArray(o.material) ? o.material : [o.material];
    for (const material of materials) if (material && !material.userData?.shared) material.dispose?.();
  });
}
export function updateModels(dt) { toonUpdate(dt); updateModelAnims(dt); }
// 주인공 모델 애니메이션 (모델이 없으면 아무 일도 안 한다)
export function heroAnim(name, once = false) { heroSprite?.userData?.play?.(name, once); }
