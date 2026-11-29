// ARCANE TOWER 3D — single-run action RPG.
import * as THREE from '../vendor/three/three.module.js';
import {
  RARITY, SLOT_LABEL, THEMES, SKILLS, ENEMY_DEFS, BOSS_NAMES,
  JOB_SKILLS, JOB_INFO, JOB_LEVEL, POTIONS,
  xpToNext, makeItem, rollRarity, rollSlot, ICON_PATHS,
} from './data.js';
import { buildTown, animateTown, TOWN_R } from './town.js';
import { JOB_DEFS, HERO_PAL } from './pixels.js';
import { initAudio, sfx, toggleAudio, isAudioOn } from './audio.js';
import {
  IS_MOBILE, makeRenderer, createPlayer, createEnemyMesh, createBossMesh, buildRoom, getRoom,
  animateRoom, Particles, Telegraphs, createProjMesh, createPickupMesh, glowSprite, basic, mat,
  resizePixelCanvas, faceCamera, tintHero, ROOM_OBSTACLES,
} from './art.js';

const $ = id => document.getElementById(id);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const TAU = Math.PI * 2;
const SAVE_KEY = 'arcane3d.save.v1';
const ROOM_R = 24.2;
const TOWN_CAM_R = 17.6; // 마을 카메라가 외곽 기둥(반경 20)에 닿지 않는 한계

// 기둥(엄폐물)과의 충돌: 원형 밀어내기 + 아주 얇은 벽 통과 방지
function resolveObstacles(pos, radius = 0.6) {
  for (const o of ROOM_OBSTACLES) {
    const dx = pos.x - o.x, dz = pos.z - o.z;
    const d = Math.hypot(dx, dz);
    const min = o.r + radius;
    if (d < min && d > 0.0001) {
      pos.x = o.x + (dx / d) * min;
      pos.z = o.z + (dz / d) * min;
    }
  }
}

// 원점에서 방향(dirX,dirZ)으로 뻗는 선분이 원(cx,cz,r)과 만나는 거리. 없으면 -1
function camRayCircle(ox, oz, dirX, dirZ, cx, cz, r) {
  const mx = ox - cx, mz = oz - cz;
  const b = mx * dirX + mz * dirZ;
  const c = mx * mx + mz * mz - r * r;
  if (c <= 0) return 0;
  const disc = b * b - c;
  if (disc < 0) return -1;
  const t = -b - Math.sqrt(disc);
  return t >= 0 ? t : -1;
}

// ---------------------------------------------------------------- DOM setup
const canvas = $('cv');
const renderer = makeRenderer(canvas);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(55, 1, 0.1, 220);

const hemi = new THREE.HemisphereLight(0x9a8ad8, 0x2a2240, 2.7);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xd8ccff, 3.4);
sun.position.set(-9, 16, 7);
sun.castShadow = !IS_MOBILE;
sun.shadow.mapSize.set(1024, 1024);
sun.shadow.camera.left = -18; sun.shadow.camera.right = 18;
sun.shadow.camera.top = 18; sun.shadow.camera.bottom = -18;
sun.shadow.camera.far = 60;
sun.shadow.bias = -0.0025;
scene.add(sun);
const playerLight = new THREE.PointLight(0xa678ff, 12, 16, 2);
scene.add(playerLight);

const hero = createPlayer();
scene.add(hero);
// first-person staff hand, parented to the camera
const fpHand = new THREE.Group();
{
  // pivot near the bottom-right of the view; local +Y is "up the staff"
  const staff = new THREE.Group();
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.038, 1.15, 5), mat(0x6b4a2f));
  shaft.position.y = 0.28; staff.add(shaft);
  const claw = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.2, 5, 1, true), mat(0xa678ff, { emissive: 0x2a0d55, emissiveIntensity: 0.7 }));
  claw.position.y = 0.88; claw.rotation.x = Math.PI; staff.add(claw);
  const orb = new THREE.Mesh(new THREE.IcosahedronGeometry(0.075, 1), basic(0xb98cff));
  orb.position.y = 0.99; staff.add(orb);
  const orbGlow = glowSprite(0xa678ff, 0.62); orbGlow.position.y = 0.99; staff.add(orbGlow);
  const tip = new THREE.PointLight(0xa678ff, 5, 6, 2); tip.position.y = 0.99; staff.add(tip);

  const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.1, 0.44, 6), mat(0x3a2f78));
  sleeve.position.set(0.02, -0.18, 0.02); sleeve.rotation.z = 0.1; staff.add(sleeve);
  const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.082, 0.022, 5, 8), mat(0xa678ff, { emissive: 0x2a0d55, emissiveIntensity: 0.5 }));
  cuff.rotation.x = Math.PI / 2; cuff.position.y = 0.04; staff.add(cuff);

  staff.position.set(1.02, -0.96, -0.9);
  staff.rotation.set(-0.26, -0.42, 0.66);
  fpHand.add(staff);
  fpHand.userData = { orb, orbGlow, tip, staff };
  camera.add(fpHand);
  scene.add(camera);
}
const particles = new Particles(scene, 1600);
const tele = new Telegraphs(scene);

// ---------------------------------------------------------------- state
const S = {
  mode: 'title', // title | playing | paused | dead
  zone: 'town', // town | dungeon
  floor: 1, gold: 0, kills: 0, killGoal: 9, runTime: 0,
  level: 1, xp: 0, xpNext: xpToNext(1),
  hp: 100, maxHp: 100, mp: 60, maxMp: 60,
  atk: 10, crit: 5, statPoints: 0,
  job: null, enhance: { staff: 0, robe: 0, ring: 0 },
  potions: { hp: 0, mp: 0, full: 0 },
  deepest: 1, bounty: 0,
  spent: { atk: 0, hp: 0, crit: 0 },
  equip: { staff: null, robe: null, ring: null },
  inventory: [],
  pos: new THREE.Vector3(0, 0, 6),
  vel: new THREE.Vector3(),
  facing: 0, aim: 0,
  attackCd: 0, teleCd: 0, dashT: 0, invuln: 0, castT: 0,
  cooldowns: {}, autoAim: true, boss: null, wave: 0,
  transition: 0, transitionMsg: '', portal: false,
  shake: 0, hitstop: 0, slowmo: 0,
  regenT: 0, walkT: 0,
  moveInput: new THREE.Vector2(), aimInput: new THREE.Vector2(),
  touchAim: new THREE.Vector2(), hasTouchAim: false,
};

const eqBonus = () => {
  let atk = 0, hp = 0, mp = 0, crit = 0;
  for (const k of ['staff', 'robe', 'ring']) {
    const it = S.equip[k]; if (!it) continue;
    atk += it.atk || 0; hp += it.hp || 0; mp += it.mp || 0; crit += it.crit || 0;
  }
  return { atk, hp, mp, crit };
};
function recalcStats(keepRatio = false) {
  const b = eqBonus();
  const enh = 1 + (S.enhance.staff + S.enhance.robe + S.enhance.ring) * 0.06;
  const oldHp = S.maxHp, oldMp = S.maxMp;
  S.maxHp = Math.round((100 + S.spent.hp * 18 + S.level * 6 + b.hp) * enh);
  S.maxMp = Math.round((60 + S.spent.atk * 2 + S.level * 3 + b.mp) * enh);
  S.atk = (9 + S.level * 1.4 + S.spent.atk * 2.2 + b.atk) * enh;
  S.crit = 5 + S.spent.crit * 1.3 + b.crit;
  if (keepRatio) {
    S.hp = S.hp / oldHp * S.maxHp; S.mp = S.mp / oldMp * S.maxMp;
  }
  S.hp = Math.min(S.hp, S.maxHp); S.mp = Math.min(S.mp, S.maxMp);
}

// ---------------------------------------------------------------- input
const keys = new Set();
let mouseNDC = new THREE.Vector2(0, 0.2);
let pointerDown = false, rotating = false, lastPtr = { x: 0, y: 0 };
let camYaw = 0.6, camPitch = 0.72, camDist = 13.5, camTargetDist = 13.5;
let fireHeld = false;
let shiftHeld = false;

// ---------------------------------------------------------------- view mode
// 'first' = 마법사 눈으로 보는 1인칭, 'third' = 쿼터뷰
let view = 'first';
let fpPitch = -0.06;
let fpH = 0; // cast animation 0..1
try { if (localStorage.getItem('arcane3d.view') === 'third') view = 'third'; } catch {}
function setView(v, silent) {
  view = v;
  try { localStorage.setItem('arcane3d.view', v); } catch {}
  hero.visible = v === 'third';
  if (fpHand) fpHand.visible = v === 'first';
  document.body.classList.toggle('fpview', v === 'first');
  const b = $('bView');
  if (b) b.textContent = v === 'first' ? '1인칭' : '3인칭';
  if (!silent) toast(v === 'first' ? '1인칭 시점' : '쿼터뷰 시점', 1400);
}

addEventListener('keydown', e => {
  if (e.repeat) { if (e.code === 'Space') e.preventDefault(); return; }
  keys.add(e.code);
  if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') shiftHeld = true;
  if (S.mode === 'playing') {
    if (e.code === 'Space' && S.zone === 'dungeon') { e.preventDefault(); teleport(); }
    if (/^Digit[1-8]$/.test(e.code)) {
      const n = +e.code.slice(5) - 1;
      if (n < 5) castSkill(n); else castJobSkill(n - 5);
    }
    if (e.code === 'KeyF') townInteract();
    if (e.code === 'KeyZ') drinkPotion('hp');
    if (e.code === 'KeyX') drinkPotion('mp');
    if (e.code === 'Tab') { e.preventDefault(); openInventory(); }
    if (e.code === 'KeyC') openStats();
    if (e.code === 'KeyM') { const on = toggleAudio(); toast(on ? '소리 켜짐' : '소리 꺼짐'); }
    if (e.code === 'KeyT') toggleAutoAim();
    if (e.code === 'KeyI') openInventory();
    if (e.code === 'KeyV') setView(view === 'first' ? 'third' : 'first');
  } else if (S.mode === 'title' && (e.code === 'Enter' || e.code === 'Space')) {
    startRun();
  } else if (S.mode === 'paused' && e.code === 'Escape') {
    closeModal();
  } else if (S.mode === 'dead' && e.code === 'Enter') {
    restart();
  }
});
addEventListener('keyup', e => {
  keys.delete(e.code);
  if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') shiftHeld = false;
});
addEventListener('blur', () => { keys.clear(); fireHeld = false; shiftHeld = false; });

canvas.addEventListener('contextmenu', e => e.preventDefault());
canvas.addEventListener('pointerdown', e => {
  if (S.mode !== 'playing') return;
  if (e.button === 0) {
    if (e.pointerType === 'touch') return;
    fireHeld = true;
    // first person: grab the mouse so moving it turns the view (FPS style)
    if (view === 'first' && document.pointerLockElement !== canvas) {
      canvas.requestPointerLock?.();
    }
  }
  if (e.button === 2) { rotating = true; lastPtr = { x: e.clientX, y: e.clientY }; canvas.setPointerCapture(e.pointerId); }
});
addEventListener('pointerup', e => {
  if (e.button === 0) fireHeld = false;
  if (e.button === 2) rotating = false;
});
addEventListener('pointermove', e => {
  if (e.pointerType === 'touch') return;
  mouseNDC.x = (e.clientX / innerWidth) * 2 - 1;
  mouseNDC.y = -(e.clientY / innerHeight) * 2 + 1;
  if (document.pointerLockElement === canvas) {
    // pointer lock: relative mouse motion turns the body
    S.aim -= e.movementX * 0.0026;
    fpPitch = clamp(fpPitch - e.movementY * 0.0022, -0.75, 0.72);
    return;
  }
  if (rotating) {
    const dx = e.clientX - lastPtr.x, dy = e.clientY - lastPtr.y;
    lastPtr = { x: e.clientX, y: e.clientY };
    if (view === 'first') {
      S.aim -= dx * 0.006;
      fpPitch = clamp(fpPitch - dy * 0.004, -0.75, 0.72);
    } else {
      camYaw -= dx * 0.006;
      camPitch = clamp(camPitch + dy * 0.004, 0.16, 1.15);
    }
  }
});
canvas.addEventListener('wheel', e => {
  e.preventDefault();
  if (view === 'first') return;
  camTargetDist = clamp(camTargetDist + Math.sign(e.deltaY) * 1.4, 8, S.zone === 'town' ? 16 : 24);
}, { passive: false });

// ---- mobile sticks
function setupStick(el, vec, onEnd) {
  const knob = el.querySelector('i');
  const R = 46;
  let id = null, cx = 0, cy = 0;
  const reset = () => { vec.set(0, 0); knob.style.transform = 'translate(0,0)'; id = null; onEnd?.(); };
  el.addEventListener('pointerdown', e => {
    if (S.mode !== 'playing') return;
    id = e.pointerId; el.setPointerCapture(id);
    const r = el.getBoundingClientRect(); cx = r.left + r.width / 2; cy = r.top + r.height / 2;
    move(e);
    e.preventDefault();
  });
  el.addEventListener('pointermove', e => { if (e.pointerId === id) { move(e); e.preventDefault(); } });
  const end = e => { if (e.pointerId === id) reset(); };
  el.addEventListener('pointerup', end);
  el.addEventListener('pointercancel', end);
  function move(e) {
    let dx = e.clientX - cx, dy = e.clientY - cy;
    const d = Math.hypot(dx, dy);
    if (d > R) { dx = dx / d * R; dy = dy / d * R; }
    knob.style.transform = `translate(${dx}px,${dy}px)`;
    vec.set(dx / R, -dy / R);
  }
}
setupStick($('stickL'), S.moveInput);
setupStick($('stickR'), S.touchAim, () => { S.hasTouchAim = false; });
$('stickR').addEventListener('pointerdown', () => { S.hasTouchAim = true; });

// camera rotate by dragging the canvas on touch
let camTouch = null;
canvas.addEventListener('pointerdown', e => {
  if (e.pointerType === 'touch' && S.mode === 'playing') camTouch = { id: e.pointerId, x: e.clientX, y: e.clientY };
});
canvas.addEventListener('pointermove', e => {
  if (e.pointerType !== 'touch' || !camTouch || camTouch.id !== e.pointerId) return;
  const dx = e.clientX - camTouch.x, dy = e.clientY - camTouch.y;
  camTouch.x = e.clientX; camTouch.y = e.clientY;
  if (view === 'first') {
    S.aim -= dx * 0.007;
    fpPitch = clamp(fpPitch - dy * 0.005, -0.75, 0.72);
  } else {
    camYaw -= dx * 0.007;
    camPitch = clamp(camPitch + dy * 0.005, 0.16, 1.15);
  }
});
canvas.addEventListener('pointerup', e => { if (camTouch?.id === e.pointerId) camTouch = null; });

// skill bar buttons
function buildSkillBar() {
  const bar = $('skills');
  bar.innerHTML = '';
  SKILLS.forEach((sk, i) => {
    const b = document.createElement('button');
    b.className = 'skill'; b.dataset.skill = sk.id;
    b.innerHTML = `<span class="k">${sk.key}</span><span class="ic">${skillIcon(sk.icon)}</span>
      <span class="c">${sk.cost}</span><span class="cd"></span>`;
    b.style.color = sk.color;
    b.onclick = () => castSkill(i);
    bar.appendChild(b);
  });
  jobSkills().forEach((sk, i) => {
    const b = document.createElement('button');
    b.className = 'skill job'; b.dataset.skill = sk.id;
    b.innerHTML = `<span class="k">${sk.key}</span><span class="ic">${skillIcon(sk.icon)}</span>
      <span class="c">${sk.cost}</span><span class="cd"></span>`;
    b.style.color = sk.color;
    b.onclick = () => castJobSkill(i);
    bar.appendChild(b);
  });
  // basic attack button on touch
  const b = document.createElement('button');
  b.className = 'skill pass'; b.innerHTML = `<span class="ic">${skillIcon('bolt')}</span>`;
  b.title = '기본 공격';
  b.onclick = () => castSkill(-1);
  bar.appendChild(b);
  const ab = document.getElementById('bAuto'); if (ab) ab.classList.toggle('on', S.autoAim);
  syncSkillCds();
}

