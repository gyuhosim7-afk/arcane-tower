// Low-poly art factory: meshes, tower room, particles, telegraphs.
import * as THREE from '../vendor/three/three.module.js';
import { makeSpriteObject, ENEMY_SPRITES, BOSS_SPRITES, DEEP_BOSS_SPRITES, hoodPal, R } from './pixels.js';
export { faceCamera } from './pixels.js';

export const IS_MOBILE = matchMedia('(pointer:coarse)').matches || innerWidth < 860;
const LOW = IS_MOBILE || innerWidth < 1200;
// ?low 는 테스트용 저사양 모드 — 조명·그림자·개수를 줄여 확인이 빠르게 한다
const TEST_LOW = new URLSearchParams(location.search).has('low');

// Pixel look: render at a low internal resolution and let CSS scale it up with
// nearest-neighbour sampling.  Virtual width is high enough that the original
// 12~26px sprites keep their detail on screen.
export const PIXEL_W = 960;
let pixelScale = 1;
export function getPixelScale() { return pixelScale; }

export function makeRenderer(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
  renderer.setPixelRatio(1);
  renderer.shadowMap.enabled = !IS_MOBILE && !TEST_LOW;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.25;
  canvas.style.imageRendering = 'pixelated';
  return renderer;
}

// keep roughly 540 virtual rows like a chunky 2x-scaled pixel game
export function resizePixelCanvas(renderer, w, h) {
  const vh = Math.max(300, Math.round(PIXEL_W * (h / Math.max(1, w))));
  renderer.setSize(PIXEL_W, vh, false);
  pixelScale = vh / 540;
  return { w: PIXEL_W, h: vh };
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

export function glowSprite(color, size) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glowTex, color, transparent: true, blending: THREE.AdditiveBlending,
    depthWrite: false, toneMapped: false,
  }));
  s.scale.set(size, size, 1);
  return s;
}