function skillIcon(kind) {
  const s = 24;
  const icons = {
    fire: `<svg viewBox="0 0 24 24" fill="none"><path d="M12 3c3 4 5 5.5 5 9a5 5 0 0 1-10 0c0-2 1-3.2 2.4-4.6C10.6 6 12 4.6 12 3Z" fill="currentColor" opacity=".9"/><path d="M12 10c1.3 1.7 2 2.6 2 4a2 2 0 0 1-4 0c0-1.2 1-2.2 2-4Z" fill="#fff" opacity=".8"/></svg>`,
    ice: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M12 2v20M4 6.5l16 11M20 6.5l-16 11"/><path d="M12 6 9.5 8.5M12 6l2.5 2.5M12 18l-2.5-2.5M12 18l2.5-2.5"/></svg>`,
    bolt: `<svg viewBox="0 0 24 24"><path d="M13 2 5 14h5l-1 8 8-12h-5l1-8Z" fill="currentColor"/></svg>`,
    earth: `<svg viewBox="0 0 24 24"><path d="M12 21 4 12l4-1 1-7 3 3 3-6 2 9 3-1-3 12H12Z" fill="currentColor" opacity=".9"/><path d="M12 21V10" stroke="#0b1a05" stroke-width="1.2"/></svg>`,
    heal: `<svg viewBox="0 0 24 24"><path d="M12 3v18M3 12h18" stroke="currentColor" stroke-width="3" stroke-linecap="round"/><circle cx="12" cy="12" r="9" stroke="currentColor" stroke-width="1.2" fill="none" opacity=".5"/></svg>`,
    staff: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6">${ICON_PATHS.staff}</svg>`,
    robe: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4">${ICON_PATHS.robe}</svg>`,
    ring: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5">${ICON_PATHS.ring}</svg>`,
  };
  return icons[kind] || icons.staff;
}

// mobile action buttons
const bind = (id, fn) => $(id)?.addEventListener('pointerdown', e => { e.preventDefault(); fn(); });
bind('mTeleport', teleport);
bind('mFire', () => castSkill(0));
bind('mIce', () => castSkill(1));
bind('mBolt', () => castSkill(2));
bind('mEarth', () => castSkill(3));
bind('mHeal', () => castSkill(4));
{
  const atk = $('mAtk');
  atk.addEventListener('pointerdown', e => { e.preventDefault(); fireHeld = true; });
  const stop = e => { if (e.pointerId === undefined || true) fireHeld = false; };
  atk.addEventListener('pointerup', stop);
  atk.addEventListener('pointercancel', stop);
  atk.addEventListener('pointerleave', stop);
}

if (IS_MOBILE || 'ontouchstart' in window) document.body.classList.add('touch');

// ---------------------------------------------------------------- helpers
function toast(msg, ms = 2200) {
  const d = document.createElement('div');
  d.className = 'toast'; d.textContent = msg;
  $('toasts').appendChild(d);
  setTimeout(() => d.remove(), ms);
}
const _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _q = new THREE.Quaternion();
function floorPos(x, z, y = 0) { return new THREE.Vector3(x, y, z); }

function addShake(n) { S.shake = Math.min(0.9, S.shake + n); }
function hitstop(n) { S.hitstop = Math.max(S.hitstop, n); }

function floatText(world, text, color = '#fff', size = 12) {
  _v.copy(world).project(camera);
  if (_v.z > 1) return;
  const el = document.createElement('div');
  el.className = 'ft'; el.textContent = text; el.style.color = color; el.style.fontSize = size + 'px';
  el.style.left = ((_v.x * 0.5 + 0.5) * innerWidth) + 'px';
  el.style.top = ((-_v.y * 0.5 + 0.5) * innerHeight) + 'px';
  $('ftexts').appendChild(el);
  setTimeout(() => el.remove(), 1000);
}

function flash(amount = 0.5, color = '#ffffff') {
  const el = $('flash');
  el.style.background = color;
  el.animate([{ opacity: amount }, { opacity: 0 }], { duration: 220, easing: 'ease-out' });
}

// ---------------------------------------------------------------- pools
const projPool = [];
for (let i = 0; i < 60; i++) {
  const g = createProjMesh(0xffffff);
  g.visible = false; g.scale.setScalar(0.9); scene.add(g);
  projPool.push({ g, live: false });
}
const enemyPool = [];
for (let i = 0; i < 9; i++) {
  const e = { g: null, type: null, live: false };
  enemyPool.push(e);
}
const pickups = [];
for (let i = 0; i < 28; i++) {
  const g = new THREE.Group(); g.visible = false; scene.add(g);
  pickups.push({ g, live: false, kind: '', t: 0, item: null, value: 0, vel: new THREE.Vector3(), color: 0xffffff });
}
const minis = []; // enemy projectiles
for (let i = 0; i < 20; i++) {
  const g = createProjMesh(0xff6a4a);
  g.visible = false; scene.add(g);
  minis.push({ g, live: false, v: new THREE.Vector3(), t: 0, dmg: 0 });
}

// ---------------------------------------------------------------- enemies
const enemies = [];

function enemyInPool(type) {
  let slot = enemyPool.find(e => !e.live);
  if (!slot) {
    const extra = { g: createEnemyMesh(type), type, live: false };
    scene.add(extra.g); enemyPool.push(extra); slot = extra;
  }
  if (slot.type !== type) {
    if (slot.g) scene.remove(slot.g);
    slot.g = createEnemyMesh(type); slot.type = type; scene.add(slot.g);
  }
  return slot;
}

function spawnEnemy(type, x, z, elite = false) {
  const def = ENEMY_DEFS[type];
  const slot = enemyInPool(type);
  slot.live = true; slot.g.visible = true;
  slot.g.position.set(x, 0, z);
  slot.g.rotation.set(0, Math.random() * TAU, 0);
  const g = slot.g;

  // per-round HP curve - keeps floors 1..N feeling like a climb
  const lvlScale = Math.pow(1.10, S.floor - 1);
  const cnt = 1 + Math.floor((S.floor - 1) / 4) * 0.55;
  let hp = def.hp * lvlScale * cnt * (elite ? 3.2 : 1);
  if (S.floor > 5) hp *= 1.05;
  const e = {
    slot, g, type, def, elite,
    hp, maxHp: hp,
    dmg: def.dmg * Math.pow(1.075, S.floor - 1) * (elite ? 1.5 : 1),
    speed: def.speed * (1 + Math.min(0.4, (S.floor - 1) * 0.022)),
    radius: def.radius * (elite ? 1.45 : 1),
    status: { burn: 0, slow: 0, stun: 0 },
    state: 'seek', atkCd: 0.8 + Math.random(), t: Math.random() * 4, walk: Math.random() * 6,
    flash: 0, dead: false, hitOnce: false,
  };
  if (elite) {
    g.scale.setScalar(1.45);
    const halo = glowSprite(0xff5577, 2.8); halo.position.y = 0.9; g.add(halo); g.userData.eliteGlow = halo;
  } else {
    g.scale.setScalar(1);
    if (g.userData.eliteGlow) { g.remove(g.userData.eliteGlow); g.userData.eliteGlow = null; }
  }
  if (!g.userData.hitGlow) {
    const hg = glowSprite(0xffffff, 1.9); hg.position.y = 0.8; hg.material.opacity = 0; g.add(hg);
    g.userData.hitGlow = hg;
  }
  g.visible = true;
  enemies.push(e);
  return e;
}

function damageEnemy(e, dmg, color = '#fff', crit = false, knock = 0, src = null) {
  if (e.dead) return;
  e.hp -= dmg;
  e.flash = 0.12;
  const isBoss = !!e.isBoss;
  const base = isBoss ? e.g.position.clone().setY(2.6) : e.g.position.clone().setY(e.def.radius * 1.8 + 0.6);
  floatText(base, crit ? dmg + '!' : dmg, crit ? '#ffd36e' : color, crit ? (isBoss ? 20 : 16) : (isBoss ? 14 : 12));
  particles.spawn(base, new THREE.Color(color), crit ? 12 : (isBoss ? 10 : 6), { speed: 5, up: 3, life: 0.42, size: 1.1 });
  if (knock && src && !isBoss) {
    _v2.copy(e.g.position).sub(src.position).setY(0).normalize().multiplyScalar(knock);
    e.g.position.addScaledVector(_v2, 0.3);
    e.g.position.x = clamp(e.g.position.x, -ROOM_R, ROOM_R);
    e.g.position.z = clamp(e.g.position.z, -ROOM_R, ROOM_R);
  }
  if (isBoss) {
    sfx.hit(); if (crit) sfx.crit();
    hitstop(0.02);
    $('bossHp').style.transform = `scaleX(${clamp(e.hp / e.maxHp, 0, 1)})`;
    $('bossHpTxt').textContent = `${Math.max(0, Math.ceil(e.hp))} / ${e.maxHp}`;
    if (e.hp > 0 && e.hp < e.maxHp * 0.5 && !e.enraged) bossEnrage(e);
    if (e.hp <= 0) killBoss(e);
    return;
  }
  if (e.hp <= 0) killEnemy(e);
  else {
    sfx.hit(); if (crit) sfx.crit();
    hitstop(0.03);
  }
}

function killEnemy(e) {
  if (e.dead) return;
  e.dead = true;
  S.kills++;
  const def = e.def;
  const baseColor = new THREE.Color(def.color);
  particles.spawn(e.g.position.clone().setY(0.85), baseColor, 18, { speed: 7, up: 4.2, life: 0.8, size: 1.6 });
  particles.spawn(e.g.position.clone().setY(0.85), new THREE.Color(0xffffff), 7, { speed: 5, up: 3, life: 0.4, size: 1 });
  sfx.kill();
  addShake(0.12);
  const xp = Math.round(def.xp * (e.elite ? 3 : 1) * (1 + (S.floor - 1) * 0.06));
  gainXp(xp);
  // treasure / gold
  dropPickup('gold', e.g.position, Math.round(def.gold * (e.elite ? 4 : 1) * (1 + S.floor * 0.08)));
  if (Math.random() < 0.26 || e.elite) dropPickup('hp', e.g.position, 14 + S.level * 2);
  if (Math.random() < (e.elite ? 0.55 : 0.075)) {
    dropGear(e.g.position);
  }
  e.slot.live = false; e.g.visible = false;
  const idx = enemies.indexOf(e); if (idx >= 0) enemies.splice(idx, 1);
  if (S.boss) S.boss.phase = S.boss.phase; // noop
}

function dropGear(pos) {
  const p = pickups.find(o => !o.live);
  if (!p) return null;
  const rarity = rollRarity(S.floor);
  const slot = rollSlot();
  const item = makeItem(S.floor, rarity, slot);
  p.live = true; p.kind = 'gear'; p.value = 0; p.item = item; p.t = 0;
  p.vel.set((Math.random() - 0.5) * 2.4, 4.5, (Math.random() - 0.5) * 2.4);
  scene.remove(p.g);
  p.g = createPickupMesh('gear', new THREE.Color(RARITY[rarity].c).getHex());
  scene.add(p.g);
  p.g.position.set(pos.x, 0.9, pos.z);
  p.g.visible = true;
  particles.spawn(pos.clone().setY(1), new THREE.Color(RARITY[rarity].c), 12, { speed: 3, up: 3, life: 0.7, size: 1.3 });
  return p;
}

function dropPickup(kind, pos, value) {
  const p = pickups.find(o => !o.live);
  if (!p) return null;
  p.live = true; p.kind = kind; p.value = value; p.item = null; p.t = 0;
  p.vel.set((Math.random() - 0.5) * 3, 4 + Math.random() * 2, (Math.random() - 0.5) * 3);
  if (kind === 'hp') {
    scene.remove(p.g); p.g = createPickupMesh('hp', 0xff6a84); scene.add(p.g);
  } else if (kind === 'gold') {
    scene.remove(p.g); p.g = createPickupMesh('gold', 0xffcf6e); scene.add(p.g);
  }
  p.g.position.set(pos.x + (Math.random() - 0.5), 0.7, pos.z + (Math.random() - 0.5));
  p.g.visible = true;
  return p;
}

function gainXp(v) {
  S.xp += v;
  let ups = 0;
  while (S.xp >= S.xpNext) {
    S.xp -= S.xpNext; S.level++;
    S.statPoints += 3;
    S.xpNext = xpToNext(S.level);
    ups++;
  }
  if (ups) {
    recalcStats();
    S.hp = Math.min(S.maxHp, S.hp + S.maxHp * 0.3);
    S.mp = Math.min(S.maxMp, S.mp + S.maxMp * 0.3);
    sfx.level();
    $('lvup').classList.remove('show'); void $('lvup').offsetWidth; $('lvup').classList.add('show');
    toast(`레벨 업! Lv.${S.level} · 능력치 +${ups * 3}`, 2600);
    addShake(0.2);
    particles.spawn(S.pos.clone().setY(1), new THREE.Color(0xffd36e), 28, { speed: 6, up: 6, life: 1.1, size: 1.8 });
    if (S.statPoints > 0) $('bStat').classList.add('ready');
  }
  syncHud();
}

// ---------------------------------------------------------------- player
function aimFromPointer() {
  // ray vs ground plane at player's y
  const ray = new THREE.Raycaster();
  ray.setFromCamera(mouseNDC, camera);
  const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const hit = new THREE.Vector3();
  if (ray.ray.intersectPlane(plane, hit)) {
    const dx = hit.x - S.pos.x, dz = hit.z - S.pos.z;
    if (Math.hypot(dx, dz) > 0.4) S.aim = Math.atan2(dx, dz);
    return true;
  }
  return false;
}

function nearestEnemy(maxDist = 26) {
  let best = null, bd = maxDist * maxDist;
  const list = S.boss ? [...enemies, S.boss] : enemies;
  for (const e of list) {
    if (!e || e.dead) continue;
    const dx = e.g.position.x - S.pos.x, dz = e.g.position.z - S.pos.z;
    const d = dx * dx + dz * dz;
    if (d < bd) { bd = d; best = e; }
  }
  return best;
}

function toggleAutoAim() {
  S.autoAim = !S.autoAim;
  $('bAuto').classList.toggle('on', S.autoAim);
  toast(S.autoAim ? '자동 조준 켜짐' : '자동 조준 꺼짐');
}

function teleport() {
  if (S.mode !== 'playing' || S.teleCd > 0) return;
  let dx = S.vel.x, dz = S.vel.z;
  if (Math.hypot(dx, dz) < 0.2) { dx = Math.sin(S.aim); dz = Math.cos(S.aim); }
  const d = Math.hypot(dx, dz) || 1;
  const nx = S.pos.x + dx / d * 5.4, nz = S.pos.z + dz / d * 5.4;
  // trail
  for (let i = 0; i < 3; i++) {
    particles.spawn(S.pos.clone().setY(0.6 + i * 0.3), new THREE.Color(0x9d7bff), 8, { speed: 2, up: 1.5, life: 0.5, size: 1.4 });
  }
  const dist = Math.hypot(nx - S.pos.x, nz - S.pos.z);
  const R = S.zone === 'town' ? TOWN_R : ROOM_R;
  S.pos.x = clamp(nx, -R, R); S.pos.z = clamp(nz, -R, R);
  S.invuln = 0.35; S.teleCd = 1.4; S.dashT = 0.12;
  particles.spawn(S.pos.clone().setY(1), new THREE.Color(0xd9c9ff), 16, { speed: 5, up: 3, life: 0.5, size: 1.3 });
  sfx.teleport();
  addShake(0.06);
  syncSkillCds();
}

const SKILL_UNLOCK = [1, 3, 6, 9, 12]; // 각 속성 마법 해금 레벨 (처음엔 1번만)
function skillUnlocked(i){ return S.level >= (SKILL_UNLOCK[i] || 1); }
function castSkill(i) {
  if (S.mode !== 'playing') return;
  if (S.zone === 'town') { toast('마을에서는 마법을 쓸 수 없습니다', 1200); return; }
  if (i === -1) { basicAttack(true); return; }
  if (i >= 0 && !skillUnlocked(i)) { toast(`아직 못 배운 마법입니다 · Lv.${SKILL_UNLOCK[i]}부터`, 1300); return; }
  const sk = SKILLS[i];
  if (sk.id === 'heal') {
    if (S.mp < sk.cost) { toast('마나가 부족합니다', 900); return; }
    if ((S.cooldowns.h || 0) > 0) return;
    S.mp -= sk.cost; S.cooldowns.h = sk.cd;
    S.hp = Math.min(S.maxHp, S.hp + S.maxHp * 0.34 + 18);
    particles.spawn(S.pos.clone().setY(1.1), new THREE.Color(0x8affc2), 22, { speed: 4, up: 5, life: 1.0, size: 1.5 });
    floatText(S.pos.clone().setY(2.4), '회복', '#8affc2', 14);
    sfx.heal(); flash(0.15, '#8affc2');
    syncSkillCds(); syncHud();
    return;
  }
  if (S.mp < sk.cost) { toast('마나가 부족합니다', 900); return; }
  if ((S.cooldowns[sk.id] || 0) > 0) return;
  if (!S.hasTouchAim) aimFromPointer();
  if (S.autoAim) {
    const t = nearestEnemy(24);
    if (t) S.aim = Math.atan2(t.g.position.x - S.pos.x, t.g.position.z - S.pos.z);
  }
  S.mp -= sk.cost; S.cooldowns[sk.id] = sk.cd;
  S.castT = 0.18;
  const origin = S.pos.clone().setY(1.25);
  const dir = new THREE.Vector3(Math.sin(S.aim), 0, Math.cos(S.aim));
  if (sk.id === 'fire') {
    for (let n = 0; n < 3; n++) {
      const a = S.aim + (n - 1) * 0.16;
      const d = new THREE.Vector3(Math.sin(a), 0, Math.cos(a));
      fireProjectile(origin, d, { speed: 20, dmg: S.atk * 1.35, color: 0xff8a3d, pierce: 0, aoe: 2.2, kind: 'fire' });
    }    sfx.fire();
    particles.spawn(origin, new THREE.Color(0xff8a3d), 10, { speed: 4, up: 2, life: 0.4 });
  } else if (sk.id === 'ice') {
    fireProjectile(origin, dir, { speed: 18, dmg: S.atk * 1.0, color: 0x74d7ff, aoe: 3.4, slow: 2.6, kind: 'ice', big: true });
    sfx.ice();
  } else if (sk.id === 'bolt') {
    const target = nearestEnemy(22) || null;
    const aim = target ? Math.atan2(target.g.position.x - S.pos.x, target.g.position.z - S.pos.z) : S.aim;
    fireProjectile(origin, new THREE.Vector3(Math.sin(aim), 0, Math.cos(aim)), {
      speed: 30, dmg: S.atk * 1.15, color: 0xffe36e, pierce: 2, chain: true, kind: 'bolt',
    });
    sfx.bolt();
    flash(0.12, '#fff2a0');
  } else if (sk.id === 'earth') {
    const tx = S.pos.x + dir.x * 4.4, tz = S.pos.z + dir.z * 4.4;
    for (let n = 0; n < 3; n++) {
      const a = S.aim + (n - 1) * 0.55;
      const x = clamp(S.pos.x + Math.sin(a) * (3.4 + n * 1.3), -ROOM_R, ROOM_R);
      const z = clamp(S.pos.z + Math.cos(a) * (3.4 + n * 1.3), -ROOM_R, ROOM_R);
      spawnSpike(x, z);
    }
    sfx.earth(); addShake(0.2);
  }
  syncSkillCds(); syncHud();
}