const matCache = new Map();
export function mat(color, opts = {}) {
  const key = color + JSON.stringify(opts);
  if (!matCache.has(key)) {
    matCache.set(key, new THREE.MeshStandardMaterial({
      color, roughness: 0.78, metalness: 0.06, flatShading: true, ...opts,
    }));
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
  heroSprite = makeSpriteObject(R.hood, pal, 2.3, { glow: 0.18, shadow: false });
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
  if (m) m.color.set(new THREE.Color(0xffffff).lerp(new THREE.Color(robeHex), 0.35));
  g.userData.orbGlow.material.color.set(trimHex);
}

// ---------- pixel enemies (원작 2D 도트를 3D로 세운다) ----------
export function createEnemyMesh(type) {
  const spec = ENEMY_SPRITES[type] || ENEMY_SPRITES.slime;
  const g = makeSpriteObject(spec.rows(), spec.map, spec.h || 1.7, { glow: 0.16 });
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
  const g = makeSpriteObject(spec.rows(), spec.map, spec.h || 4.4, { glow: 0.3 });
  const color = [0x8f7bff, 0xff6a3d, 0x5fc8ff, 0xffe36e, 0x9bd45e][tier % 5];
  const glow = glowSprite(color, 7.5); glow.position.y = (spec.h || 4.4) * 0.5; g.add(glow);
  const light = new THREE.PointLight(color, 12, 18, 2); light.position.y = (spec.h || 4.4) * 0.6; g.add(light);
  g.userData = { ...g.userData, halo: glow, glow, light, pixel: true, fly: !!spec.fly };
  return g;
}

export function createDeepBossMesh(key) {
  const spec = DEEP_BOSS_SPRITES[key] || DEEP_BOSS_SPRITES.dreadMarshal;
  const g = makeSpriteObject(spec.rows(), spec.map, spec.h || 4.6, { glow: 0.3 });
  const color = DEEP_BOSS_COLORS[key] || 0xc94cff;
  const glow = glowSprite(color, 8); glow.position.y = (spec.h || 4.6) * 0.5; g.add(glow);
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

export function buildRoom(scene, T, floor) {
  if (roomGroup) {
    scene.remove(roomGroup);
    roomGroup.traverse(o => { if (o.geometry) o.geometry.dispose(); });
  }
  const g = new THREE.Group();
  scene.add(g);
  roomGroup = g;
  const obstacles = [];

  // --- 바닥: 넓은 원형 ---
  const R_OUT = 25;
  const floorMesh = new THREE.Mesh(new THREE.CylinderGeometry(R_OUT, R_OUT + 1.2, 1.1, 32, 1), mat(T.floor, { roughness: 0.95 }));
  floorMesh.position.y = -0.55; floorMesh.receiveShadow = true; g.add(floorMesh);

  // 가운데 마당 표시 — 바닥을 덮지 않는 얇은 테만
  const pitRim = new THREE.Mesh(new THREE.RingGeometry(7.4, 7.8, 40),
    basic(T.accent, { transparent: true, opacity: 0.3, side: THREE.DoubleSide, depthWrite: false }));
  pitRim.rotation.x = -Math.PI / 2; pitRim.position.y = 0.12; g.add(pitRim);

  // --- 바닥 돌판: 넓어진 만큼 여러 겹으로 ---
  for (let r = 0; r < 6; r++) {
    const rad = 4.6 + r * 3.6;
    const count = 8 + r * 6;
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + r * 0.27;
      const tile = new THREE.Mesh(new THREE.BoxGeometry(2.4 - r * 0.1, 0.1, 2.8 - r * 0.1),
        mat(i % 4 === 0 ? T.floor2 : T.floor, { roughness: 1 }));
      tile.position.set(Math.cos(a) * rad, 0.05, Math.sin(a) * rad);
      tile.rotation.y = -a; tile.receiveShadow = true;
      g.add(tile);
    }
  }

  // --- 가운데 룬 ---
  const rune1 = new THREE.Mesh(new THREE.RingGeometry(3.4, 4.4, 12), basic(T.accent, { transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false }));
  rune1.rotation.x = -Math.PI / 2; rune1.position.y = 0.14; g.add(rune1);
  const rune2 = new THREE.Mesh(new THREE.RingGeometry(11.6, 11.9, 64), basic(T.accent, { transparent: true, opacity: 0.14, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false }));
  rune2.rotation.x = -Math.PI / 2; rune2.position.y = 0.14; g.add(rune2);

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
    const colMat = mat(T.stone, { emissive: 0x2a2640, emissiveIntensity: 0.9 }).clone();
    const col = new THREE.Mesh(new THREE.CylinderGeometry(1.25, 1.5, hi, 8), colMat);
    col.position.y = hi / 2; col.castShadow = true; col.receiveShadow = true; block.add(col);
    const capMat = mat(T.floor2, { emissive: 0x24203a, emissiveIntensity: 0.85 }).clone();
    const cap = new THREE.Mesh(new THREE.BoxGeometry(3.0, 0.34, 3.0), capMat);
    cap.position.y = hi + 0.17; cap.rotation.y = Math.PI / 4; block.add(cap);
    const rune = new THREE.Mesh(new THREE.RingGeometry(1.55, 1.75, 8), basic(T.accent, { transparent: true, opacity: 0.5, side: THREE.DoubleSide }));
    rune.rotation.x = -Math.PI / 2; rune.position.y = 0.2; block.add(rune);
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
      new THREE.RingGeometry(rr, rr + 1.9, 48),
      basic(t % 2 ? T.floor2 : T.stone, { side: THREE.DoubleSide }),
    );
    step.rotation.x = -Math.PI / 2;
    step.position.y = 0.13 + t * 0.02;
    g.add(step);
  }

  // --- 벽과 횃불: 더 높고 넓게 ---
  const lights = [];
  const N = 26;
  for (let i = 0; i < N; i++) {
    const a = (i / N) * Math.PI * 2;
    const x = Math.cos(a) * R_OUT, z = Math.sin(a) * R_OUT;
    const wall = new THREE.Mesh(new THREE.BoxGeometry(7.2, 2.6, 1.2), mat(T.stone, { roughness: 0.95, emissive: 0x252039, emissiveIntensity: 1.0 }));
    wall.position.set(x, 1.0, z); wall.rotation.y = -a + Math.PI / 2; wall.receiveShadow = true; g.add(wall);
    const cap = new THREE.Mesh(new THREE.BoxGeometry(7.5, 0.24, 1.45), mat(T.floor2, { emissive: 0x201c33, emissiveIntensity: 0.9 }));
    cap.position.set(x, 2.44, z); cap.rotation.y = wall.rotation.y; g.add(cap);
  }
  // 아치형 높은 기둥
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2 + Math.PI / 12;
    const x = Math.cos(a) * 23, z = Math.sin(a) * 23;
    const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.95, 11, 7), mat(T.stone, { emissive: 0x2a2640, emissiveIntensity: 0.95 }));
    pillar.position.set(x, 5.5, z); pillar.castShadow = true; g.add(pillar);
    const base = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.5, 0.6, 7), mat(T.floor2, { emissive: 0x201c33, emissiveIntensity: 0.85 }));
    base.position.set(x, 0.3, z); g.add(base);
    const top = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 0.75, 0.7, 7), mat(T.floor2, { emissive: 0x201c33, emissiveIntensity: 0.85 }));
    top.position.set(x, 11.1, z); g.add(top);
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.8, 0.08, 5, 8), basic(T.accent, { transparent: true, opacity: 0.6 }));
    band.position.set(x, 6.4, z); band.rotation.x = Math.PI / 2; g.add(band);
    if (i % 2 === 0) {
      const torch = new THREE.Group();
      const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 0.9, 5), mat(0x4a3423));
      stick.position.y = 0.5; stick.rotation.z = 0.35; torch.add(stick);
      const flame = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.62, 5), basic(T.flame, { transparent: true, opacity: 0.92 }));
      flame.position.set(-0.16, 1.0, 0); torch.add(flame);
      const glow = glowSprite(T.flame, 2.6); glow.position.set(-0.16, 1.0, 0); torch.add(glow);
      torch.position.set(x * 0.96, 4.2, z * 0.96);
      g.add(torch);
      if (lights.length < (LOW ? 2 : 5)) {
        const pl = new THREE.PointLight(T.flame, 30, 22, 2);
        pl.position.set(x * 0.94, 5.2, z * 0.94); g.add(pl); lights.push({ pl, flame, base: 30, seed: Math.random() * 10 });
      }
    }
  }

  // --- 떠다니는 잔해와 먼 첨탑 ---
  for (let i = 0; i < (LOW ? 14 : 30); i++) {
    const a = Math.random() * Math.PI * 2, r = 34 + Math.random() * 18;
    const rock = new THREE.Mesh(new THREE.IcosahedronGeometry(0.5 + Math.random() * 1.4, 0),
      mat(T.stone, { emissive: 0x3a3460, emissiveIntensity: 1.4 }));
    rock.position.set(Math.cos(a) * r, 6 + Math.random() * 13, Math.sin(a) * r);
    rock.rotation.set(Math.random(), Math.random(), Math.random());
    rock.userData.float = { y: rock.position.y, speed: 0.4 + Math.random() * 0.6, off: Math.random() * 6 };
    g.add(rock);
  }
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
  const moteGeo = new THREE.TetrahedronGeometry(0.08, 0);
  const moteMat = basic(T.accent, { transparent: true, opacity: 0.65, blending: THREE.AdditiveBlending, depthWrite: false });
  const motes = new THREE.InstancedMesh(moteGeo, moteMat, LOW ? 50 : 110);
  const dummy = new THREE.Object3D();
  const moteData = [];
  for (let i = 0; i < motes.count; i++) {
    const a = Math.random() * Math.PI * 2, r = Math.random() * 23;
    moteData.push({ a, r, y: 0.5 + Math.random() * 8, s: 0.4 + Math.random() * 1.4, sp: 0.15 + Math.random() * 0.4 });
  }
  g.add(motes);

  setObstacles(obstacles);
  g.userData = { rune1, rune2, motes, moteData, dummy, lights, floorMesh, covers };

  scene.background = new THREE.Color(T.bg);
  scene.fog = new THREE.FogExp2(T.fog, 0.013);
  return g;
}