function castJobSkill(i) {
  if (S.mode !== 'playing') return;
  if (S.zone === 'town') { toast('마을에서는 마법을 쓸 수 없습니다', 1200); return; }
  const sk = jobSkills()[i];
  if (!sk) return;
  if (S.mp < sk.cost) { toast('마나가 부족합니다', 900); return; }
  if ((S.cooldowns[sk.id] || 0) > 0) return;
  if (!S.hasTouchAim) aimFromPointer();
  if (S.autoAim) {
    const t = nearestEnemy(26);
    if (t) S.aim = Math.atan2(t.g.position.x - S.pos.x, t.g.position.z - S.pos.z);
  }
  S.mp -= sk.cost; S.cooldowns[sk.id] = sk.cd;
  S.castT = 0.22;
  const origin = S.pos.clone().setY(1.3);
  const dir = new THREE.Vector3(Math.sin(S.aim), 0, Math.cos(S.aim));
  const c = new THREE.Color(sk.color).getHex();
  const dmg = S.atk * sk.dmg;

  const applyStatus = e => {
    if (!e) return;
    if (sk.freeze) { e.status.stun = Math.max(e.status.stun, sk.freeze); }
    if (sk.stun) e.status.stun = Math.max(e.status.stun, sk.stun);
  };

  if (sk.kind === 'nova' || sk.kind === 'strike') {
    const pulses = sk.kind === 'strike' ? 1 : (sk.pulses || 1);
    const at = sk.kind === 'strike' ? origin.clone().addScaledVector(dir, 4.5) : S.pos.clone();
    for (let p = 0; p < pulses; p++) {
      setTimeout(() => {
        if (S.mode !== 'playing') return;
        particles.spawn(at.clone().setY(0.6), new THREE.Color(sk.color), 12, { speed: 5, up: 3, life: 0.6, size: 1.8 });
        for (const e of [...enemies, S.boss].filter(Boolean)) {
          if (e.dead) continue;
          if (Math.hypot(e.g.position.x - at.x, e.g.position.z - at.z) < sk.radius + (e.radius || 0)) {
            damageEnemy(e, Math.round(dmg), sk.color, false, 2.2, null);
            applyStatus(e);
          }
        }
      }, p * 320);
    }
    addShake(0.3); flash(0.18, sk.color); sfx.fire();
  } else if (sk.kind === 'rain') {
    const count = sk.count || 8;
    for (let n = 0; n < count; n++) {
      setTimeout(() => {
        if (S.mode !== 'playing') return;
        const a = Math.random() * TAU, r = Math.random() * sk.radius;
        const at = new THREE.Vector3(S.pos.x + dir.x * 4 + Math.cos(a) * r, 0.2, S.pos.z + dir.z * 4 + Math.sin(a) * r);
        particles.spawn(at.clone().setY(3.5), new THREE.Color(sk.color), 10, { speed: 2, up: -12, life: 0.4, size: 1.6 });
        areaHit(at, 1.8, dmg * 0.5, c, null, 0);
        for (const e of [...enemies, S.boss].filter(Boolean)) {
          if (!e.dead && Math.hypot(e.g.position.x - at.x, e.g.position.z - at.z) < 2.2) applyStatus(e);
        }
        if (sk.heal) S.hp = Math.min(S.maxHp, S.hp + S.maxHp * sk.heal * 0.3);
      }, n * 110);
    }
    addShake(0.22); sfx.ice();
  } else if (sk.kind === 'beam') {
    fireProjectile(origin, dir, { speed: 32, dmg, color: c, pierce: 99, aoe: 1.6, kind: 'beam', slow: sk.freeze ? 2 : 0 });
    for (const e of [...enemies, S.boss].filter(Boolean)) {
      if (!e.dead && Math.hypot(e.g.position.x - S.pos.x, e.g.position.z - S.pos.z) < 14) {
        const d2 = Math.atan2(e.g.position.x - S.pos.x, e.g.position.z - S.pos.z);
        if (Math.abs(lerpAngle(S.aim, d2, 1) - S.aim) < 0.001) applyStatus(e);
      }
    }
    addShake(0.18); flash(0.14, sk.color); sfx.bolt();
  } else if (sk.kind === 'zone') {
    const at = origin.clone().addScaledVector(dir, 3.2);
    const dur = sk.dur || 3;
    const z = { t: 0, at: at.clone(), sk, dmg, c };
    zones.push(z);
    particles.spawn(at.clone().setY(0.6), new THREE.Color(sk.color), 24, { speed: 7, up: 5, life: 0.8, size: 2 });
    sfx.earth(); addShake(0.15);
  } else if (sk.kind === 'fan') {
    const n = sk.count || 3;
    for (let k = 0; k < n; k++) {
      const a = S.aim + (k - (n - 1) / 2) * 0.14;
      const d = new THREE.Vector3(Math.sin(a), 0, Math.cos(a));
      fireProjectile(origin, d, { speed: 30, dmg, color: c, pierce: sk.pierce ? 99 : 1, aoe: 1.2, kind: 'fan' });
    }
    sfx.ice(); flash(0.1, sk.color);
  } else if (sk.kind === 'wave') {
    const at = S.pos.clone();
    for (let k = -2; k <= 2; k++) {
      setTimeout(() => {
        if (S.mode !== 'playing') return;
        const a = S.aim + k * 0.22;
        const p = at.clone().addScaledVector(new THREE.Vector3(Math.sin(a), 0, Math.cos(a)), 1.5).setY(0.5);
        areaHit(p, 4.2, dmg * 0.45, c, null, 0);
        particles.spawn(p, new THREE.Color(sk.color), 14, { speed: 8, up: 3, life: 0.6, size: 2 });
      }, (k + 2) * 90);
    }
    addShake(0.35); flash(0.22, sk.color); sfx.earth();
  } else if (sk.kind === 'chain') {
    const target = nearestEnemy(25);
    if (target) {
      let cur = target; const seen = new Set([cur]);
      for (let j = 0; j < (sk.jumps || 5); j++) {
        damageEnemy(cur, Math.round(dmg * Math.pow(0.78, j)), sk.color, false, 0.4, null);
        const next = [...enemies, S.boss].filter(e => e && !e.dead && !seen.has(e))
          .sort((a, b) => a.g.position.distanceToSquared(cur.g.position) - b.g.position.distanceToSquared(cur.g.position))[0];
        if (!next || next.g.position.distanceTo(cur.g.position) > 9) break;
        particles.spawn(next.g.position.clone().setY(1), new THREE.Color(sk.color), 8, { speed: 6, up: 2, life: 0.3 });
        seen.add(next); cur = next;
      }
    }
    flash(0.18, sk.color); sfx.bolt();
  }
  syncSkillCds(); syncHud();
}

// 전직 장판 마법 (지속 피해)
const zones = [];function updateZones(dt) {
  for (let i = zones.length - 1; i >= 0; i--) {
    const z = zones[i];
    z.t += dt;
    if (Math.random() < 0.7) {
      const a = Math.random() * TAU, r = Math.random() * z.sk.radius;
      particles.spawn(new THREE.Vector3(z.at.x + Math.cos(a) * r, 0.3, z.at.z + Math.sin(a) * r),
        new THREE.Color(z.sk.color), 1, { speed: 1.2, up: 2.4, life: 0.5, size: 1.3 });
    }
    if (z.t >= (z.sk.dur || 3)) { zones.splice(i, 1); continue; }
    if (Math.floor(z.t * 4) !== Math.floor((z.t - dt) * 4)) {
      for (const e of [...enemies, S.boss].filter(Boolean)) {
        if (e.dead) continue;
        const d = Math.hypot(e.g.position.x - z.at.x, e.g.position.z - z.at.z);
        if (d < z.sk.radius + (e.radius || 0)) {
          damageEnemy(e, Math.round(z.dmg * 0.22), z.sk.color, false, 0.1, null);
          if (z.sk.pull) {
            e.g.position.x = lerp(e.g.position.x, z.at.x, 0.12);
            e.g.position.z = lerp(e.g.position.z, z.at.z, 0.12);
          }
          if (z.sk.freeze) e.status.stun = Math.max(e.status.stun, 0.6);
        }
      }
    }
  }
}

const spikes = [];
function spawnSpike(x, z) {
  const spike = new THREE.Group();
  for (let i = 0; i < 4; i++) {
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.32, 1.5, 5), mat(0x8fbc5a, { emissive: 0x243a10, emissiveIntensity: 0.6 }));
    cone.position.set((Math.random() - 0.5) * 0.7, 0.4, (Math.random() - 0.5) * 0.7);
    cone.rotation.set((Math.random() - 0.5) * 0.35, Math.random() * 3, (Math.random() - 0.5) * 0.35);
    spike.add(cone);
  }
  spike.position.set(x, -1.2, z);
  scene.add(spike);
  const s = { g: spike, t: 0, x, z, hit: false, dmg: S.atk * 1.7 };
  spikes.push(s);
}

function basicAttack(manual = false) {
  if (S.mode !== 'playing' || S.attackCd > 0) return;
  if (!S.hasTouchAim) aimFromPointer();
  if (S.autoAim) {
    const t = nearestEnemy(22);
    if (t) S.aim = Math.atan2(t.g.position.x - S.pos.x, t.g.position.z - S.pos.z);
  }
  S.attackCd = 0.34;
  S.castT = 0.12;
  const origin = S.pos.clone().setY(1.3).add(new THREE.Vector3(Math.sin(S.aim), 0, Math.cos(S.aim)).multiplyScalar(0.5));
  const d = new THREE.Vector3(Math.sin(S.aim), 0, Math.cos(S.aim));
  const crit = Math.random() * 100 < S.crit;
  fireProjectile(origin, d, { speed: 34, dmg: S.atk * (crit ? 2 : 1), color: crit ? 0xffd36e : 0xc9a6ff, kind: 'arrow', crit });
  sfx.arrow();
  particles.spawn(origin, new THREE.Color(0xb98cff), 4, { speed: 2, up: 1, life: 0.25, size: 0.8 });
}

const liveProj = [];
function fireProjectile(origin, dir, opt) {
  const p = projPool.find(o => !o.live) || projPool[0];
  if (!p) return;
  p.live = true; p.t = 0;
  p.g.visible = true;
  p.g.position.copy(origin);
  p.g.rotation.y = Math.atan2(dir.x, dir.z);
  p.g.userData.core.material.color.setHex(opt.color);
  p.g.userData.glow.material.color.setHex(opt.color);
  p.g.userData.trail.material.color.setHex(opt.color);
  p.g.userData.light.color.setHex(opt.color);
  p.g.scale.setScalar(opt.big ? 1.6 : 1);
  p.dmg = opt.dmg; p.dir = dir.clone().normalize(); p.speed = opt.speed;
  p.color = opt.color; p.pierce = opt.pierce || 0; p.hitSet = new Set();
  p.aoe = opt.aoe || 0; p.slow = opt.slow || 0; p.kind = opt.kind; p.chain = !!opt.chain; p.crit = !!opt.crit;
  p.origin = origin.clone();
  liveProj.push(p);
}

function updateProjectiles(dt) {
  for (let i = liveProj.length - 1; i >= 0; i--) {
    const p = liveProj[i];
    p.t += dt;
    p.g.position.addScaledVector(p.dir, p.speed * dt);
    p.g.rotation.x += dt * 9;
    if (Math.random() < 0.5) {
      particles.spawn(p.g.position, new THREE.Color(p.color), 1, { speed: 0.6, up: 0.4, life: 0.24, size: 0.7, gravity: 0 });
    }
    let hitAny = false;
    const targets = S.boss ? [...enemies, S.boss] : enemies;
    for (const e of targets) {
      if (!e || e.dead || p.hitSet.has(e)) continue;
      const dx = e.g.position.x - p.g.position.x, dz = e.g.position.z - p.g.position.z;
      if (dx * dx + dz * dz < (0.75 + e.radius) ** 2) {
        p.hitSet.add(e);
        damageEnemy(e, Math.round(p.dmg), '#' + new THREE.Color(p.color).getHexString(), p.crit, 0.6, p.g);
        if (p.slow) e.status.slow = Math.max(e.status.slow, p.slow);
        if (p.kind === 'fire') {
          e.status.burn = Math.max(e.status.burn, 2.4);
          particles.spawn(p.g.position, new THREE.Color(0xff6a2a), 10, { speed: 5, up: 3, life: 0.5 });
        }
        if (p.kind === 'ice') {
          particles.spawn(p.g.position, new THREE.Color(0xa8eaff), 12, { speed: 6, up: 3, life: 0.5 });
          if (p.aoe) areaHit(p.g.position, p.aoe, p.dmg * 0.5, 0xa8eaff, e, p.slow);
        }
        if (p.chain) {
          const next = targets.filter(t => t && !t.dead && t !== e && !p.hitSet.has(t))
            .sort((a, b) => a.g.position.distanceToSquared(e.g.position) - b.g.position.distanceToSquared(e.g.position))[0];
          if (next) {
            const dd = next.g.position.clone().sub(e.g.position).setY(0).normalize();
            p.dir.copy(dd); p.hitSet.add(e);
            // lightning arc visual
            particles.spawn(e.g.position.clone().setY(1), new THREE.Color(0xffe36e), 8, { speed: 8, up: 2, life: 0.3 });
          }
        }
        if (p.pierce > 0) { p.pierce--; } else { hitAny = true; break; }
      }
    }
    if (hitAny || p.t > 1.8 || Math.hypot(p.g.position.x, p.g.position.z) > 24) {
      p.live = false; p.g.visible = false;
      liveProj.splice(i, 1);
    }
  }
}

function areaHit(pos, r, dmg, color, skip = null, slow = 0) {
  for (const e of [...enemies, S.boss].filter(Boolean)) {
    if (e.dead || e === skip) continue;
    if (Math.hypot(e.g.position.x - pos.x, e.g.position.z - pos.z) < r) {
      damageEnemy(e, Math.round(dmg), '#' + new THREE.Color(color).getHexString(), false, 0.4, null);
      if (slow) e.status.slow = Math.max(e.status.slow, slow);
    }
  }
}

// ---------------------------------------------------------------- boss
const BOSS_TIER_COLOR = [0x8f7bff, 0xff7a3d, 0x5fc8ff, 0xffe36e, 0x9bd45e];

function spawnBoss() {
  const tier = Math.floor((S.floor - 1) / 5) % 5;
  const cycle = Math.floor((S.floor - 1) / 25);
  const g = createBossMesh(tier);
  scene.add(g);
  const scale = 1 + Math.min(0.35, (S.floor - 1) * 0.006);
  g.scale.setScalar(scale);
  g.position.set(0, 0, -9);
  const maxHp = Math.round(320 * Math.pow(1.16, S.floor - 1) * (1 + cycle * 0.6));
  const boss = {
    g, name: BOSS_NAMES[tier] + (cycle ? ` +${cycle}` : ''), tier,
    hp: maxHp, maxHp, dmg: 16 * Math.pow(1.13, S.floor - 1),
    radius: 1.6, def: { radius: 1.6 }, isBoss: true,
    dead: false, t: 0, atkCd: 3.0, busy: 0, phase: 0, state: 'idle',
    castMax: 0, cast: 0, enraged: false, flash: 0, floor: S.floor,
  };
  S.boss = boss;
  $('boss').classList.add('show');
  $('bossName').textContent = boss.name;
  sfx.boss();
  flash(0.3, '#ff5a4a');
  addShake(0.35);
  toast(`${boss.name} 등장! 장판을 피하세요`, 3000);
  particles.spawn(new THREE.Vector3(0, 1, -9), new THREE.Color(BOSS_TIER_COLOR[tier]), 30, { speed: 8, up: 5, life: 1.2, size: 2 });
}