export function getRoom() { return roomGroup; }

export function animateRoom(room, t, dt) {
  if (!room) return;
  const d = room.userData;
  d.rune1.rotation.z += dt * 0.18;
  d.rune2.rotation.z -= dt * 0.09;
  d.rune1.material.opacity = 0.18 + Math.sin(t * 1.6) * 0.07;
  for (const L of d.lights) {
    L.pl.intensity = L.base * (0.82 + Math.sin(t * 7 + L.seed) * 0.1 + Math.sin(t * 17 + L.seed) * 0.05);
    L.flame.scale.y = 0.9 + Math.sin(t * 9 + L.seed) * 0.14;
  }
  for (let i = 0; i < d.motes.count; i++) {
    const m = d.moteData[i];
    const a = m.a + t * m.sp * 0.15;
    d.dummy.position.set(Math.cos(a) * m.r, m.y + Math.sin(t * m.sp + i) * 0.5, Math.sin(a) * m.r);
    d.dummy.rotation.set(t * m.sp, t * m.sp * 1.3, 0);
    d.dummy.scale.setScalar(m.s * (0.7 + Math.sin(t * 2 + i) * 0.25));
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

// ---------- particle pool (one instanced mesh) ----------
export class Particles {
  constructor(scene, max = IS_MOBILE ? 260 : 520) {
    this.max = max; this.i = 0; this.alive = 0;
    const geo = new THREE.TetrahedronGeometry(0.11, 0);
    const m = new THREE.MeshBasicMaterial({ transparent: true, opacity: 1, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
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
      const d = this.data[this.i];
      this.i = (this.i + 1) % this.max;
      d.p.copy(pos);
      d.v.set((Math.random() - 0.5) * 2, Math.random(), (Math.random() - 0.5) * 2).normalize().multiplyScalar(speed * (0.35 + Math.random()));
      if (dir) d.v.addScaledVector(dir, speed * 0.55 * spread);
      d.v.y += up * (0.4 + Math.random() * 0.8);
      d.color.set(color);
      d.max = d.life = life * (0.65 + Math.random() * 0.7);
      d.size = size * (0.5 + Math.random());
      d.gravity = gravity; d.spin = Math.random() * 8;
      d.v.x += (Math.random() - 0.5) * 1.4; d.v.z += (Math.random() - 0.5) * 1.4;
    }
  }
  update(dt) {
    const dmy = this.dummy;
    for (let i = 0; i < this.max; i++) {
      const d = this.data[i];
      if (d.life <= 0) continue;
      d.life -= dt;
      if (d.life <= 0) { dmy.position.set(0, -999, 0); dmy.scale.setScalar(0); dmy.updateMatrix(); this.mesh.setMatrixAt(i, dmy.matrix); continue; }
      d.v.y -= d.gravity * dt;
      d.v.multiplyScalar(1 - dt * 1.6);
      d.p.addScaledVector(d.v, dt);
      if (d.p.y < 0.06) { d.p.y = 0.06; d.v.y *= -0.35; d.v.x *= 0.7; d.v.z *= 0.7; }
      const k = d.life / d.max;
      dmy.position.copy(d.p);
      dmy.rotation.set(d.spin * d.life, d.spin * d.life * 0.7, 0);
      dmy.scale.setScalar(Math.max(0.001, d.size * (0.35 + k * 0.9)));
      dmy.updateMatrix();
      this.mesh.setMatrixAt(i, dmy.matrix);
      this.mesh.setColorAt(i, d.color);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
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
  const light = new THREE.PointLight(color, 3, 5, 2); g.add(light);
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
    if (o.material && !o.material.userData?.shared) o.material.dispose?.();
  });
}