function bossAttack() {
  const b = S.boss; if (!b || b.dead) return;
  const p = S.pos;
  const dx = p.x - b.g.position.x, dz = p.z - b.g.position.z;
  const dist = Math.hypot(dx, dz) || 1;
  b.g.rotation.y = Math.atan2(dx, dz);
  // 한 번에 한 패턴만. 끝날 때까지 다음 패턴은 시작하지 않는다 (겹침 방지)
  if (b.busy > 0) return;
  const roll = Math.random();
  if (roll < 0.38) {
    // 발밑 강타 — 텔레그래프가 길고 범위가 작아 걸어서 피할 수 있다
    b.cast = b.castMax = 1.55;
    const tx = clamp(p.x, -16, 16), tz = clamp(p.z, -16, 16);
    b.busy = 1.55 + 0.9;
    tele.show(tx, tz, 3.0, 1.5, 0xff3322, () => {
      addShake(0.4);
      flash(0.2, '#ff5a3a');
      sfx.bossCast();
      particles.spawn(new THREE.Vector3(tx, 0.5, tz), new THREE.Color(0xff5a2a), 20, { speed: 7, up: 4, life: 0.7, size: 1.6 });
      particles.spawn(new THREE.Vector3(tx, 0.5, tz), new THREE.Color(0xffd36e), 10, { speed: 5, up: 3, life: 0.5 });
      if (Math.hypot(S.pos.x - tx, S.pos.z - tz) < 3.0) hurtPlayer(b.dmg * 0.9, 0.6);
    });
    particles.spawn(b.g.position.clone().setY(2), new THREE.Color(0xff7a4a), 10, { speed: 3.5, up: 3, life: 0.6 });
  } else if (roll < 0.68) {
    // 부채꼴 탄막 — 발사 전 예고가 있고 탄 수가 적다
    b.cast = b.castMax = 1.0;
    b.pendingFan = { t: 0.95, baseA: Math.atan2(dx, dz) };
    b.busy = 1.0 + 1.0;
    sfx.bossCast();
  } else if (roll < 0.9) {
    // 투기장을 도는 화염 고리 — 사이 간격이 넓어 지나갈 곳이 있다
    b.cast = b.castMax = 1.25;
    const count = b.enraged ? 7 : 5;
    b.busy = 1.25 + 1.5;
    const start = Math.random() * TAU;
    const gapIndex = (Math.random() * count) | 0; // 한 칸은 비워 둔다
    for (let i = 0; i < count; i++) {
      if (i === gapIndex) continue;
      const a = start + (i / count) * TAU;
      const r = 7.2;
      const tx = Math.sin(a) * r, tz = Math.cos(a) * r;
      tele.show(tx, tz, 1.55, 1.35 + i * 0.04, 0xff3a2a, () => {
        particles.spawn(new THREE.Vector3(tx, 0.4, tz), new THREE.Color(0xff6a3a), 7, { speed: 3.5, up: 3.5, life: 0.45, size: 1.1 });
        if (Math.hypot(S.pos.x - tx, S.pos.z - tz) < 1.55) hurtPlayer(b.dmg * 0.6, 0.5);
      });
    }
    particles.spawn(b.g.position.clone().setY(1), new THREE.Color(0xffb35a), 12, { speed: 3, up: 2, life: 0.8 });
  } else {
    // 돌진 — 예고 후 짧게 달린다
    b.cast = b.castMax = 1.0;
    b.busy = 1.0 + 1.1;
    tele.show(p.x, p.z, 1.8, 0.9, 0xff8a3a);
    b.state = 'charge';
    b.chargeDir = new THREE.Vector3(dx / dist, 0, dz / dist);
    b.chargeT = 0.45;
    sfx.bossCast();
  }
}

function bossEnrage(b) {
  b.enraged = true;
  b.g.userData.glow.scale.setScalar(7);
  toast(`${b.name} 격노! 공격이 빨라집니다`, 2400);
  flash(0.25, '#ff2a3a');
  addShake(0.3);
}

function killBoss(b) {
  b.dead = true;
  particles.spawn(b.g.position.clone().setY(2), new THREE.Color(BOSS_TIER_COLOR[b.tier]), 48, { speed: 12, up: 7, life: 1.5, size: 2.4 });
  particles.spawn(b.g.position.clone().setY(2), new THREE.Color(0xffffff), 24, { speed: 9, up: 6, life: 1, size: 1.6 });
  addShake(0.9); flash(0.6, '#fff2c0');
  sfx.boss();
  gainXp(Math.round(70 * Math.pow(1.14, S.floor - 1)));
  S.gold += 25 + S.floor * 6;
  const bx = b.g.position.x, bz = b.g.position.z, bd = b.floor;
  // boss loot: always a strong drop, handed out immediately
  for (let i = 0; i < 3; i++) {
    setTimeout(() => {
      if (S.floor !== bd) return;
      const p = pickups.find(o => !o.live);
      if (!p) return;
      const rarity = rollRarity(S.floor, 14 + i * 4);
      const it = makeItem(S.floor, rarity, rollSlot());
      p.live = true; p.kind = 'gear'; p.item = it; p.t = 0; p.value = 0;
      p.vel.set((Math.random() - 0.5) * 3, 5, (Math.random() - 0.5) * 3);
      scene.remove(p.g);
      p.g = createPickupMesh('gear', new THREE.Color(RARITY[rarity].c).getHex());
      scene.add(p.g);
      p.g.position.set(bx + (i - 1) * 1.4, 1, bz);
      p.g.visible = true;
    }, 300 + i * 180);
  }
  $('boss').classList.remove('show');
  scene.remove(b.g);
  S.boss = null;
  S.killGoal = 1; S.kills = 1;
  roomPortal.visible = true;
  roomPortal.position.set(bx, 0.3, bz);
  toast('보스를 쓰러뜨렸습니다! 포탈로 올라가세요', 3200);
  saveRun();
}

function spawnMini(pos, dir, speed, dmg, color) {
  const m = minis.find(o => !o.live);
  if (!m) return;
  m.live = true; m.t = 0; m.dmg = dmg;
  m.g.visible = true; m.g.position.copy(pos);
  m.g.rotation.y = Math.atan2(dir.x, dir.z);
  m.g.userData.core.material.color.setHex(color);
  m.g.userData.glow.material.color.setHex(color);
  m.g.userData.trail.material.color.setHex(color);
  m.g.userData.light.color.setHex(color);
  m.dir = dir.clone().normalize();
  m.speed = speed;
}

function updateBoss(dt) {
  const b = S.boss; if (!b) return;
  b.t += dt;
  if (b.dead) return;
  if (b.busy > 0) b.busy -= dt;
  if (b.pendingFan) {
    b.pendingFan.t -= dt;
    if (b.pendingFan.t <= 0) {
      const baseA = b.pendingFan.baseA;
      b.pendingFan = null;
      const n = b.enraged ? 7 : 5;
      for (let i = 0; i < n; i++) {
        const a = baseA + (i - (n - 1) / 2) * 0.24;
        spawnMini(b.g.position.clone().setY(1.9), new THREE.Vector3(Math.sin(a), 0, Math.cos(a)), 8.5, b.dmg * 0.5, 0xff6a3a);
      }
      sfx.bossCast();
    }
  }
  if (b.flash > 0) {
    b.flash -= dt;
  }
  const dx = S.pos.x - b.g.position.x, dz = S.pos.z - b.g.position.z;
  const dist = Math.hypot(dx, dz);
  b.g.rotation.y = lerpAngle(b.g.rotation.y, Math.atan2(dx, dz), 1 - Math.pow(0.001, dt));

  if (b.chargeT > 0) {
    b.chargeT -= dt;
    b.g.position.addScaledVector(b.chargeDir, 22 * dt);
    b.g.position.x = clamp(b.g.position.x, -20.5, 20.5);
    b.g.position.z = clamp(b.g.position.z, -20.5, 20.5);
    if (Math.random() < 0.6) particles.spawn(b.g.position.clone().setY(0.5), new THREE.Color(0xff7a3a), 2, { speed: 2, up: 1, life: 0.4 });
    if (dist < 2.8) hurtPlayer(b.dmg, 0.8);
    b.state = 'idle';
  } else if (dist > 6) {
    b.g.position.x += (dx / dist) * dt * 2.3;
    b.g.position.z += (dz / dist) * dt * 2.3;
  } else if (dist < 3.4) {
    b.g.position.x -= (dx / dist) * dt * 1.6;
    b.g.position.z -= (dz / dist) * dt * 1.6;
  }
  b.atkCd -= dt;
  if (b.cast > 0) { b.cast -= dt; $('bossCast').style.width = (clamp(1 - b.cast / b.castMax, 0, 1) * 100) + '%'; }
  if (b.atkCd <= 0 && b.busy <= 0) {
    bossAttack();
    b.atkCd = b.enraged ? 3.1 + Math.random() * 1.0 : 4.0 + Math.random() * 1.4;
  }
  // bobbing + halo
  b.g.userData.halo.rotation.z += dt * 0.6;
  b.g.userData.glow.material.opacity = 0.55 + Math.sin(b.t * 3) * 0.12;
  if (b.enraged) b.g.userData.light.intensity = 14 + Math.sin(b.t * 9) * 5;
}

function lerpAngle(a, b, t) {
  let d = ((b - a + Math.PI) % TAU) - Math.PI;
  if (d < -Math.PI) d += TAU;
  return a + d * t;
}

// ---------------------------------------------------------------- damage to player
function hurtPlayer(dmg, knock = 0.4) {
  if (S.mode !== 'playing' || S.invuln > 0 || S.dashT > 0 || S.debugGod) return;
  S.invuln = 0.55;
  const amount = Math.max(1, Math.round(dmg * (1 - Math.min(0.35, S.spent.hp * 0.008))));
  S.hp -= amount;
  if (S.hp < 0) S.hp = 0;
  floatText(S.pos.clone().setY(2.2), '-' + amount, '#ff6a7a', 14);
  particles.spawn(S.pos.clone().setY(1), new THREE.Color(0xff5a6a), 10, { speed: 4, up: 3, life: 0.5 });
  addShake(0.25);
  flash(0.14, '#ff2a3a');
  sfx.hurt();
  syncHud();
  if (S.hp <= 0) {
    S.hp = 0; die();
  }
}

function die() {
  S.mode = 'dead';
  sfx.death();
  hero.rotation.x = -1.2;
  hero.position.y = -0.2;
  $('deadFloor').textContent = `도달한 층: ${S.floor}F · Lv.${S.level}`;
  $('dead').classList.add('show');
  localStorage.removeItem(SAVE_KEY);
}

// ---------------------------------------------------------------- floors
function clearFloorEntities() {
  for (const e of enemies) { e.slot.live = false; e.g.visible = false; }
  enemies.length = 0;
  for (const p of pickups) { p.live = false; p.g.visible = false; }
  for (const p of liveProj.splice(0)) { p.live = false; p.g.visible = false; }
  for (const m of minis) { m.live = false; m.g.visible = false; }
  for (const s of spikes) { scene.remove(s.g); }
  spikes.length = 0;
  if (S.boss) { scene.remove(S.boss.g); S.boss = null; }
  $('boss').classList.remove('show');
  $('bossCast').style.width = '0%';
  tele.pool.forEach(t => { t.active = false; t.g.visible = false; });
  roomPortal.visible = false;
}

let roomPortal = new THREE.Group();
{
  const ring = new THREE.Mesh(new THREE.TorusGeometry(1.5, 0.12, 8, 28), basic(0xffcf6e, { transparent: true, opacity: 0.9 }));
  ring.rotation.x = Math.PI / 2; roomPortal.add(ring);
  const disc = new THREE.Mesh(new THREE.CircleGeometry(1.4, 28), basic(0xffcf6e, { transparent: true, opacity: 0.28, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false }));
  disc.rotation.x = -Math.PI / 2; disc.position.y = 0.02; roomPortal.add(disc);
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(1.35, 1.1, 8, 20, 1, true), basic(0xffd36e, { transparent: true, opacity: 0.14, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false }));
  beam.position.y = 4; roomPortal.add(beam);
  const gl = glowSprite(0xffd36e, 6); gl.position.y = 1.2; roomPortal.add(gl);
  roomPortal.position.set(0, 0.3, 0);
  roomPortal.visible = false;
  scene.add(roomPortal);
}

function buildFloor(n) {
  clearFloorEntities();
  S.zone = 'dungeon';
  if (townGroup) townGroup.visible = false;
  const room = getRoom();
  if (room) room.visible = true;
  scene.background = null;
  S.floor = n;
  const theme = THEMES[(n - 1) % 5];
  buildRoom(scene, theme, n);
  hemi.color.setHex(theme.hemi); hemi.groundColor.setHex(0x241d33);
  sun.color.setHex(theme.dir); sun.intensity = 3.4;
  $('hTheme').textContent = theme.name;

  if (S.boss) {
    S.killGoal = S.kills = 1;
  } else {
    S.killGoal = Math.max(1, 8 + Math.min(10, Math.floor(n * 0.8)));
  }
  S.kills = 0;
  S.spawned = 0;
  S.spawnTimer = 0.6;
  S.portalT = 0;
  S.transition = 0;
  S.pos.set(0, 0, 6);
  S.vel.set(0, 0, 0);
  S.hp = Math.min(S.maxHp, S.hp + S.maxHp * 0.28);
  S.mp = Math.min(S.maxMp, S.mp + S.maxMp * 0.4);
  S.boss = null;
  $('boss').classList.remove('show');
  recalcStats();
  hero.visible = view === 'third'; hero.position.set(0, 0, 6); hero.rotation.set(0, Math.PI, 0);
  hero.userData.skirt.rotation.set(0, 0, 0);
  roomPortal.visible = false;

  if (n % 5 === 0) {
    spawnBoss();
  } else {
    // first wave instantly
    const count = Math.min(9, 4 + Math.floor(n / 2));
    for (let i = 0; i < count; i++) spawnRandomEnemy(i * 0.15);
    S.spawned = count;
  }
  syncHud();
  syncSkillCds();
  if (n === 1) toast('던전에 입장했습니다. 마우스로 조준하고 좌클릭!', 3200);
  else toast(`${n}층 · ${theme.name}`, 2200);
  saveRun();
}

function spawnRandomEnemy() {
  let type = 'slime';
  const pool = ['slime', 'bat'];
  if (S.floor >= 3) pool.push('skeleton');
  if (S.floor >= 6) pool.push('bat');
  if (S.floor >= 9) pool.push('wraith');
  type = pool[(Math.random() * pool.length) | 0];
  let x = 0, z = 0;
  for (let tries = 0; tries < 20; tries++) {
    const a = Math.random() * TAU, r = 11 + Math.random() * 11;
    x = Math.cos(a) * r; z = Math.sin(a) * r;
    if (Math.hypot(x - S.pos.x, z - S.pos.z) > 7) break;
  }
  const elite = Math.random() < Math.min(0.22, 0.03 + S.floor * 0.012);
  spawnEnemy(type, x, z, elite);
}

function updateFloorLogic(dt) {
  S.runTime += dt;
  if (S.transition > 0) {
    S.transition -= dt;
    if (S.transition <= 0) buildFloor(S.floor + 1);
    return;
  }
  if (S.boss) {
    // ambient minions on boss floors
    S.spawnTimer -= dt;
    if (S.spawnTimer <= 0 && enemies.length < 3) {
      S.spawnTimer = 9;
      spawnRandomEnemy();
    }
    return;
  }
  const remainKills = S.killGoal - S.kills;
  if (remainKills > 0) {
    S.spawnTimer -= dt;
    const maxAlive = Math.min(9, 5 + Math.floor(S.floor / 3));
    if (S.spawnTimer <= 0 && enemies.length < maxAlive) {
      S.spawnTimer = 1.6 + Math.random();
      spawnRandomEnemy();
    }
  } else if (!roomPortal.visible) {
    roomPortal.visible = true;
    roomPortal.position.set(0, 0.3, 0);
    toast('층을 정화했습니다! 빛의 포탈로 들어가세요', 3000);
    sfx.level();
    particles.spawn(new THREE.Vector3(0, 1, 0), new THREE.Color(0xffd36e), 26, { speed: 5, up: 6, life: 1.2, size: 1.6 });
  }
  if (roomPortal.visible) {
    S.portalT += dt;
    roomPortal.rotation.y += dt * 1.2;
    if (Math.hypot(S.pos.x, S.pos.z) < 2.2 || S.portalT > 9) {
      goFloorUp();
    }
  }
}

function goFloorUp() {
  if (S.transition > 0) return;
  S.transition = 0.9;
  flash(0.5, '#ffd36e');
  sfx.teleport();
  particles.spawn(S.pos.clone().setY(1), new THREE.Color(0xffd36e), 30, { speed: 7, up: 6, life: 1, size: 1.8 });
}

function updateSpikes(dt) {
  for (let i = spikes.length - 1; i >= 0; i--) {
    const s = spikes[i];
    s.t += dt;
    if (s.t < 0.25) s.g.position.y = -1.2 + (s.t / 0.25) * 1.5;
    else s.g.position.y = 0.3 + Math.sin((s.t - 0.25) * 8) * 0.05;
    if (!s.hit && s.t >= 0.22) {
      s.hit = true;
      for (const e of [...enemies, S.boss].filter(Boolean)) {
        if (e.dead) continue;
        if (Math.hypot(e.g.position.x - s.x, e.g.position.z - s.z) < 1.9) {
          damageEnemy(e, Math.round(s.dmg), '#c8ff86', Math.random() * 100 < S.crit, 1.2, s.g);
        }
      }
      particles.spawn(new THREE.Vector3(s.x, 0.6, s.z), new THREE.Color(0xa6d66a), 16, { speed: 6, up: 4, life: 0.6, size: 1.4 });
      addShake(0.14);
    }
    if (s.t > 1.0) s.g.position.y -= dt * 8;
    if (s.t > 1.5) { scene.remove(s.g); spikes.splice(i, 1); }
  }
}

function updatePickups(dt) {
  const t = performance.now() / 1000;
  for (const p of pickups) {
    if (!p.live) continue;
    p.t += dt;
    p.vel.y -= 16 * dt;
    p.g.position.addScaledVector(p.vel, dt);
    if (p.g.position.y < 0.5) { p.g.position.y = 0.5; p.vel.y *= -0.4; p.vel.x *= 0.8; p.vel.z *= 0.8; }
    p.g.rotation.y += dt * 3;
    if (p.kind === 'gear') p.g.position.y = 0.8 + Math.sin(t * 2 + p.t) * 0.12;
    const d = Math.hypot(p.g.position.x - S.pos.x, p.g.position.z - S.pos.z);
    if (d < 2.4) {
      // magnet
      p.g.position.x += (S.pos.x - p.g.position.x) * dt * 8;
      p.g.position.z += (S.pos.z - p.g.position.z) * dt * 8;
    }
    if (d < 0.9) collectPickup(p);
  }
}

function collectPickup(p) {
  p.live = false; p.g.visible = false;
  if (p.kind === 'gold') {
    S.gold += p.value;
    sfx.gold();
    floatText(p.g.position.clone().setY(1), '+' + p.value + ' G', '#ffd36e', 11);
  } else if (p.kind === 'hp') {
    S.hp = Math.min(S.maxHp, S.hp + p.value);
    floatText(p.g.position.clone().setY(1), '+' + p.value, '#8affc2', 11);
    sfx.potion();
  } else if (p.kind === 'gear' && p.item) {
    const it = p.item;
    if (S.inventory.length >= 24) {
      // auto-salvage weakest common
      const worst = S.inventory.reduce((a, b) => scoreItem(a) < scoreItem(b) ? a : b, S.inventory[0]);
      S.inventory.splice(S.inventory.indexOf(worst), 1);
      S.gold += 12;
    }
    S.inventory.push(it);
    const r = RARITY[it.rarity];
    toast(`${r.n} ${it.name} 획득 — Tab에서 확인`, 2400);
    $('bInv').classList.add('ready');
    setTimeout(() => $('bInv').classList.remove('ready'), 4000);
    sfx.level();
    flash(0.16, r.c);
    particles.spawn(p.g.position.clone(), new THREE.Color(r.c), 18, { speed: 4, up: 4, life: 0.8, size: 1.4 });
    syncHud();
  }
  syncHud();
}

// ---------------------------------------------------------------- player update
function updatePlayer(dt) {
  const move = new THREE.Vector2();
  if (keys.has('KeyW') || keys.has('ArrowUp')) move.y += 1;
  if (keys.has('KeyS') || keys.has('ArrowDown')) move.y -= 1;
  if (keys.has('KeyA') || keys.has('ArrowLeft')) move.x -= 1;
  if (keys.has('KeyD') || keys.has('ArrowRight')) move.x += 1;
  if (S.moveInput.lengthSq() > 0.01) move.set(S.moveInput.x, S.moveInput.y);
  if (move.lengthSq() > 1) move.normalize();

  // aim: first person uses the look direction; otherwise cursor / stick / auto
  if (view === 'first') {
    if (S.autoAim) {
      const t = nearestEnemy(24);
      if (t) S.aim = lerpAngle(S.aim, Math.atan2(t.g.position.x - S.pos.x, t.g.position.z - S.pos.z), 1 - Math.pow(0.02, dt));
    }
  } else if (S.autoAim) {
    const t = nearestEnemy(24);
    if (t) S.aim = Math.atan2(t.g.position.x - S.pos.x, t.g.position.z - S.pos.z);
    else aimFromPointer();
  } else if (S.hasTouchAim && S.touchAim.length() > 0.22) {
    // right stick: screen-up maps to the ground direction away from the camera
    const ax = S.touchAim.x, ay = S.touchAim.y;
    const wx = Math.cos(camYaw) * ax - Math.sin(camYaw) * ay;
    const wz = -Math.sin(camYaw) * ax - Math.cos(camYaw) * ay;
    S.aim = Math.atan2(wx, wz);
  } else if (IS_MOBILE) {
    const t = nearestEnemy(24);
    if (t) S.aim = Math.atan2(t.g.position.x - S.pos.x, t.g.position.z - S.pos.z);
  } else if (!aimFromPointer()) {
    // fall back to last aim
  }

  const run = shiftHeld ? 1.45 : 1;
  const speed = 8.6 * run * (S.castT > 0 ? 0.6 : 1) * (S.dashT > 0 ? 2.4 : 1);
  // camera-relative movement: forward is where the camera looks
  // 전진(W)은 보고 있는 방향으로. 1인칭은 조준 방향, 3인칭은 카메라가 바라보는 방향(=카메라 반대편).
  const fwd = view === 'first'
    ? { x: Math.sin(S.aim), z: Math.cos(S.aim) }
    : { x: -Math.sin(camYaw), z: -Math.cos(camYaw) };
  const ix = move.y * fwd.x + move.x * (-fwd.z);
  const iz = move.y * fwd.z + move.x * (fwd.x);
  S.vel.x = lerp(S.vel.x, ix * speed, 1 - Math.pow(0.001, dt));
  S.vel.z = lerp(S.vel.z, iz * speed, 1 - Math.pow(0.001, dt));
  S.pos.x += S.vel.x * dt;
  S.pos.z += S.vel.z * dt;
  const rr = Math.hypot(S.pos.x, S.pos.z);
  const bound = S.zone === 'town' ? TOWN_R : ROOM_R;
  if (rr > bound) { S.pos.x *= bound / rr; S.pos.z *= bound / rr; }
  if (S.zone === 'town') {
    // 마을 중앙 분수는 통과하지 못한다
    if (rr < 2.9) { S.pos.x *= 2.9 / Math.max(rr, 0.001); S.pos.z *= 2.9 / Math.max(rr, 0.001); }
  } else {
    // 던전 기둥은 엄폐물 — 통과하지 못한다
    resolveObstacles(S.pos, 0.55);
  }

  const spd = Math.hypot(S.vel.x, S.vel.z);
  if (spd > 0.3) S.walkT += dt * spd * 0.9;
  S.facing = lerpAngle(S.facing, S.aim, 1 - Math.pow(0.00002, dt));

  const u = hero.userData;
  hero.position.set(S.pos.x, Math.abs(Math.sin(S.walkT * 5)) * 0.055 + Math.sin(performance.now() / 700) * 0.015, S.pos.z);
  hero.rotation.y = S.facing;
  // first-person: bob the staff hand and flash it when casting
  fpH = lerp(fpH, S.castT > 0 ? 1 : 0, 1 - Math.pow(0.0002, dt));
  const bob = Math.sin(S.walkT * 5) * 0.012 * Math.min(1, spd / 4);
  if (fpHand) {
    fpHand.position.y = bob;
    const f = fpHand.userData;
    f.orbGlow.material.opacity = 0.6 + Math.sin(performance.now() / 300) * 0.2 + fpH * 0.2;
    f.tip.intensity = 4 + fpH * 8;
    f.orb.scale.setScalar(1 + fpH * 0.5);
  }
  u.skirt.rotation.z = Math.sin(S.walkT * 5) * 0.04 * Math.min(1, spd / 4);
  u.armR.rotation.x = 0.5 + Math.sin(S.walkT * 5) * 0.25;
  u.staff.rotation.x = S.castT > 0 ? -0.5 : lerp(u.staff.rotation.x, 0, dt * 10);
  u.orb.rotation.y += dt * 2;
  u.orbGlow.material.opacity = 0.72 + Math.sin(performance.now() / 300) * 0.2;
  u.light.intensity = 9 + Math.sin(performance.now() / 260) * 3;
  u.chestGlow.rotation.y += dt * 2.2;

  S.attackCd -= dt; S.teleCd -= dt; S.dashT -= dt; S.invuln -= dt; S.castT -= dt;
  for (const k in S.cooldowns) if (S.cooldowns[k] > 0) S.cooldowns[k] -= dt;
  S.hp = Math.min(S.maxHp, S.hp + dt * (1.5 + S.level * 0.1));
  S.mp = Math.min(S.maxMp, S.mp + dt * (4 + S.level * 0.3));
  if (view === 'third') hero.visible = S.invuln > 0 ? Math.floor(performance.now() / 70) % 2 === 0 || S.invuln < 0.15 : true;

  if (fireHeld && S.zone === 'dungeon') basicAttack();
  syncSkillCds();
  syncHud();
  if (roomPortal.visible) roomPortal.rotation.y += dt * 0.5;
}

// ---------------------------------------------------------------- enemy update
function updateEnemies(dt) {
  const t = performance.now() / 1000;
  for (let i = enemies.length - 1; i >= 0; i--) {
    const e = enemies[i];
    if (e.dead) continue;
    const g = e.g;
    // 입체 조각이므로 카메라를 따라 돌리지 않고 몸이 향하는 쪽으로만 돈다
    e.t += dt;
    e.atkCd -= dt;
    if (e.flash > 0) {
      e.flash -= dt;
      const pm = g.userData.pixelMat;
      if (pm) pm.color.setScalar(1.9);
    } else if (g.userData.pixelMat) {
      g.userData.pixelMat.color.setScalar(1);
    }
    // status
    if (e.status.burn > 0) {
      e.status.burn -= dt;
      if (Math.random() < dt * 6) particles.spawn(g.position.clone().setY(0.8), new THREE.Color(0xff7a2a), 1, { speed: 1, up: 1.5, life: 0.4, size: 0.8 });
      e.hp -= dt * 6;
      if (e.hp <= 0) { killEnemy(e); continue; }
    }
    if (e.status.slow > 0) e.status.slow -= dt;
    if (e.status.stun > 0) e.status.stun -= dt;
    // enemies slide around cover pillars instead of walking through them
    resolveObstacles(e.g.position, (e.radius || 0.8) * 0.8);

    const dx = S.pos.x - g.position.x, dz = S.pos.z - g.position.z;
    const dist = Math.hypot(dx, dz) || 1;
    const spd = e.speed * (e.status.slow > 0 ? 0.45 : 1) * (e.status.stun > 0 ? 0 : 1);
    if (e.def.ranged) {
      if (dist > 9) {
        g.position.x += dx / dist * dt * spd;
        g.position.z += dz / dist * dt * spd;
      } else if (dist < 6) {
        g.position.x -= dx / dist * dt * spd * 0.7;
        g.position.z -= dz / dist * dt * spd * 0.7;
      }
      if (e.atkCd <= 0 && dist < 14) {
        e.atkCd = 2.2 + Math.random() * 0.8;
        spawnMini(g.position.clone().setY(1.3), new THREE.Vector3(dx / dist, 0, dz / dist), 8.5, e.dmg * 0.8, 0xffb07a);
        sfx.arrow();
      }
    } else {
      // chase; keep a little spacing from other melee
      if (dist > 1.2) {
        let pushX = 0, pushZ = 0;
        for (const o of enemies) {
          if (o === e || o.dead) continue;
          const ddx = g.position.x - o.g.position.x, ddz = g.position.z - o.g.position.z;
          const dd = Math.hypot(ddx, ddz);
          if (dd < 1.6 && dd > 0.01) { pushX += ddx / dd * (1.6 - dd); pushZ += ddz / dd * (1.6 - dd); }
        }
        g.position.x += (dx / dist * spd + pushX * 1.4) * dt;
        g.position.z += (dz / dist * spd + pushZ * 1.4) * dt;
      }
      g.rotation.y = lerpAngle(g.rotation.y, Math.atan2(dx, dz), 1 - Math.pow(0.001, dt));
      if (dist < 1.5 + e.radius && e.atkCd <= 0) {
        e.atkCd = 1.15;
        hurtPlayer(e.dmg * 0.9, 0.5);
        particles.spawn(S.pos.clone().setY(1), new THREE.Color(0xff8a7a), 5, { speed: 3, up: 2, life: 0.35 });
      }
    }
    // stay in room
    const rr = Math.hypot(g.position.x, g.position.z);
    if (rr > ROOM_R + 1) { g.position.x *= (ROOM_R + 1) / rr; g.position.z *= (ROOM_R + 1) / rr; }

    // animation
    e.walk += dt * (2 + spd * 1.4);
    if (e.type === 'slime') {
      const hop = Math.abs(Math.sin(e.walk * 2.2));
      g.position.y = hop * 0.35;
      g.scale.y = 1 - hop * 0.18;
      g.scale.x = g.scale.z = (e.elite ? 1.45 : 1) * (1 + (0.5 - hop) * 0.08);
    } else if (e.type === 'bat') {
      g.position.y = 0.9 + Math.sin(e.walk * 1.6) * 0.35;
      const fl = Math.sin(e.walk * 8);
      if (e.g.userData.wingL) e.g.userData.wingL.rotation.z = Math.PI / 2 + fl * 0.6;
      if (e.g.userData.wingR) e.g.userData.wingR.rotation.z = -Math.PI / 2 - fl * 0.6;
    } else if (e.type === 'wraith') {
      g.position.y = 0.35 + Math.sin(e.walk * 1.1) * 0.2;
      g.rotation.z = Math.sin(e.walk * 0.8) * 0.06;
    } else {
      g.position.y = 0;
      g.rotation.z = Math.sin(e.walk * 3.4) * 0.04;
    }
    if (e.flash <= 0) {
      g.traverse(o => { if (o.isMesh && o.material?.emissive) o.material.emissiveIntensity = e.elite ? 0.9 : 0.45; });
    }
  }
  // boss
  updateBoss(dt);
  if (S.boss && !S.boss.dead) {
    // boss hp sync
    $('bossHp').style.transform = `scaleX(${clamp(S.boss.hp / S.boss.maxHp, 0, 1)})`;
    $('bossHpTxt').textContent = `${Math.max(0, Math.ceil(S.boss.hp))} / ${S.boss.maxHp}`;
  }
  // enemy bullets
  for (const m of minis) {
    if (!m.live) continue;
    m.t += dt;
    m.g.position.addScaledVector(m.dir, m.speed * dt);
    if (Math.hypot(m.g.position.x - S.pos.x, m.g.position.z - S.pos.z) < 1.0) {
      hurtPlayer(m.dmg, 0.3);
      m.live = false; m.g.visible = false;
      particles.spawn(m.g.position, new THREE.Color(0xff6a3a), 6, { speed: 3, up: 2, life: 0.35 });
      continue;
    }
    if (m.t > 3.2 || Math.hypot(m.g.position.x, m.g.position.z) > 22) { m.live = false; m.g.visible = false; }
  }
}

// ---------------------------------------------------------------- camera
function updateCamera(dt) {
  const px = S.pos.x, pz = S.pos.z;
  if (view === 'first') {
    // first person: eye at head height, looking along the aim vector
    const eyeY = 1.68 + Math.sin(performance.now() / 700) * 0.012;
    S.camPos = S.camPos || new THREE.Vector3(px, eyeY, pz);
    const k = 1 - Math.pow(0.000005, dt);
    S.camPos.x = lerp(S.camPos.x, px, k);
    S.camPos.y = lerp(S.camPos.y, eyeY, k);
    S.camPos.z = lerp(S.camPos.z, pz, k);
    camera.position.copy(S.camPos);
    const cp = Math.cos(fpPitch);
    camera.lookAt(
      camera.position.x + Math.sin(S.aim) * cp,
      camera.position.y + Math.sin(fpPitch),
      camera.position.z + Math.cos(S.aim) * cp,
    );
    if (fpHand) {
      const s = fpHand.userData.staff;
      s.rotation.x = -0.26 + fpH * 0.22;
      s.rotation.z = 0.66 - fpH * 0.12;
      s.position.z = -0.9 + fpH * 0.12;
    }
  } else {
    const targetYaw = camYaw;
    // 카메라가 기둥·벽에 끼지 않도록 원하는 거리에서 앞으로 당긴다
    let useDist = camDist;
    if (S.zone === 'town') {
      const cr = Math.hypot(px, pz);
      const maxD = Math.max(4.5, TOWN_CAM_R - cr);
      if (Math.cos(camPitch) * useDist > maxD) useDist = maxD / Math.cos(camPitch);
    } else {
      // 기둥이 시야를 가리면 숨기는 대신 반투명으로 흐려 경치를 유지한다
      for (const o of ROOM_OBSTACLES) {
        const hit = camRayCircle(px, pz, Math.sin(targetYaw), Math.cos(targetYaw), o.x, o.z, o.r + 0.9);
        const blocked = hit >= 0 && hit < useDist + 1.2;
        if (!o.cover) continue;
        const mats = o.cover.userData.mats || [];
        for (const m of mats) {
          if (blocked) {
            if (!m.transparent) { m.transparent = true; m.opacity = 0.22; m.depthWrite = false; }
          } else if (m.transparent) {
            m.transparent = false; m.opacity = 1; m.depthWrite = true;
          }
        }
      }
      // 던전 외곽 벽까지도 여유를 둔다
      const maxD = ROOM_R - 1.6;
      const cr = Math.hypot(px, pz);
      if (cr + Math.cos(camPitch) * useDist > maxD) {
        useDist = Math.max(3.2, (maxD - cr) / Math.cos(camPitch));
      }
    }
    const h = Math.sin(camPitch) * useDist;
    const d = Math.cos(camPitch) * useDist;
    const cx = px + Math.sin(targetYaw) * d;
    const cz = pz + Math.cos(targetYaw) * d;
    const cy = 1.4 + h;
    S.camPos = S.camPos || new THREE.Vector3(cx, cy, cz);
    S.camPos.x = lerp(S.camPos.x, cx, 1 - Math.pow(0.00005, dt));
    S.camPos.y = lerp(S.camPos.y, cy, 1 - Math.pow(0.00005, dt));
    S.camPos.z = lerp(S.camPos.z, cz, 1 - Math.pow(0.00005, dt));
    camera.position.copy(S.camPos);
    camera.lookAt(px, 1.5, pz);
  }
  if (S.boss) {
    S.boss.g.rotation.y = lerpAngle(S.boss.g.rotation.y, Math.atan2(camera.position.x - S.boss.g.position.x, camera.position.z - S.boss.g.position.z), 1 - Math.pow(0.002, dt));
  }
  // shake
  if (S.shake > 0) {
    S.shake = Math.max(0, S.shake - dt * 2.4);
    const k = S.shake * S.shake * 0.7;
    camera.position.x += (Math.random() - 0.5) * k;
    camera.position.y += (Math.random() - 0.5) * k;
    camera.position.z += (Math.random() - 0.5) * k;
  }
  playerLight.position.set(px, 3.4, pz);
}

// ---------------------------------------------------------------- HUD
let hudCache = {};
function setBar(el, ratio) { el.style.transform = `scaleX(${clamp(ratio, 0, 1)})`; }
function syncHud() {
  setBar($('hHp'), S.hp / S.maxHp);
  setBar($('hMp'), S.mp / S.maxMp);
  setBar($('hXp'), S.xp / S.xpNext);
  $('hHpTxt').textContent = `${Math.ceil(S.hp)} / ${Math.round(S.maxHp)}`;
  $('hMpTxt').textContent = `${Math.ceil(S.mp)} / ${Math.round(S.maxMp)}`;
  $('hLvl').textContent = S.level;
  $('hGold').textContent = S.gold + ' G';
  $('hFloor').textContent = S.zone === 'town' ? '마을' : S.floor + 'F';
  $('hKill').textContent = S.zone === 'town' ? `NPC ${townGroup ? townGroup.userData.npcs.length : 4}` : '킬 ' + S.kills;
  const remain = Math.max(0, S.killGoal - S.kills);
  $('hNext').textContent = S.zone === 'town'
    ? (S.job ? JOB_INFO[S.job].name : '탑 입구로')
    : S.boss ? '보스전' : remain > 0 ? `다음 층까지 ${remain}` : '포탈 열림';
  $('cAtk').textContent = Math.round(S.atk);
  $('cCrit').textContent = S.crit.toFixed(1) + '%';
  const eq = ['staff', 'robe', 'ring'].filter(k => S.equip[k]).length;
  $('cGear').textContent = eq + '/3';
  const m = Math.floor(S.runTime / 60), sec = Math.floor(S.runTime % 60);
  $('cTime').textContent = `${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
  $('bStat').classList.toggle('ready', S.statPoints > 0);
  $('hName').textContent = S.job ? JOB_INFO[S.job].name : '마법사';
}

function syncSkillCds() {
  const bar = $('skills');
  const all = SKILLS.concat(jobSkills());
  all.forEach((sk, i) => {
    const el = bar.children[i];
    if (!el) return;
    const cd = S.cooldowns[sk.id] || 0;
    const frac = cd > 0 ? cd / sk.cd : 0;
    const cdEl = el.querySelector('.cd');
    if (cdEl) cdEl.style.transform = `scaleY(${frac})`;
    const locked = i < SKILLS.length && !skillUnlocked(i);
    el.classList.toggle('locked', locked);
    const cEl = el.querySelector('.c');
    if (cEl) cEl.textContent = locked ? 'Lv' + SKILL_UNLOCK[i] : sk.cost;
    el.classList.toggle('off', !locked && (S.mp < sk.cost || cd > 0));
  });
}

// minimap
const mm = $('minimap'), mmx = mm.getContext('2d');
function drawMinimap() {
  const w = mm.width, h = mm.height;
  mmx.clearRect(0, 0, w, h);
  const cx = w / 2, cy = h / 2, sc = 1.95;
  // arena
  mmx.strokeStyle = 'rgba(150,130,220,.5)'; mmx.lineWidth = 1;
  mmx.beginPath(); mmx.arc(cx, cy, ROOM_R * sc * 0.9, 0, TAU); mmx.stroke();
  mmx.fillStyle = 'rgba(120,100,200,.10)';
  mmx.beginPath(); mmx.arc(cx, cy, ROOM_R * sc * 0.9, 0, TAU); mmx.fill();
  // portal
  if (roomPortal.visible) {
    mmx.fillStyle = '#ffd36e';
    mmx.beginPath(); mmx.arc(cx + roomPortal.position.x * sc, cy + roomPortal.position.z * sc, 3, 0, TAU); mmx.fill();
  }
  // cover pillars
  mmx.fillStyle = 'rgba(200,190,255,.55)';
  for (const o of ROOM_OBSTACLES) {
    mmx.beginPath(); mmx.arc(cx + o.x * sc, cy + o.z * sc, Math.max(1.6, o.r * sc), 0, TAU); mmx.fill();
  }
  // enemies
  for (const e of enemies) {
    mmx.fillStyle = e.elite ? '#ff6a8a' : '#ff8a6a';
    mmx.beginPath(); mmx.arc(cx + e.g.position.x * sc, cy + e.g.position.z * sc, e.elite ? 2.6 : 1.8, 0, TAU); mmx.fill();
  }
  if (S.boss) {
    mmx.fillStyle = '#ff3a5a';
    mmx.beginPath(); mmx.arc(cx + S.boss.g.position.x * sc, cy + S.boss.g.position.z * sc, 5, 0, TAU); mmx.fill();
    mmx.strokeStyle = '#ffcf6e'; mmx.stroke();
  }
  // player
  mmx.save();
  mmx.translate(cx + S.pos.x * sc, cy + S.pos.z * sc);
  mmx.rotate(-S.facing + Math.PI);
  mmx.fillStyle = '#b98cff';
  mmx.beginPath(); mmx.moveTo(0, -5); mmx.lineTo(3.5, 4); mmx.lineTo(-3.5, 4); mmx.closePath(); mmx.fill();
  mmx.restore();
}

// ---------------------------------------------------------------- inventory / stats UI
function scoreItem(it) {
  return (it.atk || 0) * 2.2 + (it.hp || 0) * 0.6 + (it.mp || 0) * 0.8 + (it.crit || 0) * 6 + it.rarity * 12;
}
function openModal(html) {
  if (S.mode !== 'playing') return;
  S.mode = 'paused';
  $('modalBox').innerHTML = html;
  $('modal').classList.add('show');
}
function closeModal() {
  $('modal').classList.remove('show');
  if (S.mode === 'paused') S.mode = 'playing';
}
$('modal').addEventListener('click', e => { if (e.target.id === 'modal') closeModal(); });

function equipItem(it) {
  const prev = S.equip[it.slot];
  if (prev) { S.inventory.push(prev); }
  S.inventory.splice(S.inventory.indexOf(it), 1);
  S.equip[it.slot] = it;
  recalcStats(true);
  updateHeroGear();
  sfx.potion();
  syncHud();
  openInventory();
}
$('bInv').onclick = openInventory;
$('bView').onclick = () => setView(view === 'first' ? 'third' : 'first');
$('bStat').onclick = openStats;
$('bSound').onclick = () => { const on = toggleAudio(); $('bSound').textContent = on ? '소리' : '음소거'; $('bSound').classList.toggle('on', !on); toast(on ? '소리 켜짐' : '소리 꺼짐'); };
$('bAuto').onclick = toggleAutoAim;
$('bPause').onclick = () => { if (S.mode === 'playing') openModal(pauseHtml()); };

function itemIconHtml(it) {
  const col = RARITY[it.rarity].c;
  return `<div class="ic" style="color:${col};border-color:${col}55">${skillIcon(it.slot)}</div>`;
}
function gearLine(it) {
  const parts = [];
  if (it.atk) parts.push(`공격 +${it.atk}`);
  if (it.hp) parts.push(`HP +${it.hp}`);
  if (it.mp) parts.push(`MP +${it.mp}`);
  if (it.crit) parts.push(`치명 +${it.crit}%`);
  return parts.join(' · ');
}

function openInventory() {
  const rows = S.inventory.map(it => `
    <div class="it">
      ${itemIconHtml(it)}
      <div class="tx"><b class="${RARITY[it.rarity].css}">${it.name}</b><span>${RARITY[it.rarity].n} · ${it.level}F · ${gearLine(it)}</span></div>
      <button class="btn" data-equip="${it.id}">장착</button>
    </div>`).join('') || `<div class="row" style="justify-content:center;color:#8d82b4">아직 장비가 없습니다. 몬스터를 처치하세요.</div>`;
  const cur = ['staff', 'robe', 'ring'].map(k => {
    const it = S.equip[k];
    return `<div class="slot">${it ? itemIconHtml(it) : `<div class="ic">${skillIcon(k)}</div>`}
      <div class="tx"><b class="${it ? RARITY[it.rarity].css : ''}">${it ? it.name : SLOT_LABEL[k] + ' 없음'}</b>
      <span>${it ? `${RARITY[it.rarity].n} · ${gearLine(it)}` : '—'}</span></div>
      ${it ? `<button class="btn" data-unequip="${k}">해제</button>` : ''}</div>`;
  }).join('');
  openModal(`
    <div class="mh"><h3>🎒 가방 <span style="color:#ffcf6e;font-size:11px">${S.gold} G</span></h3><button class="x" onclick="document.getElementById('modal').classList.remove('show');window.__closeModal&&window.__closeModal()">✕</button></div>
    <div class="sec">착용 중</div>
    <div style="display:flex;flex-direction:column;gap:5px">${cur}</div>
    <div class="sec">보유 장비 (${S.inventory.length}/24)</div>
    <div class="inv">${rows}</div>
    <div style="font-size:9px;color:#8d82b4;margin-top:9px">등급: <span class="rar0">일반</span> <span class="rar1">고급</span> <span class="rar2">희귀</span> <span class="rar3">영웅</span> <span class="rar4">전설</span></div>
  `);
  $('modalBox').querySelectorAll('[data-equip]').forEach(b => {
    b.onclick = () => equipItem(S.inventory.find(i => i.id === +b.dataset.equip));
  });
  $('modalBox').querySelectorAll('[data-unequip]').forEach(b => {
    b.onclick = () => {
      const k = b.dataset.unequip;
      if (S.inventory.length >= 24) { toast('가방이 가득 찼습니다'); return; }
      S.inventory.push(S.equip[k]); S.equip[k] = null;
      recalcStats(); updateHeroGear(); syncHud(); openInventory();
    };
  });
}

function openStats() {
  const s = S.spent;
  const up = (key, label, desc) => `
    <div class="up">
      <div class="nm"><b>${label}</b><span>${desc}</span>
        <div class="dots">${Array.from({ length: 10 }, (_, i) => `<i class="${i < Math.min(10, s[key]) ? 'f' : ''}"></i>`).join('')}</div>
      </div>
      <b style="color:#ffcf6e">${s[key]}</b>
      <button class="btn gold" data-up="${key}" ${S.statPoints <= 0 ? 'disabled' : ''}>+</button>
    </div>`;
  openModal(`
    <div class="mh"><h3>📈 능력치 <span style="color:#ffcf6e;font-size:11px">남은 포인트 ${S.statPoints}</span></h3>
      <button class="x" id="mClose">✕</button></div>
    <div class="statline">
      <div>공격력<b>${Math.round(S.atk)}</b></div><div>최대 HP<b>${Math.round(S.maxHp)}</b></div>
      <div>최대 MP<b>${Math.round(S.maxMp)}</b></div><div>치명타<b>${S.crit.toFixed(1)}%</b></div>
    </div>
    <div class="sec">포인트 투자 (레벨업마다 +3)</div>
    ${up('atk', '공격', '공격력 +2.2, 최대 MP +2')}
    ${up('hp', '체력', '최대 HP +18, 받는 피해 감소')}
    ${up('crit', '치명타', '치명타 확률 +1.3%')}
    <div class="sec">장비 보너스</div>
    <div class="row"><span>장비 공격력</span><b>+${eqBonus().atk}</b></div>
    <div class="row"><span>장비 HP / MP</span><b>+${eqBonus().hp} / +${eqBonus().mp}</b></div>
    <div class="row"><span>장비 치명타</span><b>+${eqBonus().crit.toFixed(1)}%</b></div>
    <div style="font-size:9px;color:#8d82b4;margin-top:9px">레벨 ${S.level} · 다음 레벨까지 ${Math.ceil(S.xpNext - S.xp)} XP</div>
  `);
  $('mClose').onclick = closeModal;
  $('modalBox').querySelectorAll('[data-up]').forEach(b => {
    b.onclick = () => {
      if (S.statPoints <= 0) return;
      S.statPoints--; S.spent[b.dataset.up]++;
      recalcStats(true); syncHud(); sfx.potion();
      openStats();
    };
  });
}

function pauseHtml() {
  return `
    <div class="mh"><h3>⏸ 일시정지</h3><button class="x" id="mClose">✕</button></div>
    <p style="font-size:11px;color:#b9aee2;line-height:1.7;margin:0 0 12px">
      ${S.floor}F · ${THEMES[(S.floor - 1) % 5].name}<br>
      Lv.${S.level} · 공격력 ${Math.round(S.atk)} · 골드 ${S.gold}<br>
      처치 ${S.kills} / ${S.killGoal}${S.boss ? ' · 보스전' : ''}
    </p>
    <div class="grid2">
      <button class="btn" id="mInv">가방</button>
      <button class="btn" id="mStat">능력치</button>
      <button class="btn" id="mSound">소리 ${isAudioOn() ? '끔' : '켬'}</button>
      <button class="btn" id="mAuto">자동조준 ${S.autoAim ? '끔' : '켬'}</button>
    </div>
    <div class="sec">조작</div>
    <div style="font-size:10px;color:#a89dcc;line-height:1.8">
      WASD 이동 · 마우스 조준 · 좌클릭 공격 · 1~5 스킬<br>
      Space 순간이동 · Shift 달리기 · 휠 줌 · 우클릭 드래그 회전
    </div>
    <div style="display:flex;gap:6px;margin-top:12px">
      <button class="btn" style="flex:1" id="mResume">계속하기</button>
      <button class="btn gold" style="flex:1" id="mQuit">처음부터</button>
    </div>`;
}
function bindPause() {
  $('mClose').onclick = closeModal;
  $('mResume').onclick = closeModal;
  $('mInv').onclick = () => { closeModal(); openInventory(); };
  $('mStat').onclick = () => { closeModal(); openStats(); };
  $('mSound').onclick = () => { toggleAudio(); openModal(pauseHtml()); bindPause(); };
  $('mAuto').onclick = () => { toggleAutoAim(); openModal(pauseHtml()); bindPause(); };
  $('mQuit').onclick = () => { closeModal(); restart(); };
}

// gear colours follow the best item rarity
function updateHeroGear() {
  const u = hero.userData;
  const staff = S.equip.staff, robe = S.equip.robe;
  const sc = staff ? RARITY[staff.rarity].c : '#b98cff';
  u.orb.material.color.set(sc);
  u.orbGlow.material.color.set(sc);
  u.light.color.set(sc);
  const rc = robe ? RARITY[robe.rarity].c : '#3a2f78';
  u.skirt.material.color.set(rc);
  u.torso.material.color.set(robe ? new THREE.Color(rc).multiplyScalar(0.85) : 0x3a2f78);
  const ring = S.equip.ring;
  if (ring) {
    u.chestGlow.material.color.set(RARITY[ring.rarity].c);
  }
}

// ---------------------------------------------------------------- town mode
let townGroup = null;
let nearestNpc = null;

function ensureTown() {
  if (!townGroup) {
    townGroup = buildTown(scene);
    townGroup.visible = false;
  }
  return townGroup;
}

function enterTown(fromDungeon = true) {
  clearFloorEntities();
  const room = getRoom();
  if (room) room.visible = false;
  roomPortal.visible = false;
  const t = ensureTown();
  t.visible = true;
  S.zone = 'town';
  S.floor = Math.max(1, S.floor);
  S.pos.set(0, 0, 7);
  S.vel.set(0, 0, 0);
  S.facing = Math.PI;
  S.camPos = null;
  S.boss = null;
  $('boss').classList.remove('show');
  $('hTheme').textContent = '아케인 마을';
  $('hFloor').textContent = '마을';
  $('hKill').textContent = 'NPC ' + ensureTown().userData.npcs.length;
  $('hNext').textContent = '탑 입구로';
  const TT = THEMES[0];
  scene.fog = new THREE.FogExp2(TT.fog, 0.014);
  scene.background = new THREE.Color(TT.bg);
  hemi.color.setHex(TT.hemi); hemi.groundColor.setHex(0x241d33);
  sun.color.setHex(TT.dir); sun.intensity = 3.4;
  S.hp = S.maxHp; S.mp = S.maxMp;
  hero.visible = view === 'third';
  hero.position.set(S.pos.x, 0, S.pos.z);  if (fromDungeon) toast('아케인 마을 · NPC에게 다가가 F로 대화', 3400);
  syncHud();
}

function enterDungeon(floor = 1) {
  if (townGroup) townGroup.visible = false;
  scene.background = null;
  S.zone = 'dungeon';
  const room = getRoom();
  if (room) room.visible = true;
  buildFloor(floor);
  S.hp = S.maxHp; S.mp = S.maxMp;
  syncHud();
}

function npcNear() {
  if (!townGroup || S.zone !== 'town') return null;
  let best = null, bd = 3.2;
  for (const n of townGroup.userData.npcs) {
    const d = Math.hypot(S.pos.x - n.pos.x, S.pos.z - n.pos.z);
    if (d < bd) { bd = d; best = n; }
  }
  return best;
}

function updateTown(dt) {
  nearestNpc = npcNear();
  const hint = $('hint');
  const atGate = Math.hypot(S.pos.x, S.pos.z + 11.5) < 4.8;
  if (nearestNpc) {
    hint.classList.add('show');
    hint.innerHTML = `<b>${nearestNpc.name}</b> — <b>[F]</b> ${nearestNpc.hint.replace('[F] ', '')}`;
  } else if (atGate) {
    hint.classList.add('show');
    hint.innerHTML = `<b>탑의 입구</b> — <b>[F]</b> ${S.floor}F 던전으로`;
  } else {
    hint.classList.remove('show');
  }
}

function townInteract() {
  if (!nearestNpc) nearestNpc = npcNear();
  if (nearestNpc) { openNpc(nearestNpc.key); return; }
  if (Math.hypot(S.pos.x, S.pos.z + 11.5) < 4.8) enterDungeon(S.floor || 1);
}

// --- 2차 전직 / 상점 ---
function jobSkills() { return S.job ? JOB_SKILLS[S.job] || [] : []; }

function openNpc(key) {
  if (key === 'eldrin') openEldrin();
  else if (key === 'luna') openLuna();
  else if (key === 'thorgan') openThorgan();
  else openQuest();
}

function openEldrin() {
  const job = S.job;
  const canJob = S.level >= JOB_LEVEL;
  const jobRow = f => `
    <div class="row" style="align-items:center;gap:8px">
      <div style="flex:1"><b style="color:${HERO_PAL[f][3]}">${JOB_INFO[f].name}</b>
      <div style="font-size:9px;color:#8d82b4">${JOB_INFO[f].desc}</div></div>
      <button class="btn ${job === f ? '' : 'gold'}" data-job="${f}" ${job === f ? 'disabled' : ''}>
        ${job === f ? '전직함' : '전직'}</button>
    </div>`;
  openModal(`
    <div class="mh"><h3>🧙 마법사 엘드린</h3><button class="x" id="mClose">✕</button></div>
    <p style="font-size:10px;color:#b9aee2;margin:0 0 10px">"탑의 흐름이 흔들리고 있네. 네 길을 정하게."</p>
    <div class="sec">2차 전직${canJob ? '' : ` — Lv.${JOB_LEVEL}부터 (현재 Lv.${S.level})`}</div>
    ${canJob ? JOB_DEFS.map(j => jobRow(j.id)).join('')
      : `<div class="row" style="justify-content:center;color:#8d82b4">레벨이 부족합니다</div>`}
    <div class="sec">직업 전용 마법</div>
    <div style="font-size:10px;color:#a89dcc;line-height:1.7">
      전직하면 <b>6·7·8</b> 키에 전용 마법 3종이 장착됩니다. 1~5 기본 마법은 그대로 쓸 수 있습니다.
    </div>
    <button class="btn" style="width:100%;margin-top:12px" id="mToDungeon">던전 입장 (${S.floor}F)</button>`);
  $('mClose').onclick = closeModal;
  $('mToDungeon').onclick = () => { closeModal(); enterDungeon(S.floor || 1); };
  $('modalBox').querySelectorAll('[data-job]').forEach(b => {
    b.onclick = () => chooseJob(b.dataset.job);
  });
}

function chooseJob(id) {
  if (!JOB_SKILLS[id]) return;
  S.job = id;
  S.cooldowns = {};
  updateHeroGear();
  buildSkillBar();
  sfx.level();
  flash(0.35, '#ffd36e');
  particles.spawn(S.pos.clone().setY(1.2), new THREE.Color(0xffd36e), 40, { speed: 8, up: 7, life: 1.3, size: 2 });
  addShake(0.25);
  toast(`2차 전직! ${JOB_INFO[id].name} — 6·7·8 전용 마법 장착`, 3600);
  syncHud();
  openEldrin();
}

function openLuna() {
  const potRow = p => `
    <div class="row" style="align-items:center">
      <div style="flex:1"><b>${p.name}</b>
        <div style="font-size:9px;color:#8d82b4">${p.heal ? (p.heal >= 999 ? 'HP 완전 회복' : `HP +${p.heal}`) : ''}${p.heal && p.mana ? ' · ' : ''}${p.mana ? (p.mana >= 999 ? 'MP 완전 회복' : `MP +${p.mana}`) : ''} · 보유 ${S.potions[p.id] || 0}</div></div>
      <button class="btn gold" data-potion="${p.id}" ${S.gold < p.cost ? 'disabled' : ''}>${p.cost} G</button>
    </div>`;
  openModal(`
    <div class="mh"><h3>⚗ 연금술사 루나 <span style="color:#ffcf6e;font-size:11px">${S.gold} G</span></h3><button class="x" id="mClose">✕</button></div>
    <p style="font-size:10px;color:#b9aee2;margin:0 0 10px">"물약은 미리 사 두는 게 좋아."</p>
    <div class="sec">물약 (Z: HP · X: MP)</div>
    ${POTIONS.map(potRow).join('')}
    <div class="sec">마법서</div>
    <div style="font-size:10px;color:#a89dcc;line-height:1.7">
      1~5 기본 마법은 언제나 사용할 수 있습니다.<br>
      2차 전직 마법은 엘드린에게서 배웁니다.
    </div>`);
  $('mClose').onclick = closeModal;
  $('modalBox').querySelectorAll('[data-potion]').forEach(b => {
    b.onclick = () => { buyPotion(b.dataset.potion); };
  });
}

function buyPotion(id) {
  const p = POTIONS.find(x => x.id === id);
  if (!p) return false;
  if (S.gold < p.cost) { toast('골드가 부족합니다', 1400); return false; }
  S.gold -= p.cost;
  S.potions[p.id] = (S.potions[p.id] || 0) + 1;
  sfx.potion(); syncHud();
  if ($('modal').classList.contains('show')) openLuna();
  return true;
}

// 물약 사용 (던전에서 Z / X)
function drinkPotion(kind) {
  if (S.mode !== 'playing') return;
  const id = kind === 'mp' ? 'mp' : 'hp';
  const p = POTIONS.find(x => x.id === id);
  if ((S.potions[id] || 0) <= 0) {
    const big = S.potions.full > 0;
    if (big) return drinkPotion('full');
    toast(id === 'hp' ? '생명 물약이 없습니다' : '마나 물약이 없습니다', 1200);
    return;
  }
  if (id === 'hp' && S.hp >= S.maxHp) { toast('HP가 가득 찼습니다', 900); return; }
  if (id === 'mp' && S.mp >= S.maxMp) { toast('MP가 가득 찼습니다', 900); return; }
  S.potions[id]--;
  if (id === 'hp') S.hp = Math.min(S.maxHp, S.hp + p.heal);
  else S.mp = Math.min(S.maxMp, S.mp + p.mana);
  sfx.potion();
  floatText(S.pos.clone().setY(2.2), id === 'hp' ? 'HP 회복' : 'MP 회복', p.color, 13);
  particles.spawn(S.pos.clone().setY(1), new THREE.Color(p.color), 12, { speed: 3, up: 3, life: 0.6, size: 1.3 });
  syncHud();
}

function openThorgan() {
  const slotRow = k => {
    const it = S.equip[k];
    const lv = S.enhance[k] || 0;
    const cost = 60 + lv * 55;
    return `<div class="row" style="align-items:center">
      <div style="flex:1"><b class="${it ? RARITY[it.rarity].css : ''}">${it ? it.name : SLOT_LABEL[k] + ' 없음'}</b>
        <div style="font-size:9px;color:#8d82b4">${it ? `${gearLine(it)} · 강화 +${lv}` : '장비를 먼저 장착하세요'}</div></div>
      <button class="btn gold" data-enh="${k}" ${!it || S.gold < cost ? 'disabled' : ''}>${cost} G</button>
    </div>`;
  };
  openModal(`
    <div class="mh"><h3>🔨 대장장이 토르간 <span style="color:#ffcf6e;font-size:11px">${S.gold} G</span></h3><button class="x" id="mClose">✕</button></div>
    <p style="font-size:10px;color:#b9aee2;margin:0 0 10px">"쇠는 두드릴수록 강해진다."</p>
    <div class="sec">장비 강화 (실패 없음 · 강화당 +6%)</div>
    ${['staff', 'robe', 'ring'].map(slotRow).join('')}
    <div style="font-size:9px;color:#8d82b4;margin-top:10px">강화는 그 장비를 착용 중일 때 적용됩니다.</div>`);
  $('mClose').onclick = closeModal;
  $('modalBox').querySelectorAll('[data-enh]').forEach(b => {
    b.onclick = () => {
      const k = b.dataset.enh;
      const lv = S.enhance[k] || 0;
      const cost = 60 + lv * 55;
      if (!S.equip[k] || S.gold < cost) return;
      S.gold -= cost; S.enhance[k] = lv + 1;
      recalcStats(true); updateHeroGear(); syncHud(); sfx.potion(); openThorgan();
    };
  });
}

function openQuest() {
  const reward = 30 + S.deepest * 22;
  const active = S.bounty > 0;
  openModal(`
    <div class="mh"><h3>🎯 현상금 카일라 <span style="color:#ffcf6e;font-size:11px">${S.gold} G</span></h3><button class="x" id="mClose">✕</button></div>
    <p style="font-size:10px;color:#b9aee2;margin:0 0 10px">"탑에 오르는 자에게는 상금이 따라붙지."</p>
    <div class="sec">현상금 의뢰</div>
    <div class="row"><span>최고 도달 층</span><b>${S.deepest}F</b></div>
    <div class="row"><span>보상</span><b style="color:#ffcf6e">${reward} G</b></div>
    <div style="font-size:10px;color:#a89dcc;line-height:1.7;margin:8px 0">
      ${active ? `의뢰 진행 중 — 적 ${S.bounty}마리 처치 후 자동 완수됩니다.` : '의뢰를 받으면 던전에서 적 처치 수가 기록됩니다.'}
    </div>
    <button class="btn gold" style="width:100%" id="mBounty" ${active ? 'disabled' : ''}>${active ? '의뢰 진행 중' : '의뢰 받기'}</button>`);
  $('mClose').onclick = closeModal;
  $('mBounty').onclick = () => {
    if (S.bounty > 0) return;
    S.bounty = Math.max(8, 5 + S.deepest);
    toast(`현상금 의뢰: 적 ${S.bounty}마리 처치`, 2600);
    closeModal();
  };
}

function checkBounty() {
  if (S.bounty > 0 && S.kills >= S.bounty) {
    const reward = 30 + S.deepest * 22;
    S.gold += reward; S.bounty = 0;
    toast(`현상금 완수! +${reward} G`, 2800);
    syncHud();
  }
}

// ---------------------------------------------------------------- run lifecycle
function saveRun() {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      floor: S.floor, level: S.level, xp: S.xp, gold: S.gold, spent: S.spent,
      equip: S.equip, inventory: S.inventory, statPoints: S.statPoints, runTime: S.runTime,
    }));
  } catch (e) {}
}
setInterval(() => { if (S.mode === 'playing' || S.mode === 'paused') saveRun(); }, 6000);

function startRun(fresh = true) {
  initAudio();
  if (fresh) {
    S.level = 1; S.xp = 0; S.xpNext = xpToNext(1); S.gold = 0; S.statPoints = 0;
    S.spent = { atk: 0, hp: 0, crit: 0 };
    S.equip = { staff: null, robe: null, ring: null };
    S.inventory = [];
    S.hp = 100; S.mp = 60;
    S.runTime = 0; S.kills = 0; S.cooldowns = {};
    S.job = null; S.enhance = { staff: 0, robe: 0, ring: 0 };
    S.potions = { hp: 2, mp: 2, full: 0 };
    S.deepest = 1; S.bounty = 0;
    S.floor = debugFloor || 1;
    recalcStats();
  }
  $('start').style.display = 'none';
  $('dead').classList.remove('show');
  $('modal').classList.remove('show');
  hero.rotation.set(0, 0, 0);
  S.mode = 'playing';
  camYaw = 0.6; camPitch = 0.72; camDist = camTargetDist = 13.5;
  S.camPos = null;
  fpPitch = -0.06;
  updateHeroGear();
  buildSkillBar();
  enterTown(false);
  const nearNpc = params.get('npc');
  if (nearNpc && townGroup) {
    const n = townGroup.userData.npcs.find(o => o.key === nearNpc);
    if (n) S.pos.set(n.pos.x, 0, n.pos.z + 2.1);
  }
  const lvParam = parseInt(params.get('level') || '0', 10);
  if (lvParam > 1) {
    S.level = clamp(lvParam, 1, 99);
    S.xp = 0; S.xpNext = xpToNext(S.level);
    S.statPoints += (S.level - 1) * 3;
    recalcStats(true);
    updateHeroGear();
    syncHud();
  }
  if (params.has('job')) {
    const j = params.get('job');
    if (JOB_SKILLS[j]) { S.job = j; updgradeAfterJob(); }
  }
  if (params.has('talk')) {
    const t = params.get('talk');
    setTimeout(() => openNpc(t === '1' ? (nearNpc?.key || 'eldrin') : t), 220);
  }
  toast('아케인 마을 — NPC에게 다가가 F로 대화 · 탑 입구로 가면 던전', 4000);
  syncHud();
}

function updgradeAfterJob() {
  updateHeroGear();
  buildSkillBar();
}

function restart() {
  S.mode = 'playing';
  $('dead').classList.remove('show');
  hero.rotation.set(0, 0, 0); hero.position.y = 0;
  startRun(true);
}

$('bStart').onclick = () => startRun(true);
$('bRetry').onclick = () => restart();
addEventListener('resize', onResize);
function onResize() {
  const size = resizePixelCanvas(renderer, innerWidth, innerHeight);
  camera.aspect = size.w / size.h;
  camera.updateProjectionMatrix();
}
onResize();

// ---------------------------------------------------------------- main loop
let last = performance.now();
let acc = 0;
let mmT = 0;
let fpsFrames = 0, fpsT = performance.now();

// ?floor=N starts on a given floor (handy for checking bosses) · ?fps shows a frame counter
const params = new URLSearchParams(location.search);
const debugFloor = clamp(parseInt(params.get('floor') || '1', 10) || 1, 1, 60);
const debugGod = params.has('god');
const debugAuto = params.has('auto');
if (debugGod) S.debugGod = true;
if (params.has('fps')) {
  const el = document.createElement('div');
  el.id = 'fps';
  el.style.cssText = 'position:fixed;left:50%;bottom:4px;transform:translateX(-50%);font:10px monospace;color:#9d94c4;z-index:20';
  document.body.appendChild(el);
}

function loop(now) {
  requestAnimationFrame(loop);
  const raw = (now - last) / 1000;
  last = now;
  // fixed 60Hz logic steps so slow render devices still play at the right speed
  acc += Math.min(raw, 0.25);
  const STEP = 1 / 60;
  let steps = 0;
  while (acc >= STEP && steps < 5) {
    acc -= STEP; steps++;
    if (S.mode === 'playing' || S.mode === 'title' || S.mode === 'dead') tick(STEP);
  }
  if (steps === 5) acc = 0;
  if (S.mode === 'paused') { renderer.render(scene, camera); }
  const T = now / 1000;
  $('danger').style.boxShadow = S.mode === 'playing' && S.hp / S.maxHp < 0.3 && S.hp > 0
    ? `inset 0 0 ${70 + Math.sin(T * 5) * 30}px rgba(255,30,50,${0.35 - S.hp / S.maxHp * 0.4})` : 'inset 0 0 0 rgba(0,0,0,0)';
  renderer.render(scene, camera);
  if (S.mode === 'playing' && !S.boss) $('boss').classList.remove('show');
  fpsFrames++;
  if (now - fpsT > 1000) {
    const fps = Math.round(fpsFrames * 1000 / (now - fpsT));
    const el = document.getElementById('fps');
    if (el) el.textContent = fps + ' FPS · ' + enemies.length + ' 적 · ' + S.mode;
    fpsFrames = 0; fpsT = now;
  }
}

function tick(dt) {
  const T = performance.now() / 1000;
  if (S.hitstop > 0) { S.hitstop -= dt; dt *= 0.15; }
  animateRoom(getRoom(), T, dt);
  if (S.mode === 'playing') {
    updatePlayer(dt);
    if (S.zone === 'town') {
      updateTown(dt);
      animateTown(townGroup, camera, T, dt);
      updateCamera(dt);
      particles.update(dt);
      tele.update(dt);
    } else {
      updateEnemies(dt);
      updateProjectiles(dt);
      updatePickups(dt);
      updateSpikes(dt);
      updateZones(dt);
      updateFloorLogic(dt);
      updateCamera(dt);
      particles.update(dt);
      tele.update(dt);
    }
  } else {
    if (view === 'third') camYaw += dt * 0.08;
    updateCamera(dt);
    particles.update(dt);
  }
  camDist = lerp(camDist, camTargetDist, 1 - Math.pow(0.0005, dt));
  mmT -= dt;
  if (mmT <= 0) { drawMinimap(); mmT = 0.1; }
}

// boot
buildRoom(scene, THEMES[0], 1);
recalcStats();
S.hp = S.maxHp; S.mp = S.maxMp;
syncHud();
camera.position.set(10, 12, 16);
hero.position.set(0, 0, 6);
hero.rotation.y = Math.PI;
// apply saved/default view once everything exists
setView(params.get('view') === 'third' ? 'third' : view, true);
if (view === 'third') hero.visible = true;
requestAnimationFrame(loop);

// expose a couple of helpers for the modal close button
window.__closeModal = closeModal;

// test hooks (only reachable from this page's own console/automation)
window.__arcane = { S, enemies };

// ---- 자동 업데이트: 새 버전이 배포되면 안전할 때(타이틀/마을/사망) 새로고침한다 ----
// 3D는 저장이 없어서 던전 도중엔 새로고침하지 않는다. 버전은 index.html의 window.AT3D_VER.
(function autoUpdate3D(){
  if(!/^https?:$/.test(location.protocol)) return;
  const cur = +window.AT3D_VER || 0;
  let pending = false;
  const safe = () => S.mode==='title' || S.mode==='dead' || (S.mode==='playing' && S.zone==='town');
  const check = () => fetch(location.pathname + '?v=' + Date.now(), { cache:'no-store' })
    .then(r => r.ok ? r.text() : null).then(t => {
      if(!t) return; const m = /AT3D_VER\s*=\s*(\d+)/.exec(t);
      if(m && +m[1] > cur && !pending){ pending = true; try{ toast('새 버전이 나왔어요 — 마을/타이틀에서 자동 새로고침', 4000); }catch(e){} }
    }).catch(()=>{});
  check();
  setInterval(check, 90000);
  setInterval(() => { if(pending && safe()) location.reload(); }, 3000);
})();

// ---------------------------------------------------------------- self test
// ?selftest runs headless logic checks and paints the result into the page so
// the run can be verified from a screenshot.
if (params.has('play') && !params.has('selftest')) {
  // automation shortcut: jump straight into a floor
  $('start').style.display = 'none'; // no title flash while the debug run boots
  const bootPlay = () => {
    try {
      startRun(true);
      if (params.has('floor')) enterDungeon(debugFloor || 1);
    } catch (err) {
      console.error('[play]', err);
      const box = document.getElementById('bootErr');
      if (box) { box.style.display = 'block'; box.textContent = 'PLAY FAIL: ' + ((err && err.stack) || err); }
    }
    if (params.has('cast')) {
      const list = (params.get('cast') || '').split(',').filter(Boolean);
      list.forEach((n, k) => {
        setTimeout(() => { try { castJobSkill(+n - 6); } catch {} }, 400 + k * 700);
      });
    }
  };
  setTimeout(bootPlay, 0);
  // belt and braces: if the first attempt was swallowed, try once more
  setTimeout(() => { if (S.mode === 'title') bootPlay(); }, 400);
}
if (params.has('selftest')) {
  const out = [];
  const wait = () => new Promise(r => setTimeout(r, 0));
  const stepSim = (sec, extra) => {
    const n = Math.round(sec * 60);
    for (let i = 0; i < n; i++) {
      if (extra) extra();
      tick(1 / 60);
    }
  };
  (async () => {
    const ok = (name, pass, info = '') => out.push(`${pass ? 'PASS' : 'FAIL'} ${name}${info ? ' — ' + info : ''}`);
    try {
      startRun(true);
      stepSim(0.1);
      ok('start in town', S.zone === 'town' && S.mode === 'playing', 'zone ' + S.zone);
      ok('town has 4 npcs', townGroup && townGroup.userData.npcs.length === 4, townGroup ? townGroup.userData.npcs.map(n => n.key).join(',') : 'no town');

      // talk to each npc
      S.pos.set(-5.5, 0, -2.4);
      stepSim(0.1);
      ok('npc interaction found', !!npcNear() && npcNear().key === 'eldrin', npcNear() ? npcNear().key : 'none');
      openNpc('eldrin');
      ok('eldrin shop opens', $('modal').classList.contains('show'));
      closeModal();
      openNpc('luna'); ok('luna shop opens', $('modal').classList.contains('show')); closeModal();
      openNpc('thorgan'); ok('thorgan shop opens', $('modal').classList.contains('show')); closeModal();
      openNpc('quest'); ok('quest shop opens', $('modal').classList.contains('show')); closeModal();

      // 2nd job unlock level
      S.level = JOB_LEVEL - 1; recalcStats();
      openEldrin();
      ok('job locked below Lv.10', !$('modalBox').querySelector('[data-job]'));
      closeModal();
      S.level = JOB_LEVEL; recalcStats();
      openEldrin();
      const jobBtns = $('modalBox').querySelectorAll('[data-job]');
      ok('job unlock at Lv.10', jobBtns.length === 8, jobBtns.length + ' jobs');
      closeModal();
      chooseJob('fire');
      ok('job applied + skills equip', S.job === 'fire' && jobSkills().length === 3, S.job + ' ' + jobSkills().map(s => s.name).join('/'));
      ok('skill bar has 8 slots', $('skills').querySelectorAll('.skill').length === 9, $('skills').querySelectorAll('.skill').length + ' buttons');

      // potion shop
      closeModal();
      S.gold = 500; openLuna();
      const hpPotionsBefore = S.potions.hp;
      $('modalBox').querySelector('[data-potion="hp"]').click();
      ok('buy potion', S.potions.hp === hpPotionsBefore + 1 && S.gold === 460, 'hp potions ' + S.potions.hp + ' gold ' + S.gold);
      closeModal();

      // potion drink
      S.hp = Math.max(1, S.maxHp - 60);
      const beforeDrink = S.hp, potBefore = S.potions.hp;
      drinkPotion('hp');
      ok('drink hp potion', S.hp > beforeDrink && S.potions.hp === potBefore - 1, `${Math.round(beforeDrink)} -> ${Math.round(S.hp)} · 남은 ${S.potions.hp}`);

      // enhance
      S.equip.staff = makeItem(1, 1, 'staff'); recalcStats();
      const atk0 = S.atk; S.gold = 500; openThorgan();
      $('modalBox').querySelector('[data-enh="staff"]').click();
      ok('gear enhancement raises atk', S.atk > atk0, atk0.toFixed(1) + ' -> ' + S.atk.toFixed(1));
      closeModal();

      // dungeon entry from town
      enterDungeon(debugFloor || 1);
      stepSim(0.2);
      ok('enter dungeon', S.zone === 'dungeon' && enemies.length > 0, S.zone + ' ' + enemies.length + ' enemies');
      ok('start floor', S.floor === debugFloor, 'floor ' + S.floor + ' mode ' + S.mode);

      // job skill casts
      S.mp = S.maxMp; S.cooldowns = {};
      castJobSkill(0); stepSim(0.6);
      ok('job skill 1 casts', (S.cooldowns.jfNova || 0) > 0);
      S.mp = S.maxMp; S.cooldowns = {};
      castJobSkill(1); stepSim(0.4);
      ok('job skill 2 casts', (S.cooldowns.jfMeteor || 0) > 0);
      S.mp = S.maxMp; S.cooldowns = {};
      castJobSkill(2); stepSim(0.3);
      ok('job skill 3 casts', (S.cooldowns.jfPhoenix || 0) > 0);

      // basic attack + skills
      S.pos.set(0, 0, 6);
      // 앞선 직업 마법에 이미 죽은 몬스터가 있을 수 있으므로 살아 있는 개체를 고른다
      let near = enemies.find(e => e && !e.dead);
      if (!near) { spawnRandomEnemy(); near = enemies[enemies.length - 1]; }
      near.g.position.set(0, 0, 3);
      S.aim = Math.atan2(near.g.position.x - S.pos.x, near.g.position.z - S.pos.z);
      S.autoAim = true;
      S.attackCd = 0;
      const hp0 = near.hp;
      basicAttack();
      stepSim(0.4);
      ok('magic arrow damages', near.hp < hp0, `hp ${hp0} -> ${Math.round(near.hp)}`);

      S.cooldowns = {}; S.mp = S.maxMp;
      castSkill(0); stepSim(0.6);
      const fireUsed = S.cooldowns.fire > 0;
      ok('fire skill casts', fireUsed);
      S.cooldowns = {}; S.mp = S.maxMp;
      const before2 = enemies.reduce((a, e) => a + e.hp, 0);
      castSkill(1); stepSim(0.5);
      ok('ice skill casts', (S.cooldowns.ice || 0) > 0);
      S.cooldowns = {}; S.mp = S.maxMp;
      castSkill(2); stepSim(0.3);
      ok('bolt skill casts', (S.cooldowns.bolt || 0) > 0);
      S.cooldowns = {}; S.mp = S.maxMp;
      castSkill(3); stepSim(0.5);
      ok('earth skill casts', (S.cooldowns.earth || 0) > 0);
      S.hp = S.maxHp * 0.5; S.cooldowns = {}; S.mp = S.maxMp;
      const hpBefore = S.hp;
      castSkill(4); stepSim(0.2);
      ok('heal restores hp', S.hp > hpBefore, `${Math.round(hpBefore)} -> ${Math.round(S.hp)}`);

      // teleport moves the player
      const px = S.teleCd = 0; const before = S.pos.clone();
      teleport(); stepSim(0.05);
      ok('teleport moves', S.pos.distanceTo(before) > 3, 'moved ' + S.pos.distanceTo(before).toFixed(1));

      // level up from xp
      const lvl0 = S.level, pts0 = S.statPoints;
      gainXp(S.xpNext + 1); stepSim(0.05);
      ok('level up grants points', S.level > lvl0 && S.statPoints > pts0, `Lv${lvl0}->${S.level} pts ${pts0}->${S.statPoints}`);

      // gear drop + auto pickup + equip
      const inv0 = S.inventory.length;
      dropGear(S.pos.clone());
      stepSim(0.2);
      const gearInBag = S.inventory.length > inv0;
      ok('gear drops and is collected', gearInBag, `bag ${inv0} -> ${S.inventory.length}`);
      const it = S.inventory[S.inventory.length - 1];
      if (it) {
        equipItem(it);
        ok('equip applies stats', S.equip[it.slot] === it, `${it.name} · atk ${Math.round(S.atk)}`);
        closeModal();
      } else ok('equip applies stats', false, 'no inventory item');

      // enemy death -> kill count, xp
      const victim = enemies[0];
      if (victim) {
        const k0 = S.kills;
        damageEnemy(victim, 99999, '#fff', false, 0, null);
        stepSim(0.05);
        ok('enemy dies and counts', S.kills > k0);
      }

      // boss floor
      buildFloor(5);
      stepSim(0.1);
      ok('boss spawns on floor 5', !!S.boss, S.boss ? S.boss.name : 'none');
      if (S.boss) {
        S.hp = S.maxHp;
        const b0 = S.boss.hp;
        S.pos.set(0, 0, 0);
        S.boss.g.position.set(0, 0, -3);
        damageEnemy(S.boss, 40, '#fff', false, 0, null);
        ok('boss takes damage', S.boss.hp < b0, `${b0} -> ${Math.round(S.boss.hp)}`);
        S.debugGod = true;
        // 한 번에 한 패턴만 — 12초 동안 장판이 등장하고, 동시에 겹치는 수가 과하지 않은지 확인
        let maxTele = 0, sawTele = false;
        for (let i = 0; i < 60 * 12; i++) {
          tick(1 / 60);
          const n = tele.pool.filter(t => t.active).length;
          if (n > 0) sawTele = true;
          if (n > maxTele) maxTele = n;
        }
        ok('boss attacks telegraph', sawTele, 'max active telegraphs ' + maxTele);
        ok('boss patterns do not overlap', maxTele <= 8, 'max active telegraphs ' + maxTele);
        damageEnemy(S.boss, 999999, '#fff', false, 0, null);
        stepSim(0.1);
        ok('boss dies -> portal', !S.boss && roomPortal.visible);
        S.pos.set(0, 0, 0);
        stepSim(0.2);
        ok('portal advances floor', S.floor >= 5, 'floor ' + S.floor);
      }

      // floor loop: kill quota opens portal
      buildFloor(2);
      stepSim(0.1);
      S.debugGod = true;
      let guard = 0;
      while (S.floor === 2 && guard++ < 600) {
        if (S.boss) { damageEnemy(S.boss, 999999, '#fff', false, 0, null); }
        else {
          for (const e of [...enemies]) damageEnemy(e, 999999, '#fff', false, 0, null);
        }
        S.pos.set(0, 0, 0);
        stepSim(0.1);
      }
      ok('floor clears and advances', S.floor === 3, 'guard ' + guard + ' floor ' + S.floor);

      // death path
      S.debugGod = false; S.mode = 'playing'; S.boss = null;
      S.hp = 1; S.invuln = 0;
      hurtPlayer(999);
      ok('player death ends run', S.mode === 'dead');
    } catch (e) {
      out.push('ERROR ' + e.message + ' | ' + String(e.stack).split('\n')[1]);
    }
    const fails = out.filter(l => !l.startsWith('PASS')).length;
    const div = document.createElement('div');
    div.style.cssText = 'position:fixed;left:0;top:0;right:0;bottom:0;background:#08060f;color:#d9d2ff;' +
      'font:12px/1.6 monospace;padding:16px;overflow:auto;z-index:9999;white-space:pre-wrap';
    div.id = 'selfTestOut';
    const head = `SELF TEST — ${out.filter(l => l.startsWith('PASS')).length}/${out.length} passed`;
    div.textContent = head + '\n\n' + out.join('\n');
    div.style.color = fails ? '#ffb3c0' : '#b6ffcf';
    document.body.appendChild(div);
    S.mode = 'dead';
    document.title = fails ? 'SELFTEST FAIL' : 'SELFTEST PASS';
  })();
}


