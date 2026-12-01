// ARCANE TOWER 3D — single-run action RPG.
import * as THREE from '../vendor/three/three.module.js';
import {
  RARITY, SLOT_LABEL, THEMES, SKILLS, ENEMY_DEFS, BOSS_NAMES,
  JOB_SKILLS, JOB_INFO, JOB_LEVEL, POTIONS,
  xpToNext, makeItem, rollRarity, rollSlot, ICON_PATHS,
  ELEMENTS, ELEMENT_BY_ID, elementSlots, START_SKILL,
  CIRC_LVL, CIRC_MAST, CIRC_TITLE, CIRC_SLOTS, CIRC_PASS, CIRC_AWAKE,
  circleDmgMul, circleMpBonus,
  MAX_UP, enhRate, enhDrop, destroyRate, enhCost, sellPrice, MYTH_RATE,
  POT_GRADES, POT_COLORS, POT_OPTIONS, potGrade, potBounds, rollPotential, ensurePotentials,
  UNDERDEEP_ROOMS, DEEP_MAX, DEEP_REWARD, DEEP_TRADE_ROOM, UNIQUE_RATE,
  DEEP_ENEMY_DEFS, DEEP_BOSS_DEFS, deepWaveCount,
  RAID_DB, DEBUFFS,
} from './data.js';
import { buildTown, animateTown, TOWN_R } from './town.js';
import { JOB_DEFS, HERO_PAL } from './pixels.js';
import { initAudio, sfx, toggleAudio, isAudioOn } from './audio.js';
import {
  Session, loadStoredAuth, loggedIn, login, register, reload, logout, clearAuth,
  NICK_RE, pwOk, api, charId, applySave, pushSave, markDirty, isDead, revive, cloud,
} from './account.js';
import * as MULTI from './multi.js';
import * as DUEL from './duel.js';
import * as SPELLFX from './spellfx.js';
import {
  SPELLS, SPELL_BY_ID, SLOT_MAX, SLOT_KEYS, KIND_N, craftCost, enhCost as spellEnhCost,
  spellMpOf, spellCanUse, spellCircleOk, spellTabElements, spellDmg,
  spellIcon, spellColor, startSpellFor,
} from './spells.js';
import {
  IS_MOBILE, makeRenderer, createPlayer, createEnemyMesh, updateModels, heroAnim, createBossMesh, createDeepBossMesh, buildRoom, getRoom,
  animateRoom, Particles, Telegraphs, ImpactFX, createProjMesh, createPickupMesh, disposeObject, glowSprite, basic, mat,
  resizePixelCanvas, faceCamera, tintHero, ROOM_OBSTACLES, skyGradient,
} from './art.js';
import { releaseModel } from './models.js';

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
  const orbGlow = glowSprite(0xa678ff, 0.16); orbGlow.position.y = 0.99; orbGlow.material.opacity = 0.45; staff.add(orbGlow);
  const tip = new THREE.PointLight(0xa678ff, 3, 5, 2); tip.position.y = 0.99; staff.add(tip);

  const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.1, 0.44, 6), mat(0x3a2f78));
  sleeve.position.set(0.02, -0.18, 0.02); sleeve.rotation.z = 0.1; staff.add(sleeve);
  const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.082, 0.022, 5, 8), mat(0xa678ff, { emissive: 0x2a0d55, emissiveIntensity: 0.5 }));
  cuff.rotation.x = Math.PI / 2; cuff.position.y = 0.04; staff.add(cuff);

  staff.position.set(0.82, -0.86, -0.95);
  staff.rotation.set(-0.24, -0.44, 0.68);
  staff.scale.setScalar(0.8);
  fpHand.add(staff);
  fpHand.userData = { orb, orbGlow, tip, staff };
  camera.add(fpHand);
  scene.add(camera);
}
const particles = new Particles(scene);
const tele = new Telegraphs(scene);
const impacts = new ImpactFX(scene, 26);

// ---------------------------------------------------------------- state
const S = {
  mode: 'title', // title | playing | paused | dead
  zone: 'town', // town | dungeon
  floor: 1, gold: 0, kills: 0, killGoal: 9, runTime: 0,
  level: 1, xp: 0, xpNext: xpToNext(1),
  hp: 100, maxHp: 100, mp: 60, maxMp: 60,
  atk: 10, crit: 5, statPoints: 0,
  job: null,
  // 2D와 같은 서클·속성 규칙 (서버 저장 형식과 맞춘다)
  circle: 1, mast: 0, aff: ['ice'], grim: { arrow: 1 }, slots: [],
  potions: { hp: 0, mp: 0, full: 0 },
  // 2D 상점 재화 — 정수·광석·잠재 스크롤·초기화권·파괴 방지권
  ess: 0, ore: 0, potScroll: 0, epotScroll: 0, statReset: 0, prot: 0, useProt: true,
  deepest: 1, bounty: 0,
  // 지하 던전 — 방 단위 진행 (2D UNDERDEEP_ROOMS)
  underdeepBestRoom: 0, room: 0, deepCleared: false,
  spent: { atk: 0, hp: 0, crit: 0 },
  db: {}, dbT: {}, dbTickT: 0,
  equip: { staff: null, robe: null, ring: null },
  inventory: [],
  pos: new THREE.Vector3(0, 0, 6),
  vel: new THREE.Vector3(),
  facing: 0, aim: 0,
  attackCd: 0, teleCd: 0, dashT: 0, invuln: 0, castT: 0,
  cooldowns: {}, autoAim: false, boss: null, wave: 0,
  transition: 0, transitionMsg: '', portal: false,
  shake: 0, hitstop: 0, slowmo: 0,
  regenT: 0, walkT: 0,
  moveInput: new THREE.Vector2(), aimInput: new THREE.Vector2(),
  touchAim: new THREE.Vector2(), hasTouchAim: false,
};

const eqBonus = () => {
  let atk = 0, hp = 0, mp = 0, crit = 0, critD = 0, basic = 0, powPct = 0, hpPct = 0, def = 0;
  for (const k of ['staff', 'robe', 'ring']) {
    const it = S.equip[k]; if (!it) continue;
    // 강화: 2D와 같이 +1당 +6% (강화 수치는 장비 자체에 붙는다)
    const up = 1 + (it.up || 0) * 0.06;
    atk += (it.atk || 0) * up; hp += (it.hp || 0) * up;
    mp += (it.mp || 0) * up; crit += (it.crit || 0);
    // 잠재능력(윗잠·아랫잠) — 3줄씩 두 벌
    for (const p of [it.pot, it.epot]) {
      if (!p || !p.lines) continue;
      for (const l of p.lines) {
        const v = l.v || 0;
        if (l.k === 'pow') powPct += v;
        else if (l.k === 'hp') hpPct += v;
        else if (l.k === 'crit') crit += v;
        else if (l.k === 'critD') critD += v;
        else if (l.k === 'basic') basic += v;
        else if (l.k === 'def') def += v;
      }
    }
  }
  return { atk, hp, mp, crit, critD, basic, powPct, hpPct, def };
};
function recalcStats(keepRatio = false) {
  const b = eqBonus();
  const oldHp = S.maxHp, oldMp = S.maxMp;
  const c = clamp(S.circle || 1, 1, 9);
  // 서클 보너스 (2D와 같은 규칙)
  S.circMul = circleDmgMul(c);                 // 서클당 마법 피해 +12%
  S.cdMul = c >= 9 ? 0.85 : 1;                 // 9서클: 쿨타임 -15%
  S.mpCostMul = c >= 4 ? 0.85 : 1;             // 4서클: 낮은 서클 마법 마나 -15%
  S.mpRegenMul = c >= 8 ? 2 : 1;               // 8서클: 마나 재생 2배
  S.hpMul = c >= 7 ? 1.3 : 1;                  // 7서클: 최대 생명력 +30%
  // 잠재능력의 마력·HP% 반영
  const powM = 1 + (b.powPct || 0) / 100, hpM = 1 + (b.hpPct || 0) / 100;
  S.critD = 1.6 + (b.critD || 0) / 100;        // 치명타 피해 배율
  S.basicMul = 1 + (b.basic || 0) / 100;       // 기본 공격력
  S.defPct = b.def || 0;                       // 받는 피해 감소(%)
  S.maxHp = Math.round((100 + S.spent.hp * 18 + S.level * 6 + b.hp) * S.hpMul * hpM);
  // 2D는 9서클·Lv.120부터 전직하므로 최대 마나가 수백이다.
  // 우리는 Lv.10에 전직하므로, 전직 직후 받는 10서클 마법(마나 127~223)을 쓸 수 있게 잡는다.
  S.maxMp = Math.round(60 + S.spent.atk * 2 + S.level * 14 + c * 45 + b.mp);
  S.atk = (9 + S.level * 1.4 + S.spent.atk * 2.2 + b.atk) * S.circMul * powM;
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

// 마우스 고정을 푸는 유일한 통로 — 창이 뜨거나, 층이 바뀌거나, 죽으면 반드시 부른다.
// (한번 잠기면 다음 층으로 못 넘어가던 문제의 원인)
let lockPausedUntil = 0;
function releasePointerLock() {
  lockPausedUntil = performance.now() + 250;
  if (document.pointerLockElement === canvas) document.exitPointerLock?.();
  fireHeld = false;
  rotating = false;
}

// ---------------------------------------------------------------- view mode
// 'first' = 마법사 눈으로 보는 1인칭, 'third' = 쿼터뷰
let view = 'first';
let fpPitch = -0.06;
let fpH = 0; // cast animation 0..1
try { if (localStorage.getItem('arcane3d.view') === 'third') view = 'third'; } catch {}
// 화면 확인용: ?view=third 로 바로 쿼터뷰를 연다
if (new URLSearchParams(location.search).get('view') === 'third') view = 'third';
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
    if (e.code === 'Escape') { releasePointerLock(); }
    if (e.code === 'Space' && S.zone === 'dungeon') { e.preventDefault(); teleport(); }
    if (/^Digit[1-8]$/.test(e.code)) {
      castSlot(+e.code.slice(5) - 1);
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
    if (e.code === 'Enter' && S.zone === 'town' && !$('modal').classList.contains('show')) { e.preventDefault(); MULTI.chatOpen(); }
    if (e.code === 'KeyP' && S.zone === 'town') MULTI.openSocial();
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
addEventListener('blur', () => { keys.clear(); fireHeld = false; shiftHeld = false; S.touchFire = false; });

canvas.addEventListener('contextmenu', e => e.preventDefault());
canvas.addEventListener('pointerdown', e => {
  if (S.mode !== 'playing') return;
  if (e.button === 0) {
    if (e.pointerType === 'touch') return;
    // 클릭 한 번 = 한 발 (누르고 있어도 계속 쏘지 않는다)
    if (document.pointerLockElement === canvas || view !== 'first') {
      if (S.zone === 'duel') DUEL.shoot();
      else if (S.zone === 'dungeon' || S.zone === 'underdeep') { aimFromPointer(); basicAttack(true); }
    }
    // first person: grab the mouse so moving it turns the view (FPS style)
    if (view === 'first' && document.pointerLockElement !== canvas && performance.now() > lockPausedUntil) {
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
  if (view === 'third' && !rotating && (Math.abs(e.movementX) + Math.abs(e.movementY) > 2)) S.manualAimAt = performance.now();
  if (document.pointerLockElement === canvas) {
    // pointer lock: relative mouse motion turns the body
    // 브라우저가 가끔 보내는 비정상 큰 이동값(화면 휙 돌아감)은 버린다
    if (Math.abs(e.movementX) > 120 || Math.abs(e.movementY) > 120) return;
    S.aim -= e.movementX * 0.0022;
    fpPitch = clamp(fpPitch - e.movementY * 0.0019, -0.75, 0.72);
    if (e.movementX || e.movementY) S.manualAimAt = performance.now();
    return;
  }
  if (rotating) {
    const dx = e.clientX - lastPtr.x, dy = e.clientY - lastPtr.y;
    lastPtr = { x: e.clientX, y: e.clientY };
    if (view === 'first') {
      S.aim -= dx * 0.006;
      fpPitch = clamp(fpPitch - dy * 0.004, -0.75, 0.72);
      S.manualAimAt = performance.now();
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
  if (!el) return; // 요소가 없어도 부팅이 멈추지 않게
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

// 오른쪽 공격 버튼 — 누르고 있는 동안 바라보는 방향으로 계속 공격한다.
// 누른 채로 손가락을 끌면 화면(시선)이 그쪽으로 돈다.
if ($('mAtk')) {
  const pad = $('mAtk');
  let id = null, lx = 0, ly = 0;
  pad.addEventListener('pointerdown', e => {
    if (S.mode !== 'playing') return;
    id = e.pointerId; lx = e.clientX; ly = e.clientY;
    pad.setPointerCapture?.(id);
    S.touchFire = true;
    if (view !== 'first') S.aim = Math.atan2(-Math.sin(camYaw), -Math.cos(camYaw));
    if (S.zone === 'duel') DUEL.shoot();
    else if (S.zone === 'dungeon' || S.zone === 'underdeep') basicAttack(true);
    e.preventDefault();
  });
  pad.addEventListener('pointermove', e => {
    if (e.pointerId !== id) return;
    const dx = e.clientX - lx, dy = e.clientY - ly;
    lx = e.clientX; ly = e.clientY;
    if (Math.abs(dx) > 80 || Math.abs(dy) > 80) return;
    if (view === 'first') {
      S.aim -= dx * 0.005;
      fpPitch = clamp(fpPitch - dy * 0.0036, -0.75, 0.72);
    } else {
      camYaw -= dx * 0.007;
      camPitch = clamp(camPitch + dy * 0.005, 0.16, 1.15);
      S.aim = Math.atan2(-Math.sin(camYaw), -Math.cos(camYaw));
    }
    e.preventDefault();
  });
  const end = e => {
    if (e.pointerId !== id) return;
    id = null;
    S.touchFire = false;
  };
  pad.addEventListener('pointerup', end);
  pad.addEventListener('pointercancel', end);
}

// F 대신 쓰는 상호작용 버튼 (NPC 대화 · 포탈 · 상자)
$('mAct')?.addEventListener('pointerdown', e => { e.preventDefault(); townInteract(); });

// camera rotate by dragging the canvas on touch
let camTouch = null;
canvas.addEventListener('pointerdown', e => {
  if (e.pointerType === 'touch' && S.mode === 'playing') camTouch = { id: e.pointerId, x: e.clientX, y: e.clientY };
});
canvas.addEventListener('pointermove', e => {
  if (e.pointerType !== 'touch' || !camTouch || camTouch.id !== e.pointerId) return;
  let dx = e.clientX - camTouch.x, dy = e.clientY - camTouch.y;
  camTouch.x = e.clientX; camTouch.y = e.clientY;
  if (Math.abs(dx) > 80 || Math.abs(dy) > 80) return; // 손가락 튐 무시
  if (view === 'first') {
    S.aim -= dx * 0.005;
    fpPitch = clamp(fpPitch - dy * 0.0036, -0.75, 0.72);
    S.manualAimAt = performance.now();
  } else {
    camYaw -= dx * 0.007;
    camPitch = clamp(camPitch + dy * 0.005, 0.16, 1.15);
  }
});
canvas.addEventListener('pointerup', e => { if (camTouch?.id === e.pointerId) camTouch = null; });

// 스킬바 — 2D처럼 "슬롯 1~8에 장착한 마법서"를 그대로 보여 준다
function buildSkillBar() {
  const bar = $('skills');
  bar.innerHTML = '';
  const slots = S.slots || [];
  for (let i = 0; i < SLOT_MAX; i++) {
    const id = slots[i];
    const sp = id ? SPELL_BY_ID[id] : null;
    const learned = sp && (S.grim || {})[id];
    if (sp && learned) {
      const b = document.createElement('button');
      b.className = 'skill' + ((sp.o && sp.o.job) ? ' job' : '');
      b.dataset.skill = sp.id;
      b.innerHTML = `<span class="k">${SLOT_KEYS[i]}</span><span class="ic">${skillIcon(spellIcon(sp))}</span>
        <span class="c">${spellMpOf(sp, S.circle)}</span><span class="cd"></span><span class="cdn"></span>`;
      b.style.color = spellColor(sp);
      b.title = `${sp.n} · ${KIND_N[sp.k]} · 마나 ${spellMpOf(sp, S.circle)} · 쿨 ${sp.cd}초`;
      b.onclick = () => castSlot(i);
      bar.appendChild(b);
    } else {
      const b = document.createElement('button');
      b.className = 'skill empty';
      b.innerHTML = `<span class="k">${SLOT_KEYS[i]}</span><span class="ic" style="opacity:.25">${skillIcon('staff')}</span>`;
      b.title = '빈 슬롯 — 루나의 마법서에서 장착';
      b.onclick = () => toast('루나의 마법서에서 배운 마법을 장착하세요', 1600);
      bar.appendChild(b);
    }
  }
  // basic attack button on touch
  const b = document.createElement('button');
  b.className = 'skill pass'; b.innerHTML = `<span class="ic">${skillIcon('bolt')}</span>`;
  b.title = '기본 공격';
  b.onclick = () => castSkill(-1);
  bar.appendChild(b);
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
// 모바일 — 슬롯 1~8에 장착한 마법을 보여 주고 누르면 시전한다
for (let i = 0; i < SLOT_MAX; i++) {
  bind('mSlot' + (i + 1), () => castSlot(i));
}
function syncMobileSlots() {
  for (let i = 0; i < SLOT_MAX; i++) {
    const b = $('mSlot' + (i + 1));
    if (!b) continue;
    const id = (S.slots || [])[i];
    const sp = id ? SPELL_BY_ID[id] : null;
    const ok = sp && (S.grim || {})[id];
    b.textContent = ok ? shortName(sp.n) : String(i + 1);
    b.style.opacity = ok ? 1 : 0.45;
    b.style.borderColor = ok ? spellColor(sp) : '#8d9be0';
    b.style.color = ok ? spellColor(sp) : '#c9d2ff';
  }
}
// 버튼 폭이 좁아 이름을 두 글자 안팎으로 줄인다
function shortName(n) { return n.replace(/\s+/g, '').slice(0, 3); }

// 공격 패드의 pointerdown/up은 위에서 조준 스틱과 함께 처리한다 (mAtk 블록은 그쪽에 있음)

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
    if (slot.g) { scene.remove(slot.g); releaseModel(slot.g); }
    slot.g = createEnemyMesh(type); slot.type = type; scene.add(slot.g);
  }
  return slot;
}

function spawnEnemy(type, x, z, elite = false) {
  const deep = !!DEEP_ENEMY_DEFS[type];
  const def = deep ? DEEP_ENEMY_DEFS[type] : ENEMY_DEFS[type];
  const slot = enemyInPool(type);
  slot.live = true; slot.g.visible = true;
  slot.g.position.set(x, 0, z);
  slot.g.rotation.set(0, Math.random() * TAU, 0);
  const g = slot.g;

  let hp, dmg, speed;
  if (deep) {
    // 지하 — 방 번호로만 강해진다 (2D deepMul과 같은 결)
    const room = Math.max(1, S.room || 1);
    hp = def.hp * 1.45 * Math.pow(1.19, room - 1) * (elite ? 3.4 : 1);
    dmg = def.dmg * 1.05 * Math.pow(1.065, room - 1) * (elite ? 1.45 : 1);
    speed = def.speed * (1 + Math.min(0.35, (room - 1) * 0.014));
  } else {
    // per-round HP curve - keeps floors 1..N feeling like a climb
    const lvlScale = Math.pow(1.10, S.floor - 1);
    const cnt = 1 + Math.floor((S.floor - 1) / 4) * 0.55;
    hp = def.hp * lvlScale * cnt * (elite ? 3.2 : 1);
    if (S.floor > 5) hp *= 1.05;
    dmg = def.dmg * Math.pow(1.075, S.floor - 1) * (elite ? 1.5 : 1);
    speed = def.speed * (1 + Math.min(0.4, (S.floor - 1) * 0.022));
  }
  const e = {
    slot, g, type, def, elite, deep,
    hp, maxHp: hp,
    dmg,
    speed,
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
  impacts.spawn(base, typeof color === 'string' ? new THREE.Color(color).getHex() : color, crit ? 0.9 : 0.6, isBoss);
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
    if (e.hp <= 0) {
      if (e.deepKey) killDeepBoss(e); else killBoss(e);
    }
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
  const xp = Math.round(def.xp * (e.elite ? 3 : 1)
    * (e.deep ? 1 + (S.room - 1) * 0.04 : 1 + (S.floor - 1) * 0.06));
  gainXp(xp);
  // treasure / gold
  dropPickup('gold', e.g.position, Math.round(def.gold * (e.elite ? 4 : 1)
    * (e.deep ? 1 + (S.room - 1) * 0.09 : 1 + S.floor * 0.08)));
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
  scene.remove(p.g); disposeObject(p.g);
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
    scene.remove(p.g); disposeObject(p.g); p.g = createPickupMesh('hp', 0xff6a84); scene.add(p.g);
  } else if (kind === 'gold') {
    scene.remove(p.g); disposeObject(p.g); p.g = createPickupMesh('gold', 0xffcf6e); scene.add(p.g);
  }
  p.g.position.set(pos.x + (Math.random() - 0.5), 0.7, pos.z + (Math.random() - 0.5));
  p.g.visible = true;
  return p;
}

// ---------------------------------------------------------------- 서클·속성 규칙
// hasElement / elementMul / spellPower 는 위 마법 시전 절에 있다.

function gainMast(v) {
  if (S.circle >= 9 || v <= 0) return;
  const need = CIRC_MAST[S.circle + 1];
  if (!need) return;
  const was = S.mast >= need;
  S.mast = Math.min(need, (S.mast || 0) + v);
  if (!was && S.mast >= need && S.level >= CIRC_LVL[S.circle + 1]) {
    toast('서클 수련이 찼습니다. 엘드린에게 가세요', 2600);
  }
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
  // 마우스가 고정된 1인칭에서는 마우스 좌표가 갱신되지 않는다.
  // 이때 화면 좌표로 조준을 다시 계산하면 시선과 다른 곳으로 나가므로 건드리지 않는다.
  if (document.pointerLockElement === canvas) return false;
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
  toast(S.autoAim ? '자동 공격 켜짐 (바라보는 방향)' : '자동 공격 꺼짐 (클릭해서 공격)');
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
  const R = S.zone === 'town' ? TOWN_R : S.zone === 'duel' ? 8.2 : ROOM_R;
  S.pos.x = clamp(nx, -R, R); S.pos.z = clamp(nz, -R, R);
  if (S.zone === 'duel') MULTI.send({ t: 'drel', d: { k: 'bl' } });
  S.invuln = 0.35; S.teleCd = 1.4; S.dashT = 0.12;
  particles.spawn(S.pos.clone().setY(1), new THREE.Color(0xd9c9ff), 16, { speed: 5, up: 3, life: 0.5, size: 1.3 });
  sfx.teleport();
  addShake(0.06);
  syncSkillCds();
}

// 2D식 — 숫자키 1~8이 슬롯 1~8에 장착한 마법서를 시전한다
function castSlot(i) {
  if (S.mode !== 'playing') return;
  if (i === -1) { basicAttack(true); return; }
  if (S.zone === 'town') { toast('마을에서는 마법을 쓸 수 없습니다', 1200); return; }
  if (S.zone === 'duel') { toast('결투에서는 기본 공격과 순간이동만 쓸 수 있습니다', 1400); return; }
  // 2D와 같이 침묵 상태에서는 마법을 쓸 수 없다
  if ((S.db.silence || 0) > 0) {
    if (!S.silMsg || performance.now() - S.silMsg > 1000) {
      S.silMsg = performance.now();
      toast('침묵 상태! 마법을 쓸 수 없습니다', 1000);
    }
    return;
  }
  const id = (S.slots || [])[i];
  if (!id) return;
  const sp = SPELL_BY_ID[id];
  if (!sp) return;
  if (!(S.grim && S.grim[id])) { toast('아직 배우지 않은 마법입니다', 1000); return; }
  if (!spellCanUse(sp, S)) {
    if (sp.o && sp.o.job) toast('2차 전직 후에는 선택 속성의 마법만 쓸 수 있습니다', 1400);
    else {
      const nm = (ELEMENT_BY_ID[sp.el] || {}).name || sp.el;
      toast(`${nm} 속성은 아직 다룰 수 없습니다 — 4서클·7서클에서 각성하세요`, 1600);
    }
    return;
  }
  SPELLFX.castSpell(sp);
}
// 옛 이름 유지 (모바일 버튼이 쓰는 자리)
function castSkill(i) { castSlot(i); }

function hasElement(el) {
  if (!el || el === 'none') return true;
  if (S.job) return el === S.job || el === 'none';
  if ((S.circle || 1) >= 9) return true;
  return (S.aff || []).includes(el);
}

// 2D: 처음 고른 주 속성은 피해 +20%
function elementMul(el) {
  if (!el || el === 'none') return 1;
  const main = (S.aff && S.aff[0]) || null;
  if (S.job) return el === S.job ? 1.2 : 1;
  return el === main ? 1.2 : 1;
}

// 2D spellDmg — 마력 × 배수 × 강화 12%/Lv × 주 속성 1.2배
function spellPower(sp) {
  return S.atk * sp.m * (1 + 0.12 * (((S.grim || {})[sp.id] || 1) - 1)) * elementMul(sp.el);
}

// 2차 전직 마법 — 2D처럼 전직하면 자동으로 배우고 슬롯 6~8에 들어간다
function jobSkills() {
  if (!S.job) return [];
  return SPELLS.filter(sp => sp.o && sp.o.job === S.job);
}
function castJobSkill(i) { castSlot(5 + i); }
const zones = SPELLFX.zones;
const spikes = SPELLFX.spikes;

// 2D status(e,st,t,dmg) — 지속 피해는 맞은 피해에 비례 (spellfx.js와 같은 규칙)
function applySpellStatus(e, st, t, dmg) { SPELLFX.applyStatus(e, st, t, dmg); }


function basicAttack(manual = false) {
  if (S.mode !== 'playing' || S.attackCd > 0) return;
  // 기본 공격은 항상 수동 조준 — 마우스가 가리키는 쪽(또는 1인칭 시선)으로만 나간다.
  // 자동 조준은 마법에만 쓴다.
  if (!S.hasTouchAim) aimFromPointer();
  heroAnim('cast', true);
  S.attackCd = 0.34;
  S.castT = 0.12;
  const origin = S.pos.clone().setY(1.3).add(new THREE.Vector3(Math.sin(S.aim), 0, Math.cos(S.aim)).multiplyScalar(0.5));
  const d = new THREE.Vector3(Math.sin(S.aim), 0, Math.cos(S.aim));
  const crit = Math.random() * 100 < S.crit;
  const critMul = S.critD || 1.6;
  fireProjectile(origin, d, {
    speed: 34, dmg: S.atk * (crit ? critMul : 1) * (S.basicMul || 1),
    color: crit ? 0xffd36e : 0xc9a6ff, kind: 'arrow', crit,
  });
  gainMast(1); // 매직 애로우도 조금씩 수련된다 (2D와 동일)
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
  p.g.userData.light?.color.setHex(opt.color);
  p.g.scale.setScalar(opt.big ? 1.6 : 1);
  p.dmg = opt.dmg; p.dir = dir.clone().normalize(); p.speed = opt.speed;
  p.color = opt.color; p.pierce = opt.pierce || 0; p.hitSet = new Set();
  p.aoe = opt.aoe || 0; p.slow = opt.slow || 0; p.kind = opt.kind; p.chain = !!opt.chain; p.crit = !!opt.crit;
  p.origin = origin.clone();
  // 2D opts 중 투사체가 직접 쓰는 것들
  p.st = opt.st || null; p.stT = opt.stT || 0; p.st2 = opt.st2 || null;
  p.orbR = opt.orbR || 0; p.drain = opt.drain || 0; p.mini = opt.mini || false;
  p.homingPower = opt.homing || 0; p.color2 = opt.color2 || 0;
  liveProj.push(p);
}

function updateProjectiles(dt) {
  for (let i = liveProj.length - 1; i >= 0; i--) {
    const p = liveProj[i];
    p.t += dt;
    // 2D homing — 가장 가까운 적을 향해 살짝 꺾는다
    if (p.homingPower) {
      const tgt = [...enemies, S.boss].filter(Boolean).filter(e => !e.dead && !p.hitSet.has(e))
        .sort((a, b) => a.g.position.distanceToSquared(p.g.position) - b.g.position.distanceToSquared(p.g.position))[0];
      if (tgt && tgt.g.position.distanceTo(p.g.position) < 16) {
        const want = tgt.g.position.clone().sub(p.g.position).setY(0).normalize();
        p.dir.lerp(want, Math.min(1, dt * 5 * p.homingPower)).normalize();
      }
    }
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
        impacts.spawn(p.g.position.clone(), p.color, p.crit ? 0.85 : 0.6, !!e.isBoss);
        damageEnemy(e, Math.round(p.dmg), '#' + new THREE.Color(p.color).getHexString(), p.crit, 0.6, p.g);
        if (p.slow) e.status.slow = Math.max(e.status.slow, p.slow);
        // 2D status(): burn / poison / freeze / stun / weak 를 그대로 적용
        applySpellStatus(e, p.st, p.stT || 3, p.dmg);
        if (p.st2) applySpellStatus(e, p.st2, 4, p.dmg);
        // 2D drain: 준 피해의 일부를 회복
        if (p.drain) {
          const heal = Math.min(p.dmg * p.drain, S.maxHp * 0.03);
          S.hp = Math.min(S.maxHp, S.hp + heal);
        }
        if (p.kind === 'fire') {
          e.status.burn = Math.max(e.status.burn, 2.4);
          particles.spawn(p.g.position, new THREE.Color(0xff6a2a), 10, { speed: 5, up: 3, life: 0.5 });
        }
        if (p.kind === 'ice') {
          particles.spawn(p.g.position, new THREE.Color(0xa8eaff), 12, { speed: 6, up: 3, life: 0.5 });
          if (p.aoe) areaHit(p.g.position, p.aoe, p.dmg * 0.5, 0xa8eaff, e, p.slow);
        }
        if (p.orbR) {
          // 2D orb: 명중하면 R 반경 폭발
          const cc = p.color;
          areaHit(p.g.position, p.orbR, p.dmg * 0.7, cc, e, p.slow);
          for (const t2 of [...enemies, S.boss].filter(Boolean)) {
            if (t2.dead || t2 === e) continue;
            if (t2.g.position.distanceTo(p.g.position) < p.orbR + (t2.radius || 0)) applySpellStatus(t2, p.st, p.stT || 3, p.dmg);
          }
          particles.spawn(p.g.position, new THREE.Color(cc), 18, { speed: 8, up: 3, life: 0.6, size: 1.6 });
          addShake(0.12);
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

// 지하 레이드 보스 전용 패턴 — 2D RAID_DB 보스마다 다른 성격을 살린다
function bossDeepPattern(b, dx, dz, dist) {
  const p = S.pos;
  const key = b.deepKey;
  const roll = Math.random();
  // 무저갱의 심장 — 죄어오는 고리 (가운데는 안전)
  if (key === 'underdeepCore' && roll < 0.55) {
    b.cast = b.castMax = 1.35;
    b.busy = 2.4;
    const count = 10, r = 8.4;
    for (let i = 0; i < count; i++) {
      const a = (i / count) * TAU;
      const tx = Math.sin(a) * r, tz = Math.cos(a) * r;
      tele.show(tx, tz, 1.6, 1.3, 0xc94cff, () => {
        particles.spawn(new THREE.Vector3(tx, 0.4, tz), new THREE.Color(0xc94cff), 8, { speed: 4, up: 4, life: 0.5, size: 1.2 });
        if (Math.hypot(S.pos.x - tx, S.pos.z - tz) < 1.7) hurtPlayer(b.dmg * 0.45, 0.5);
      });
    }
    sfx.bossCast();
    return true;
  }
  // 망각의 군주 — 침묵 장판을 뿌려 마법을 막는다
  if (key === 'underdeepLord' && roll < 0.45) {
    b.cast = b.castMax = 1.15;
    b.busy = 2.2;
    for (let i = 0; i < 2; i++) {
      const tx = clamp(p.x + (Math.random() - 0.5) * 9, -15, 15);
      const tz = clamp(p.z + (Math.random() - 0.5) * 9, -15, 15);
      tele.show(tx, tz, 2.6, 1.25, 0xc8a0ff, () => {
        particles.spawn(new THREE.Vector3(tx, 0.4, tz), new THREE.Color(0xc8a0ff), 14, { speed: 5, up: 4, life: 0.6, size: 1.3 });
        if (Math.hypot(S.pos.x - tx, S.pos.z - tz) < 2.6) { hurtPlayer(b.dmg * 0.5, 0.4); applyDebuff('silence', 1.6); }
      });
    }
    sfx.bossCast();
    return true;
  }
  // 심연의 근원 — 나선 탄막 + 출혈
  if (key === 'underdeepOrigin' && roll < 0.5) {
    b.cast = b.castMax = 1.1;
    b.busy = 2.6;
    b.deepFan = { t: 1.0, n: 0, total: 3 };
    sfx.bossCast();
    return true;
  }
  // 지하 봉인 수문장 — 넓은 충격파
  if (key === 'underdeepGatekeeper' && roll < 0.5) {
    b.cast = b.castMax = 1.45;
    b.busy = 2.6;
    b.pendingFan = { t: 0.9, baseA: 0, wide: true };
    sfx.bossCast();
    return true;
  }
  return false;
}

function bossAttack() {
  const b = S.boss; if (!b || b.dead) return;
  const p = S.pos;
  const dx = p.x - b.g.position.x, dz = p.z - b.g.position.z;
  const dist = Math.hypot(dx, dz) || 1;
  b.g.rotation.y = Math.atan2(dx, dz);
  // 한 번에 한 패턴만. 끝날 때까지 다음 패턴은 시작하지 않는다 (겹침 방지)
  if (b.busy > 0) return;
  // 지하 레이드 보스는 2D처럼 자기 전용 패턴을 쓴다 (pattern='deep')
  if (b.deepKey && b.raid && bossDeepPattern(b, dx, dz, dist)) return;
  const roll = Math.random();
  if (roll < 0.38) {
    // 발밑 강타 — 텔레그래프가 길고 범위가 작아 걸어서 피할 수 있다
    b.cast = b.castMax = 1.55;
    const tx = clamp(p.x, -16, 16), tz = clamp(p.z, -16, 16);
    b.busy = 1.55 + 0.9;
    tele.show(tx, tz, 3.0, 1.7, 0xff3322, () => {
      addShake(0.4);
      flash(0.2, '#ff5a3a');
      sfx.bossCast();
      particles.spawn(new THREE.Vector3(tx, 0.5, tz), new THREE.Color(0xff5a2a), 20, { speed: 7, up: 4, life: 0.7, size: 1.6 });
      particles.spawn(new THREE.Vector3(tx, 0.5, tz), new THREE.Color(0xffd36e), 10, { speed: 5, up: 3, life: 0.5 });
      if (Math.hypot(S.pos.x - tx, S.pos.z - tz) < 3.0) hurtPlayer(b.dmg * 0.65, 0.6);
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
    const count = b.enraged ? 6 : 5;
    b.busy = 1.25 + 1.5;
    const start = Math.random() * TAU;
    const gapIndex = (Math.random() * count) | 0; // 한 칸은 비워 둔다
    for (let i = 0; i < count; i++) {
      if (i === gapIndex) continue;
      const a = start + (i / count) * TAU;
      const r = 7.2;
      const tx = Math.sin(a) * r, tz = Math.cos(a) * r;
      tele.show(tx, tz, 1.55, 1.6 + i * 0.04, 0xff3a2a, () => {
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
      // 신화 등급은 보스 보물에서만 1% (2D MYTH_RATE와 동일)
      const rarity = Math.random() < MYTH_RATE
        ? 5
        : rollRarity(S.floor, 14 + i * 4);
      const it = makeItem(S.floor, rarity, rollSlot());
      p.live = true; p.kind = 'gear'; p.item = it; p.t = 0; p.value = 0;
      p.vel.set((Math.random() - 0.5) * 3, 5, (Math.random() - 0.5) * 3);
      scene.remove(p.g); disposeObject(p.g);
      p.g = createPickupMesh('gear', new THREE.Color(RARITY[rarity].c).getHex());
      scene.add(p.g);
      p.g.position.set(bx + (i - 1) * 1.4, 1, bz);
      p.g.visible = true;
    }, 300 + i * 180);
  }
  $('boss').classList.remove('show');
  scene.remove(b.g); releaseModel(b.g);
  S.boss = null;
  S.killGoal = 1; S.kills = 1;
  roomPortal.visible = true;
  roomPortal.position.set(bx, 0.3, bz);
  toast('보스를 쓰러뜨렸습니다! 포탈로 올라가세요', 3200);
  saveRun();
}

function killDeepBoss(b) {
  b.dead = true;
  const col = b.raid ? 0xc94cff : 0xff7ad9;
  particles.spawn(b.g.position.clone().setY(2), new THREE.Color(col), 46, { speed: 12, up: 7, life: 1.5, size: 2.4 });
  particles.spawn(b.g.position.clone().setY(2), new THREE.Color(0xffffff), 22, { speed: 9, up: 6, life: 1, size: 1.6 });
  addShake(0.85); flash(0.5, '#e0b0ff');
  sfx.boss();
  const def = DEEP_BOSS_DEFS[b.deepKey];
  if (def) gainXp(Math.round(def.xp * (b.raid ? 1 : 0.5)));
  const bx = b.g.position.x, bz = b.g.position.z;
  $('boss').classList.remove('show');
  scene.remove(b.g); releaseModel(b.g);
  S.boss = null;
  if (S.deepWave) {
    S.deepWave.bossSp = true;
    S.deepWave.killed++;
  }
  toast(`${b.name} 처치! 방을 정화하는 중…`, 2600);
  addShake(0.2);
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
  m.g.userData.light?.color.setHex(color);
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
      const wide = !!b.pendingFan.wide;
      b.pendingFan = null;
      const n = wide ? 12 : b.enraged ? 7 : 5;
      const spread = wide ? TAU / 12 : 0.24;
      for (let i = 0; i < n; i++) {
        const a = wide ? (i / n) * TAU : baseA + (i - (n - 1) / 2) * spread;
        spawnMini(b.g.position.clone().setY(1.9), new THREE.Vector3(Math.sin(a), 0, Math.cos(a)), wide ? 7 : 8.5, b.dmg * (wide ? 0.35 : 0.5), wide ? 0xc94cff : 0xff6a3a);
      }
      sfx.bossCast();
    }
  }
  // 심연의 근원 — 3차례 나선 탄막
  if (b.deepFan) {
    b.deepFan.t -= dt;
    if (b.deepFan.t <= 0) {
      b.deepFan.t = 0.55;
      b.deepFan.n++;
      const n = 14, off = b.deepFan.n * 0.22;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * TAU + off;
        spawnMini(b.g.position.clone().setY(1.9), new THREE.Vector3(Math.sin(a), 0, Math.cos(a)), 6.5, b.dmg * 0.28, 0xa03ac8);
      }
      sfx.bossCast();
      if (b.deepFan.n >= b.deepFan.total) b.deepFan = null;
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
  if (b.g.userData.halo) b.g.userData.halo.rotation.z += dt * 0.6;
  b.g.userData.walkAnim?.(b.t);
  b.g.userData.play?.('walk');
  b.g.userData.glow.material.opacity = 0.55 + Math.sin(b.t * 3) * 0.12;
  if (b.enraged) b.g.userData.light.intensity = 14 + Math.sin(b.t * 9) * 5;
  // 지하 레이드 보스는 중간중간 부하를 부른다
  if (b.raid && !b.summoned && b.hp < b.maxHp * 0.66) {
    b.summoned = true;
    for (let i = 0; i < 2; i++) spawnEnemy('riftfang', (i ? 6 : -6), -6, false);
    toast(`${b.name}이(가) 부하를 불러냈습니다`, 2200);
    flash(0.2, '#c94cff');
  }
}

function lerpAngle(a, b, t) {
  let d = ((b - a + Math.PI) % TAU) - Math.PI;
  if (d < -Math.PI) d += TAU;
  return a + d * t;
}

// ---------------------------------------------------------------- damage to player
function applyDebuff(k, t) {
  if (S.mode !== 'playing') return;
  const d = DEBUFFS[k];
  if (!d) return;
  const had = (S.db[k] || 0) > 0;
  S.db[k] = Math.max(S.db[k] || 0, t);
  if (!had) {
    floatText(S.pos.clone().setY(2.5), d.n + '!', d.c, 15);
    particles.spawn(S.pos.clone().setY(1), new THREE.Color(d.c), 12, { speed: 3, up: 2.5, life: 0.45 });
  }
  renderDebuffChips(true);          // 걸리는 즉시 칩을 갱신한다 (틱을 기다리지 않음)
}

// 2D raidDebuff — 지하에서 레이드 보스·정예가 살아 있으면 확률로 디버프를 건다
function raidDebuff() {
  if (S.zone !== 'underdeep' || S.mode !== 'playing') return;
  let key = null;
  if (S.boss && S.boss.deepKey) key = S.boss.deepKey;
  else {
    const e = enemies.find(x => !x.dead && RAID_DB[x.deepKey || x.type]);
    if (e) key = e.deepKey || e.type;
  }
  if (!key || !RAID_DB[key]) return;
  for (const [k, t, ch] of RAID_DB[key]) if (Math.random() < ch) applyDebuff(k, t);
}

function updateDebuffs(dt) {
  let any = false;
  for (const k in S.db) {
    if (S.db[k] <= 0) continue;
    any = true;
    S.db[k] -= dt;
    if (S.db[k] <= 0) { delete S.db[k]; delete S.dbT[k]; continue; }
    const d = DEBUFFS[k];
    if (!d.dot) continue;
    S.dbT[k] = (S.dbT[k] || 0) - dt;
    if (S.dbT[k] <= 0) {
      S.dbT[k] = 0.5;                       // 2D와 같은 0.5초 간격
      const amount = Math.max(1, Math.round(S.maxHp * d.dot * 0.5));
      S.hp -= amount;
      if (S.hp <= 0) { S.hp = 0; die(); return; }
      if (Math.random() < 0.5) floatText(S.pos.clone().setY(2.1), '-' + amount, d.c, 11);
    }
    if (Math.random() < dt * 3) {
      particles.spawn(S.pos.clone().setY(0.5 + Math.random() * 1.4), new THREE.Color(d.c), 1, { speed: 0.6, up: 1.2, life: 0.5, size: 0.8 });
    }
  }
  // 저주: 회복량 40% (2D healMul)
  S.healMul = (S.db.curse || 0) > 0 ? 0.4 : 1;
  renderDebuffChips(any);
}

let dbChipKey = '';
function renderDebuffChips(any) {
  const box = $('dbChips');
  if (!box) return;
  const key = Object.keys(S.db).filter(k => S.db[k] > 0).map(k => k + Math.ceil(S.db[k])).join(',');
  if (key === dbChipKey) return;
  dbChipKey = key;
  if (!key) { box.classList.remove('show'); box.replaceChildren(); return; }
  box.classList.add('show');
  box.replaceChildren(...Object.keys(S.db).filter(k => S.db[k] > 0).map(k => {
    const d = DEBUFFS[k];
    const el = document.createElement('div');
    el.className = 'dbchip';
    el.style.color = d.c;
    el.style.borderColor = d.c;
    el.textContent = `${d.n} ${Math.ceil(S.db[k])}`;
    return el;
  }));
}

function hurtPlayer(dmg, knock = 0.4) {
  if (S.mode !== 'playing' || S.invuln > 0 || S.dashT > 0 || S.debugGod) return;
  S.invuln = 0.55;
  // 체력 투자 + 잠재 '방어력' 옵션으로 받는 피해가 줄어든다
  const cut = Math.min(0.6, S.spent.hp * 0.008 + (S.defPct || 0) / 100);
  const amount = Math.max(1, Math.round(dmg * (1 - cut)));
  S.hp -= amount;
  if (S.zone === 'underdeep') raidDebuff();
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
  // 2D와 같은 규칙: 쓰러지면 골드의 10%만 잃고 마을로 돌아간다. 레벨·장비·최고 기록은 남는다.
  if (S.mode === 'dead') return;
  releasePointerLock();
  S.mode = 'dead';
  sfx.death();
  hero.rotation.x = -1.2;
  hero.position.y = -0.2;
  const lost = Math.floor((S.gold || 0) * 0.1);
  S.gold = Math.max(0, (S.gold || 0) - lost);
  S.deadLost = lost;
  $('deadFloor').textContent = `도달한 층: ${S.floor}F · Lv.${S.level} · 골드 -${lost.toLocaleString()}`;
  $('dead').classList.add('show');
  saveRun();
  saveRunCloudNow();
}

// 서버 저장을 즉시 한 번 밀어 둔다 (죽음·층 클리어처럼 기록이 중요한 순간)
function saveRunCloudNow() {
  try { pushSave(S); } catch (e) { /* 서버가 없어도 로컬 기록은 남는다 */ }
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
  if (S.boss) { scene.remove(S.boss.g); releaseModel(S.boss.g); S.boss = null; }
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
  // 2D maxFloor — 도달한 최고 층을 기록한다 (탑 패널·파괴 방지권 비용에 쓰임)
  if (n > (S.deepest || 1)) S.deepest = Math.min(100, n);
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
  releasePointerLock();
  S.transition = 0.9;
  flash(0.5, '#ffd36e');
  sfx.teleport();
  particles.spawn(S.pos.clone().setY(1), new THREE.Color(0xffd36e), 30, { speed: 7, up: 6, life: 1, size: 1.8 });
}

// ---------------------------------------------------------------- 지하 던전 (2D 20방)
const deepRoomsUnlocked = () => Math.min(DEEP_MAX, (S.underdeepBestRoom || 0) + 1);
const deepRoomDef = (n) => UNDERDEEP_ROOMS[clamp(Math.floor(n) || 1, 1, DEEP_MAX) - 1];

function enterDeepRoom(room) {
  if (S.mode === 'dead') return;
  room = clamp(Math.floor(room) || 1, 1, DEEP_MAX);
  const unlocked = deepRoomsUnlocked();
  if (room > unlocked) {
    toast(`제${unlocked}실까지 진행해야 입장할 수 있습니다`, 2200);
    sfx.err();
    return;
  }
  clearFloorEntities();
  S.zone = 'underdeep';
  S.room = room;
  S.deepCleared = false;
  S.transition = 0;
  S.portalT = 0;
  if (townGroup) townGroup.visible = false;
  scene.background = null;
  const t = ensureTown(); t.visible = false;
  const roomG = getRoom(); if (roomG) roomG.visible = true;

  const theme = THEMES[(room - 1) % 5];
  buildRoom(scene, theme, 90 + ((room - 1) % 10) + 1);
  hemi.color.setHex(theme.hemi); hemi.groundColor.setHex(0x241d33);
  sun.color.setHex(theme.dir); sun.intensity = 3.2;

  const def = deepRoomDef(room);
  $('hTheme').textContent = def.n;
  $('hFloor').textContent = `지하 제${room}실`;

  S.pos.set(0, 0, 7);
  S.vel.set(0, 0, 0);
  S.facing = Math.PI;
  S.hp = Math.min(S.maxHp, S.hp + S.maxHp * 0.35);
  S.mp = Math.min(S.maxMp, S.mp + S.maxMp * 0.5);
  S.boss = null;
  $('boss').classList.remove('show');
  hero.visible = view === 'third';
  hero.position.set(0, 0, 7); hero.rotation.set(0, Math.PI, 0);
  roomPortal.visible = false;
  recalcStats();

  // 웨이브 구성 — 2D enterDungeonRoom과 같은 규칙
  const queue = def.boss ? [] : Array.from({ length: def.pool.length ? deepWaveCount(room) : 0 },
    () => def.pool[(Math.random() * def.pool.length) | 0]);
  S.deepWave = {
    q: queue,
    t: 1.1,
    boss: def.boss || null,
    bossSp: false,
    elite: def.elite || null,
    cleared: false,
    total: queue.length + (def.elite ? 1 : 0) + (def.boss ? 1 : 0),
    killed: 0,
  };
  if (def.boss) S.deepWave.t = 1.4;
  syncHud();
  syncSkillCds();
  flash(0.3, '#c94cff');
  toast(`지하 · 제${room}실 — ${def.n}${def.boss ? ' · 레이드 보스' : def.elite ? ' · 바알급 정예' : ''}`, 3000);
  saveRun();
  markDirty();
}

function spawnDeepWaveEnemy() {
  const pool = ['riftfang', 'abyssalArcanist', 'obsidianGuard'];
  const w = S.deepWave;
  const type = w && w.q.length ? w.q.pop() : pool[(Math.random() * pool.length) | 0];
  let x = 0, z = 0;
  for (let i = 0; i < 24; i++) {
    const a = Math.random() * TAU, r = 10 + Math.random() * 12;
    x = Math.cos(a) * r; z = Math.sin(a) * r;
    if (Math.hypot(x - S.pos.x, z - S.pos.z) > 7) break;
  }
  spawnEnemy(type, x, z, false);
}

function spawnDeepBoss(key) {
  const def = DEEP_BOSS_DEFS[key];
  if (!def) return;
  const g = createDeepBossMesh(key);
  scene.add(g);
  const scale = def.raidBoss ? 1.15 : 1.0;
  g.scale.setScalar(scale);
  g.position.set(0, 0, -9);
  const room = Math.max(1, S.room || 1);
  const hpMul = 1.5 * Math.pow(1.11, room - 1) * (def.raidBoss ? 1 + Math.max(0, room - 10) * 0.07 : 1);
  const maxHp = Math.round(def.hp * hpMul);
  const boss = {
    g, name: def.name, tier: def.tier, deepKey: key, raid: !!def.raidBoss,
    isBoss: true, hp: maxHp, maxHp,
    dmg: def.dmg * Math.pow(1.05, room - 1),
    radius: def.raidBoss ? 1.9 : 1.6, def: { radius: 1.9 },
    dead: false, t: 0, atkCd: 2.6, busy: 0, phase: 0, state: 'idle',
    castMax: 0, cast: 0, enraged: false, flash: 0, floor: S.floor, room,
  };
  S.boss = boss;
  $('boss').classList.add('show');
  $('bossName').textContent = boss.name;
  sfx.boss();
  flash(0.35, '#c94cff');
  addShake(0.4);
  toast(`${def.name} 등장! ${def.raidBoss ? '레이드 보스' : '정예'} — 장판을 피하세요`, 3000);
  if (S.deepWave) S.deepWave.bossSp = true;
}

function clearDeepRoom() {
  const w = S.deepWave;
  if (!w || w.cleared) return;
  w.cleared = true;
  S.deepCleared = true;
  const room = S.room;
  const prevBest = S.underdeepBestRoom || 0;
  S.underdeepBestRoom = Math.max(prevBest, room);
  const rw = DEEP_REWARD;
  const gold = rw.goldBase + room * rw.goldPer;
  const ess = rw.essBase + room * rw.essPer;
  const ore = rw.oreBase + room * rw.orePer;
  S.gold += gold;
  S.ess = (S.ess || 0) + ess;
  S.ore = (S.ore || 0) + ore;

  roomPortal.visible = true;
  roomPortal.position.set(0, 0.3, -3);
  roomPortal.rotation.y = 0;
  addShake(0.3);
  flash(0.3, '#c94cff');
  sfx.level();
  particles.spawn(new THREE.Vector3(0, 1, -3), new THREE.Color(0xc94cff), 34, { speed: 6, up: 6, life: 1.3, size: 1.8 });
  toast(`제${room}실 클리어! +${gold.toLocaleString()} G · 정수 ${ess} · 광석 ${ore}`, 3600);

  // 레이드 보스 — 전설 2개 + 유니크 2% (2D UNIQUE_RATE)
  if (w.boss) {
    for (let i = 0; i < 2; i++) {
      const p = pickups.find(o => !o.live);
      if (!p) break;
      const rarity = Math.random() < UNIQUE_RATE ? 5 : 4;
      const it = makeItem(60 + room * 2, rarity, rollSlot());
      p.live = true; p.kind = 'gear'; p.item = it; p.t = 0; p.value = 0;
      p.vel.set((Math.random() - 0.5) * 2, 4.5, (Math.random() - 0.5) * 2);
      scene.remove(p.g); disposeObject(p.g);
      p.g = createPickupMesh('gear', new THREE.Color(RARITY[rarity].c).getHex());
      scene.add(p.g);
      p.g.position.set((i - 0.5) * 2.4, 1, -4.6);
      p.g.visible = true;
    }
    if (Math.random() < UNIQUE_RATE) {
      toast('유니크 등급 장비가 떨어졌습니다!', 3000);
      flash(0.4, '#3ff0e0');
    }
  }
  if (room === DEEP_TRADE_ROOM && prevBest < DEEP_TRADE_ROOM) {
    toast('무저갱 정복! 보급상 라온이 특별 물자를 들여왔습니다', 4200);
  }
  if (room === DEEP_MAX) {
    toast('심연의 근원 정복! 지하 20방을 모두 돌파했습니다', 5000);
    flash(0.6, '#3ff0e0');
  }
  syncHud();
  saveRun();
  markDirty();
}

function updateDeep(dt) {
  S.runTime += dt;
  const w = S.deepWave;
  if (!w || w.cleared) {
    if (roomPortal.visible) {
      S.portalT += dt;
      roomPortal.rotation.y += dt * 1.1;
      if (Math.hypot(S.pos.x - roomPortal.position.x, S.pos.z - roomPortal.position.z) < 2.2) nextDeepRoom();
    }
    return;
  }
  w.t -= dt;
  if (w.boss && !w.bossSp && w.t <= 0) {
    spawnDeepBoss(w.boss);
    w.t = 1.2;
  }
  if (!w.boss && w.q.length && w.t <= 0 && enemies.length < 10) {
    const n = Math.min(w.q.length, 2 + (Math.random() < 0.5 ? 1 : 0));
    for (let i = 0; i < n; i++) spawnDeepWaveEnemy();
    w.t = 1.1 + Math.random() * 0.3;
  }
  // 정예는 웨이브를 정리한 뒤 등장한다 (2D와 같은 순서)
  if (!w.boss && w.elite && !w.q.length && w.t <= 0 && enemies.length === 0) {
    const key = w.elite;
    w.elite = null;
    spawnDeepBoss(key);
    w.bossSp = true;
    w.t = 1.4;
    toast('바알급 정예 등장!', 2600);
  }
  const noMore = !w.q.length && !w.elite;
  const bossDone = !w.boss || (w.bossSp && !S.boss);
  if (noMore && bossDone && enemies.length === 0 && !S.boss) clearDeepRoom();
}

function nextDeepRoom() {
  if (S.transition > 0) return;
  releasePointerLock();
  const room = S.room || 1;
  if (room >= DEEP_MAX) {
    // 마지막 방은 마을로 돌아간다
    S.transition = 0.7;
    flash(0.5, '#c94cff');
    sfx.teleport();
    setTimeout(() => { S.transition = 0; enterTown(); }, 700);
    return;
  }
  S.transition = 0.7;
  flash(0.5, '#c94cff');
  sfx.teleport();
  setTimeout(() => { S.transition = 0; enterDeepRoom(room + 1); }, 700);
}

function exitDeep() {
  S.transition = 0;
  S.deepWave = null;
  enterTown();
}

// 가시·장판·파동·비·소환수·보호막은 SPELLFX.update가 한 번에 갱신한다
function updateSpellFx(dt) { SPELLFX.update(dt); }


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
    if (S.hasTouchAim && S.touchAim.length() > 0.22) {
      // 1인칭 조준 패드: 패드를 민 방향으로 시선을 돌린다 (조이스틱 회전)
      S.aim -= S.touchAim.x * 2.6 * dt;
      fpPitch = clamp(fpPitch + S.touchAim.y * 1.4 * dt, -0.75, 0.72);
      S.manualAimAt = performance.now();
    }
  } else if (S.hasTouchAim && S.touchAim.length() > 0.22) {
    const ax = S.touchAim.x, ay = S.touchAim.y;
    const wx = Math.cos(camYaw) * ax - Math.sin(camYaw) * ay;
    const wz = -Math.sin(camYaw) * ax - Math.cos(camYaw) * ay;
    S.aim = Math.atan2(wx, wz);
  } else if (IS_MOBILE) {
    // 조준 패드를 끌고 있어 조준 방향이 잡혔으면 그대로 둔다.
    // 손을 뗀 뒤에는 마지막 조준 방향을 유지한다 (자동 조준 안 함).
  } else if (!aimFromPointer()) {
    // fall back to last aim
  }

  const run = shiftHeld ? 1.45 : 1;
  const speed = 8.6 * run * (S.castT > 0 ? 0.6 : 1) * (S.dashT > 0 ? 2.4 : 1);
  // camera-relative movement: forward is where the camera looks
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
  const bound = S.zone === 'town' ? TOWN_R : S.zone === 'duel' ? 8.4 : ROOM_R;
  if (rr > bound) { S.pos.x *= bound / rr; S.pos.z *= bound / rr; }
  if (S.zone === 'town') {
    // 마을 중앙 분수는 통과하지 못한다
    if (rr < 2.9) { S.pos.x *= 2.9 / Math.max(rr, 0.001); S.pos.z *= 2.9 / Math.max(rr, 0.001); }
  } else if (S.zone !== 'duel') {
    // 던전 기둥은 엄폐물 — 통과하지 못한다
    resolveObstacles(S.pos, 0.55);
  }

  const spd = Math.hypot(S.vel.x, S.vel.z);
  if (spd > 0.3) S.walkT += dt * spd * 0.9;
  S.facing = lerpAngle(S.facing, S.aim, 1 - Math.pow(0.00002, dt));

  const u = hero.userData;
  hero.position.set(S.pos.x, Math.abs(Math.sin(S.walkT * 5)) * 0.055 + Math.sin(performance.now() / 700) * 0.015, S.pos.z);
  hero.rotation.y = S.facing;
  heroAnim(move.lengthSq() > 0.01 ? 'run' : 'idle');
  // first-person: bob the staff hand and flash it when casting
  fpH = lerp(fpH, S.castT > 0 ? 1 : 0, 1 - Math.pow(0.0002, dt));
  const bob = Math.sin(S.walkT * 5) * 0.012 * Math.min(1, spd / 4);
  if (fpHand) {
    fpHand.position.y = bob;
    const f = fpHand.userData;
    f.orbGlow.material.opacity = 0.42 + Math.sin(performance.now() / 300) * 0.14 + fpH * 0.2;
    f.tip.intensity = 2.4 + fpH * 8;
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

  // 클릭(누르고 있기)하면 바라보는 방향으로 공격. 자동 모드면 클릭 없이도 바라보는 방향으로 계속 쏜다.
  if (S.touchFire && S.mode === 'playing') {
    // 모바일 공격 버튼을 누르고 있는 동안 계속 공격
    if (S.zone === 'duel') DUEL.shoot();
    else if (S.zone === 'dungeon' || S.zone === 'underdeep') basicAttack(true);
  } else if (S.autoAim && (S.zone === 'dungeon' || S.zone === 'underdeep')) {
    basicAttack();
  }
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
      e.dotT = (e.dotT || 0) - dt;
      if (e.dotT <= 0) { e.dotT = 0.5; e.hp -= (e.burnD || 0) * 0.5; }
      if (e.hp <= 0) { killEnemy(e); continue; }
    }
    // 2D: 중독은 0.5초마다 피해×0.5
    if (e.status.poison > 0) {
      e.status.poison -= dt;
      if (Math.random() < dt * 4) particles.spawn(g.position.clone().setY(0.7), new THREE.Color(0x7ae05a), 1, { speed: 1, up: 1.2, life: 0.5, size: 0.8 });
      e.poiT = (e.poiT || 0) - dt;
      if (e.poiT <= 0) { e.poiT = 0.5; e.hp -= (e.poisonD || 0) * 0.5; }
      if (e.hp <= 0) { killEnemy(e); continue; }
    }
    if (e.status.bleed > 0) {
      e.status.bleed -= dt;
      if (Math.random() < dt * 4) particles.spawn(g.position.clone().setY(0.7), new THREE.Color(0xe5484d), 1, { speed: 1.4, up: 0.6, life: 0.4, size: 0.7 });
      e.bldT = (e.bldT || 0) - dt;
      if (e.bldT <= 0) { e.bldT = 0.5; e.hp -= (e.bleedD || 0) * 0.5; }
      if (e.hp <= 0) { killEnemy(e); continue; }
    }
    if (e.status.freeze > 0) {
      e.status.freeze -= dt;
      if (Math.random() < dt * 3) particles.spawn(g.position.clone().setY(0.8), new THREE.Color(0xa8eaff), 1, { speed: 0.8, up: 1, life: 0.5, size: 0.7 });
    }
    if (e.weakT > 0) e.weakT -= dt;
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
        // 심연술사는 3발 부채꼴 (2D shot n:3)
        if (e.def.volley) {
          const base = Math.atan2(dx, dz);
          for (let i = 0; i < 3; i++) {
            const a = base + (i - 1) * 0.2;
            spawnMini(g.position.clone().setY(1.5), new THREE.Vector3(Math.sin(a), 0, Math.cos(a)), 9, e.dmg * 0.6, 0xc94cff);
          }
        } else {
          spawnMini(g.position.clone().setY(1.3), new THREE.Vector3(dx / dist, 0, dz / dist), 8.5, e.dmg * 0.8, 0xffb07a);
        }
        sfx.arrow();
      }
    } else if (e.def.slam) {
      // 흑요석 파수꾼 — 느리게 다가와 발밑 강타 (2D ai:'slam')
      if (dist > 3.2) {
        g.position.x += dx / dist * dt * spd;
        g.position.z += dz / dist * dt * spd;
      }
      g.rotation.y = lerpAngle(g.rotation.y, Math.atan2(dx, dz), 1 - Math.pow(0.001, dt));
      if (e.atkCd <= 0 && dist < 6.5) {
        e.atkCd = 3.0;
        const tx = S.pos.x, tz = S.pos.z;
        tele.show(tx, tz, 2.6, 0.95, 0xff5a7a, () => {
          particles.spawn(new THREE.Vector3(tx, 0.4, tz), new THREE.Color(0xff5a7a), 16, { speed: 6, up: 4, life: 0.6, size: 1.4 });
          if (Math.hypot(S.pos.x - tx, S.pos.z - tz) < 2.6) hurtPlayer(e.dmg * 0.8, 0.6);
        });
      }
    } else if (e.def.rush) {
      // 균열 사냥개 — 거리를 두고 달려든다 (2D ai:'dash')
      if (dist > 4.5) {
        g.position.x += dx / dist * dt * spd;
        g.position.z += dz / dist * dt * spd;
      } else if (e.atkCd <= 0) {
        e.atkCd = 2.4;
        e.rushT = 0.32;
        e.rushDir = new THREE.Vector3(dx / dist, 0, dz / dist);
      }
      g.rotation.y = lerpAngle(g.rotation.y, Math.atan2(dx, dz), 1 - Math.pow(0.001, dt));
      if (e.rushT > 0) {
        e.rushT -= dt;
        g.position.addScaledVector(e.rushDir, 16 * dt);
        if (Math.random() < 0.5) particles.spawn(g.position.clone().setY(0.6), new THREE.Color(0xff7ad9), 1, { speed: 1.5, up: 1, life: 0.3, size: 0.8 });
        if (dist < 1.8 && e.atkCd > 2.2) { hurtPlayer(e.dmg * 0.8, 0.5); e.atkCd = 1.2; }
      }
      if (dist < 1.5 + e.radius && e.atkCd <= 0) {
        g.userData.play?.('attack', true);
        e.atkCd = 1.3;
        hurtPlayer(e.dmg * 0.6, 0.4);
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
        g.userData.play?.('attack', true);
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
    if (g.userData.ground) {
      g.position.y = 0; // 걷는 모델은 자체 걷기 동작을 쓴다
    } else if (e.type === 'slime') {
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
      g.userData.walkAnim?.(e.walk);
    } else {
      g.position.y = 0;
      g.rotation.z = g.userData.walkAnim ? 0 : Math.sin(e.walk * 3.4) * 0.04;
      if (g.userData.walkAnim) g.userData.walkAnim(e.walk);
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
      s.rotation.x = -0.24 + fpH * 0.2;
      s.rotation.z = 0.68 - fpH * 0.12;
      s.position.z = -0.95 + fpH * 0.12;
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
  $('hFloor').textContent = S.zone === 'town' ? '마을'
    : S.zone === 'duel' ? '결투'
    : S.zone === 'underdeep' ? `${S.room || 1}실` : S.floor + 'F';
  $('hKill').textContent = S.zone === 'town' ? `NPC ${townGroup ? townGroup.userData.npcs.length : 4}`
    : S.zone === 'duel' ? '1대1' : '킬 ' + S.kills;
  const remain = Math.max(0, S.killGoal - S.kills);
  const deep = S.zone === 'underdeep';
  const dw = S.deepWave;
  $('hNext').textContent = S.zone === 'town'
    ? (S.job ? JOB_INFO[S.job].name : '탑 입구로')
    : S.zone === 'duel' ? '90초 승부'
    : deep
      ? (S.boss ? '보스전' : dw && !dw.cleared ? (dw.boss || dw.elite ? '정예·보스 대기' : `웨이브 ${dw.q.length} 남음`) : '포탈 열림')
      : S.boss ? '보스전' : remain > 0 ? `다음 층까지 ${remain}` : '포탈 열림';
  $('cAtk').textContent = Math.round(S.atk);
  $('cCrit').textContent = S.crit.toFixed(1) + '%';
  const eq = ['staff', 'robe', 'ring'].filter(k => S.equip[k]).length;
  $('cGear').textContent = eq + '/3';
  const m = Math.floor(S.runTime / 60), sec = Math.floor(S.runTime % 60);
  $('cTime').textContent = `${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
  $('bStat').classList.toggle('ready', S.statPoints > 0);
  $('hName').textContent = S.job ? JOB_INFO[S.job].name : (CIRC_TITLE[S.circle] || '마법사');
  syncCircleHud();
}

function syncCircleHud() {
  const c = clamp(S.circle || 1, 1, 9);
  const need = c < 9 ? CIRC_MAST[c + 1] : 0;
  const frac = need > 0 ? clamp((S.mast || 0) / need, 0, 1) : 1;
  const bar = $('circBar');
  if (bar) bar.style.transform = `scaleX(${frac})`;
  const txt = $('circTxt');
  if (txt) {
    if (need > 0 && S.level < CIRC_LVL[c + 1]) txt.textContent = `${c}서클 · Lv.${CIRC_LVL[c + 1]} 필요`;
    else if (need > 0 && frac >= 1) txt.textContent = `${c}서클 · 승급 가능`;
    else if (need > 0) txt.textContent = `${c}서클 · 수련 ${Math.round(frac * 100)}%`;
    else txt.textContent = `9서클 · 초월자`;
  }
  const dots = $('circDots');
  if (dots) {
    if (dots.children.length !== 9) {
      dots.innerHTML = Array.from({ length: 9 }, () => '<i></i>').join('');
    }
    for (let i = 0; i < 9; i++) dots.children[i].classList.toggle('on', i < c);
  }
}

function syncSkillCds() {
  const bar = $('skills');
  const slots = S.slots || [];
  for (let i = 0; i < SLOT_MAX; i++) {
    const el = bar.children[i];
    if (!el) continue;
    const id = slots[i];
    const sp = id ? SPELL_BY_ID[id] : null;
    if (!sp) { el.classList.add('off'); continue; }
    const cd = S.cooldowns[sp.id] || 0;
    const full = sp.cd * (S.cdMul || 1);
    const frac = full > 0 ? clamp(cd / full, 0, 1) : 0;
    const cdEl = el.querySelector('.cd');
    if (cdEl) cdEl.style.transform = `scaleY(${frac})`;
    const numEl = el.querySelector('.cdn');
    if (numEl) numEl.textContent = cd > 0.15 ? (cd >= 10 ? Math.ceil(cd) : cd.toFixed(1)) : '';
    el.classList.toggle('cooling', cd > 0.15);
    const ready = cd <= 0.15;
    if (ready && !el.dataset.ready) {
      el.dataset.ready = '1';
      el.classList.remove('ready');
      void el.offsetWidth;
      el.classList.add('ready');
    } else if (!ready && el.dataset.ready) {
      el.dataset.ready = '';
      el.classList.remove('ready');
    }
    el.classList.toggle('off', S.mp < spellMpOf(sp, S.circle) || cd > 0);
  }
}

// minimap
const mm = $('minimap'), mmx = mm.getContext('2d');
function drawMinimap() {
  const w = mm.width, h = mm.height;
  mmx.clearRect(0, 0, w, h);
  const cx = w / 2, cy = h / 2, sc = 1.95;
  // 바깥 어둠
  const vg = mmx.createRadialGradient(cx, cy, 10, cx, cy, Math.max(w, h) * 0.62);
  vg.addColorStop(0, 'rgba(16,22,58,.15)');
  vg.addColorStop(1, 'rgba(4,6,18,.85)');
  mmx.fillStyle = vg; mmx.fillRect(0, 0, w, h);
  // 경기장 바닥
  const rArena = ROOM_R * sc * 0.9;
  const fg = mmx.createRadialGradient(cx, cy, 4, cx, cy, rArena);
  fg.addColorStop(0, 'rgba(126,104,220,.26)');
  fg.addColorStop(1, 'rgba(60,48,120,.10)');
  mmx.fillStyle = fg;
  mmx.beginPath(); mmx.arc(cx, cy, rArena, 0, TAU); mmx.fill();
  // 동심원 눈금
  mmx.strokeStyle = 'rgba(150,130,220,.22)'; mmx.lineWidth = 1;
  for (const k of [0.35, 0.68]) { mmx.beginPath(); mmx.arc(cx, cy, rArena * k, 0, TAU); mmx.stroke(); }
  mmx.strokeStyle = 'rgba(176,158,255,.6)'; mmx.lineWidth = 1.4;
  mmx.beginPath(); mmx.arc(cx, cy, rArena, 0, TAU); mmx.stroke();
  // 십자 눈금
  mmx.strokeStyle = 'rgba(150,130,220,.16)'; mmx.lineWidth = 1;
  mmx.beginPath(); mmx.moveTo(cx - rArena, cy); mmx.lineTo(cx + rArena, cy);
  mmx.moveTo(cx, cy - rArena); mmx.lineTo(cx, cy + rArena); mmx.stroke();
  // portal
  if (roomPortal.visible) {
    const px = cx + roomPortal.position.x * sc, py = cy + roomPortal.position.z * sc;
    const pg = mmx.createRadialGradient(px, py, 0, px, py, 7);
    pg.addColorStop(0, 'rgba(255,226,122,.9)');
    pg.addColorStop(1, 'rgba(255,200,80,0)');
    mmx.fillStyle = pg; mmx.beginPath(); mmx.arc(px, py, 7, 0, TAU); mmx.fill();
    mmx.fillStyle = '#ffe27a';
    mmx.beginPath(); mmx.arc(px, py, 2.6, 0, TAU); mmx.fill();
  }
  // cover pillars
  for (const o of ROOM_OBSTACLES) {
    const px = cx + o.x * sc, py = cy + o.z * sc;
    mmx.fillStyle = 'rgba(8,10,28,.9)';
    mmx.beginPath(); mmx.arc(px, py, Math.max(1.6, o.r * sc), 0, TAU); mmx.fill();
    mmx.strokeStyle = 'rgba(190,178,255,.55)'; mmx.lineWidth = 1;
    mmx.beginPath(); mmx.arc(px, py, Math.max(1.6, o.r * sc), 0, TAU); mmx.stroke();
  }
  // enemies
  for (const e of enemies) {
    const px = cx + e.g.position.x * sc, py = cy + e.g.position.z * sc;
    const rr = e.elite ? 2.8 : 1.9;
    mmx.fillStyle = e.elite ? 'rgba(255,90,130,.28)' : 'rgba(255,130,90,.22)';
    mmx.beginPath(); mmx.arc(px, py, rr + 2.4, 0, TAU); mmx.fill();
    mmx.fillStyle = e.elite ? '#ff6a8a' : '#ff9a6a';
    mmx.beginPath(); mmx.arc(px, py, rr, 0, TAU); mmx.fill();
  }
  if (S.boss) {
    const px = cx + S.boss.g.position.x * sc, py = cy + S.boss.g.position.z * sc;
    mmx.fillStyle = 'rgba(255,58,90,.3)';
    mmx.beginPath(); mmx.arc(px, py, 8, 0, TAU); mmx.fill();
    mmx.fillStyle = '#ff3a5a';
    mmx.beginPath(); mmx.arc(px, py, 4.6, 0, TAU); mmx.fill();
    mmx.strokeStyle = '#ffcf6e'; mmx.lineWidth = 1.2; mmx.stroke();
  }
  // player
  const plx = cx + S.pos.x * sc, ply = cy + S.pos.z * sc;
  const glow = mmx.createRadialGradient(plx, ply, 0, plx, ply, 9);
  glow.addColorStop(0, 'rgba(185,140,255,.55)');
  glow.addColorStop(1, 'rgba(185,140,255,0)');
  mmx.fillStyle = glow; mmx.beginPath(); mmx.arc(plx, ply, 9, 0, TAU); mmx.fill();
  mmx.save();
  mmx.translate(plx, ply);
  mmx.rotate(-S.facing + Math.PI);
  mmx.fillStyle = '#dcc8ff';
  mmx.strokeStyle = '#2a1250'; mmx.lineWidth = 1;
  mmx.beginPath(); mmx.moveTo(0, -5.4); mmx.lineTo(3.6, 4); mmx.lineTo(-3.6, 4); mmx.closePath();
  mmx.fill(); mmx.stroke();
  mmx.restore();
}

// ---------------------------------------------------------------- inventory / stats UI
function scoreItem(it) {
  return (it.atk || 0) * 2.2 + (it.hp || 0) * 0.6 + (it.mp || 0) * 0.8 + (it.crit || 0) * 6 + it.rarity * 12;
}
function openModal(html) {
  // 'playing'이 아니면 열지 않는다. 단, 검사·데모처럼 일시적으로 mode가 바뀐 경우에도
  // 창이 조용히 사라지지 않도록 'dead'만 막는다.
  if (S.mode === 'dead') return;
  releasePointerLock();
  if (S.mode === 'playing') S.mode = 'paused';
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
$('bChat').onclick = () => MULTI.chatOpen();
$('bSocial').onclick = () => MULTI.openSocial();
$('bView').onclick = () => setView(view === 'first' ? 'third' : 'first');
$('bStat').onclick = openStats;
$('bSound').onclick = () => { const on = toggleAudio(); $('bSound').textContent = on ? '🔊' : '🔇'; toast(on ? '소리 켜짐' : '소리 꺼짐'); };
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
  if (it.up) parts.unshift(`+${it.up}`);
  return parts.join(' · ');
}

// 잠재 한 벌(3줄) 그리기 — 2D의 윗잠/아랫잠 상자와 같은 모양
function potBoxHtml(it, lower) {
  const p = lower ? it.epot : it.pot;
  if (!p) return '';
  const g = clamp(p.g | 0, 0, 3);
  const col = POT_COLORS[g];
  const canUse = lower ? (S.epotScroll || 0) : (S.potScroll || 0);
  const lines = p.lines.map((l, i) => {
    const op = POT_OPTIONS.find(o => o.k === l.k);
    const [mn, mx] = op ? potBounds(op, g, lower, i) : [0, 0];
    return `${op ? op.n : l.k} +${l.v}% <span style="color:#7a6f9e">(${mn.toFixed(1)}~${mx.toFixed(1)}%)</span>`;
  }).join('<br>');
  return `<div style="margin:6px 0;padding:6px 7px;border:1px solid ${col};border-radius:4px;background:rgba(25,30,55,.45)">
    <b style="color:${col};font-size:10px">${lower ? '아랫잠' : '윗잠'} · ${POT_GRADES[g]}</b>
    <div style="font-size:9.5px;color:#cfc6ea;line-height:1.6;margin:3px 0">${lines}</div>
    <button class="btn gold" style="width:100%" data-pots="${it.id}:${lower ? 1 : 0}" ${canUse > 0 ? '' : 'disabled'}>
      스크롤 사용 · 보유 ${canUse}</button>
  </div>`;
}

let invSel = null;

function openInventory() {
  const all = S.inventory;
  const sel = all.find(i => i.id === invSel) || all[0] || null;
  if (sel) invSel = sel.id;
  const rows = all.map(it => `
    <div class="it" data-sel="${it.id}" style="${sel && sel.id === it.id ? 'outline:1px solid #ffcf6e' : ''}">
      ${itemIconHtml(it)}
      <div class="tx"><b class="${RARITY[it.rarity].css}">${it.name}${it.up ? ' +' + it.up : ''}</b>
        <span>${RARITY[it.rarity].n} · ${it.level}F · ${gearLine(it)}</span></div>
      <button class="btn" data-equip="${it.id}">장착</button>
    </div>`).join('') || `<div class="row" style="justify-content:center;color:#8d82b4">아직 장비가 없습니다. 몬스터를 처치하세요.</div>`;

  const cur = ['staff', 'robe', 'ring'].map(k => {
    const it = S.equip[k];
    return `<div class="slot">${it ? itemIconHtml(it) : `<div class="ic">${skillIcon(k)}</div>`}
      <div class="tx"><b class="${it ? RARITY[it.rarity].css : ''}">${it ? it.name + (it.up ? ' +' + it.up : '') : SLOT_LABEL[k] + ' 없음'}</b>
      <span>${it ? `${RARITY[it.rarity].n} · ${gearLine(it)}` : '—'}</span></div>
      ${it ? `<button class="btn" data-unequip="${k}">해제</button>` : ''}</div>`;
  }).join('');

  const detail = sel ? `
    <div class="sec">선택한 장비</div>
    <div class="row" style="flex-direction:column;align-items:stretch;gap:4px">
      <b class="${RARITY[sel.rarity].css}">[${RARITY[sel.rarity].n}] ${sel.name}${sel.up ? ' +' + sel.up : ''}</b>
      <div style="font-size:9px;color:#8d82b4">아이템 레벨 ${sel.level} · ${gearLine(sel)}</div>
      <div style="font-size:9px;color:#a89dcc">판매가 ${sellPrice(sel)} G</div>
    </div>
    ${potBoxHtml(sel, false)}
    ${potBoxHtml(sel, true)}` : '';

  openModal(`
    <div class="mh"><h3>🎒 가방 <span style="color:#ffcf6e;font-size:11px">${S.gold} G</span></h3><button class="x" id="mClose">✕</button></div>
    <div class="sec">착용 중</div>
    <div style="display:flex;flex-direction:column;gap:5px">${cur}</div>
    <div class="sec">보유 장비 (${all.length}/24)</div>
    <div class="inv">${rows}</div>
    ${detail}
    <div class="sec">판매</div>
    <div class="row" style="align-items:center">
      <div style="flex:1;font-size:9px;color:#8d82b4">선택한 장비를 판매합니다</div>
      <button class="btn" data-sell="1" ${sel ? '' : 'disabled'}>${sel ? sellPrice(sel) + ' G에 판매' : '판매'}</button>
    </div>
    <div style="font-size:9px;color:#8d82b4;margin-top:9px">등급: <span class="rar0">일반</span> <span class="rar1">고급</span> <span class="rar2">희귀</span> <span class="rar3">영웅</span> <span class="rar4">전설</span> <span class="rar5">신화</span></div>
  `);
  $('mClose').onclick = closeModal;
  $('modalBox').querySelectorAll('[data-sel]').forEach(el => {
    el.onclick = (e) => {
      if (e.target.closest('[data-equip]')) return;
      invSel = +el.dataset.sel;
      openInventory();
    };
  });
  $('modalBox').querySelectorAll('[data-equip]').forEach(b => {
    b.onclick = () => equipItem(all.find(i => i.id === +b.dataset.equip));
  });
  $('modalBox').querySelectorAll('[data-unequip]').forEach(b => {
    b.onclick = () => {
      const k = b.dataset.unequip;
      if (S.inventory.length >= 24) { toast('가방이 가득 찼습니다'); return; }
      S.inventory.push(S.equip[k]); S.equip[k] = null;
      recalcStats(); updateHeroGear(); syncHud(); openInventory();
    };
  });
  $('modalBox').querySelectorAll('[data-pots]').forEach(b => {
    b.onclick = () => {
      const [id, lower] = b.dataset.pots.split(':');
      usePotScroll(all.find(i => i.id === +id), lower === '1');
    };
  });
  const sellBtn = $('modalBox').querySelector('[data-sell]');
  if (sellBtn) sellBtn.onclick = () => {
    const it = all.find(i => i.id === invSel);
    if (!it) return;
    const price = sellPrice(it);
    S.gold += price;
    S.inventory = all.filter(i => i !== it);
    invSel = S.inventory[0] ? S.inventory[0].id : null;
    sfx.gold(); recalcStats(true); syncHud(); markDirty();
    toast(`${it.name} 판매 +${price} G`, 1600);
    openInventory();
  };
}

// 장비 하나만 크게 보는 상세 창 (스크롤 사용 후 갱신용)
function openItemDetail(it) {
  const inBag = S.inventory.includes(it);
  if (!inBag && !Object.values(S.equip).includes(it)) return;
  if (inBag) { invSel = it.id; openInventory(); return; }
  openInventory();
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
      <button class="btn" id="mAuto">자동공격 ${S.autoAim ? '끔' : '켬'}</button>
    </div>
    <div class="sec">조작</div>
    <div style="font-size:10px;color:#a89dcc;line-height:1.8">
      WASD 이동 · 마우스 조준 · 좌클릭 공격 · 1~8 스킬<br>
      Space 순간이동 · Shift 달리기 · 휠 줌 · 우클릭 드래그 회전<br>
      모바일: 왼쪽 이동 · 오른쪽 패드 끌어서 조준, 탭해서 공격 · F 버튼으로 대화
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
  releasePointerLock();
  if (DUEL.DU.on) DUEL.endDuel('quit', true);
  clearFloorEntities();
  const room = getRoom();
  if (room) room.visible = false;
  roomPortal.visible = false;
  const t = ensureTown();
  t.visible = true;
  S.zone = 'town';
  S.floor = Math.max(1, S.floor);
  S.deepWave = null;
  S.room = 0;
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
  // 단색 대신 그라데이션 — 폰 세로 화면에서 위쪽 하늘이 검게 죽지 않는다
  scene.background = skyGradient(TT.bg, TT.accent);
  hemi.color.setHex(TT.hemi); hemi.groundColor.setHex(0x241d33);
  sun.color.setHex(TT.dir); sun.intensity = 3.4;
  S.hp = S.maxHp; S.mp = S.maxMp;
  hero.visible = view === 'third';
  hero.position.set(S.pos.x, 0, S.pos.z);  if (fromDungeon) toast('아케인 마을 · NPC에게 다가가 F로 대화', 3400);
  syncHud();
}

function enterDungeon(floor = 1) {
  if (townGroup) townGroup.visible = false;
  if (DUEL.DU.on) DUEL.endDuel('quit', true);
  scene.background = null;
  S.zone = 'dungeon';
  const room = getRoom();
  if (room) room.visible = true;
  buildFloor(floor);
  S.hp = S.maxHp; S.mp = S.maxMp;
  syncHud();
}

// ---------------------------------------------------------------- 결투장
// 결투 중에는 마을·던전을 가리고 작은 경기장만 보여 준다. 끝나면 원래 자리로 돌아간다.
function enterArena() {
  if (townGroup) townGroup.visible = false;
  const room = getRoom();
  if (room) room.visible = false;
  roomPortal.visible = false;
  S.zone = 'duel';
  S.pos.set(0, 0, 3.6);
  S.vel.set(0, 0, 0);
  S.camPos = null;
  const TT = THEMES[0];
  scene.fog = new THREE.FogExp2(0x0a0816, 0.028);
  scene.background = new THREE.Color(0x07050f);
  hemi.color.setHex(0x6a5aa8); hemi.groundColor.setHex(0x241d33);
  sun.color.setHex(0xcfc2ff); sun.intensity = 3;
  hero.visible = view === 'third';
  hero.position.set(S.pos.x, 0, S.pos.z);
  $('hTheme').textContent = '결투장';
  $('hFloor').textContent = '결투';
  $('hKill').textContent = '1대1';
  $('hNext').textContent = '90초 승부';
  syncHud();
}

function leaveArena() {
  if (S.zone !== 'duel') return;
  const room = getRoom();
  if (room) room.visible = false;
  const t = ensureTown();
  t.visible = true;
  S.zone = 'town';
  S.pos.set(0, 0, 6.4);
  S.vel.set(0, 0, 0);
  S.camPos = null;
  const TT = THEMES[0];
  scene.fog = new THREE.FogExp2(TT.fog, 0.014);
  scene.background = new THREE.Color(TT.bg);
  hemi.color.setHex(TT.hemi); hemi.groundColor.setHex(0x241d33);
  sun.color.setHex(TT.dir); sun.intensity = 3.4;
  hero.position.set(S.pos.x, 0, S.pos.z);
  syncHud();
}

function setDuelHud(on) {
  const box = $('duelHud');
  if (!box) return;
  box.classList.toggle('show', !!on);
}
function duelHud(my, ohp, left, nick) {
  const box = $('duelHud');
  if (!box) return;
  $('dMeBar').style.transform = `scaleX(${clamp(my / 1000, 0, 1)})`;
  $('dOpBar').style.transform = `scaleX(${clamp(ohp / 1000, 0, 1)})`;
  $('dOpName').textContent = nick || '도전자';
  $('dClock').textContent = Math.max(0, Math.ceil(left)) + '초';
}

function particlesAt(pos, color, n) {
  particles.spawn(pos.clone(), new THREE.Color(color), n, { speed: 3, up: 2, life: 0.4, size: 1 });
}

// 멀티·결투 모듈에 게임 내부를 넘긴다 (순환 import를 피하려고 한 곳에서 연결)
MULTI.setHooks({
  state: () => ({
    mode: S.mode, zone: S.zone, floor: S.floor, room: S.room, pos: S.pos, facing: S.facing,
    walkT: S.walkT, level: S.level, circle: S.circle, hp: S.hp, maxHp: S.maxHp,
    gold: S.gold, inventory: S.inventory, job: S.job,
    nick: (Session.auth && Session.auth.name) || '마법사',
    pid: charId(), title: '', el: (S.aff && S.aff[0]) || 'ice',
  }),
  camera: () => camera,
  mode: () => S.mode,
  toast, flash, addShake, save: () => { saveRun(); markDirty(); },
  recalc: () => { recalcStats(true); syncHud(); },
  openModal, closeModal,
  modalOpen: (kind) => kind === 'trade' && !!MULTI.NET.tr && $('modal').classList.contains('show'),
  sfx,
  clearKeys: () => { keys.clear(); fireHeld = false; shiftHeld = false; },
  startDuel: (m) => DUEL.startDuel(m),
  duelRecv: (d) => DUEL.recv(d),
  endDuel: (res) => { if (!DUEL.DU.done) DUEL.endDuel(res); },
  sendDuel: (o) => MULTI.send(o),
  enterArena, leaveArena, setDuelHud, duelHud,
  hurtDuel: () => {},
  particlesAt,
  syncHud,
  levelup: () => sfx.level(),
  ui: () => sfx.arrow(),
});
DUEL.setHooks({
  state: () => S,
  camera: () => camera,
  toast, flash, addShake, syncHud,
  sfx,
  sendDuel: (o) => MULTI.send(o),
  enterArena, leaveArena, setDuelHud, duelHud,
  particlesAt,
  hurtDuel: () => {},
});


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
  const atDeep = Math.hypot(S.pos.x + 11.5, S.pos.z) < 3.4;
  if (nearestNpc) {
    hint.classList.add('show');
    hint.innerHTML = `<b>${nearestNpc.name}</b> — <b>[F]</b> ${nearestNpc.hint.replace('[F] ', '')}`;
  } else if (atDeep) {
    hint.classList.add('show');
    hint.innerHTML = `<b>지하 균열문</b> — <b>[F]</b> 지하 던전 (최고 제${S.underdeepBestRoom || 0}실)`;
  } else if (atGate) {
    hint.classList.add('show');
    hint.innerHTML = `<b>탑의 입구</b> — <b>[F]</b> ${S.floor}F 던전으로`;
  } else {
    hint.classList.remove('show');
  }
}

// 2D tower 패널 — 이어서 도전·체크포인트·보스층 바로가기
function openTower() {
  const deepest = Math.max(1, S.deepest || 1);
  const nf = Math.min(100, deepest + 1);
  const btns = [];
  for (let f = Math.min(100, Math.floor(deepest / 5) * 5); f >= 5; f -= 5) {
    if (f > deepest) continue;
    btns.push(`<button class="btn" data-floor="${f}">${f}층 보스</button>`);
  }
  for (let k = Math.min(90, Math.floor(deepest / 10) * 10); k >= 10; k -= 10) {
    if (k + 1 <= deepest) btns.push(`<button class="btn" data-floor="${k + 1}">${k + 1}층</button>`);
  }
  const theme = THEMES[(nf - 1) % 5];
  openModal(`
    <div class="mh"><h3>🗼 심연의 탑 <span style="font-size:11px">100층</span></h3><button class="x" id="mClose">✕</button></div>
    <p style="font-size:10px;color:#b9aee2;line-height:1.7;margin:0 0 10px">
      층마다 적을 모두 쓰러뜨리면 다음 층 포탈이 열립니다. 5층마다 보스, 10층마다 대보스가 기다립니다.
      쓰러지면 골드의 10%를 잃습니다.
    </p>
    <div class="row"><span>최고 기록</span><b style="color:#ffcf6e">${deepest}층</b><span style="color:#8d82b4">/ 100층</span></div>
    <div class="sec">이어서 도전</div>
    <div class="row" style="align-items:center">
      <div style="flex:1"><b>${nf}층</b> <span style="color:#8d82b4">· ${theme.name}${nf % 5 === 0 ? ' · 보스' : ''}</span></div>
      <button class="btn gold" data-floor="${nf}">입장</button>
    </div>
    <div class="sec">출발 층</div>
    <div class="row" style="align-items:center">
      <div style="flex:1"><b>1층</b> <span style="color:#8d82b4">· ${THEMES[0].name}</span></div>
      <button class="btn" data-floor="1">입장</button>
    </div>
    ${btns.length ? `<div class="sec">체크포인트 · 보스 바로가기</div>
      <div style="display:flex;flex-wrap:wrap;gap:5px">${btns.join('')}</div>` : ''}
  `);
  $('mClose').onclick = closeModal;
  $('modalBox').querySelectorAll('[data-floor]').forEach(b => {
    b.onclick = () => { closeModal(); enterDungeon(+b.dataset.floor); };
  });
}

function townInteract() {
  if (!nearestNpc) nearestNpc = npcNear();
  if (nearestNpc) { openNpc(nearestNpc.key); return; }
  if (Math.hypot(S.pos.x + 11.5, S.pos.z) < 3.4) { openDeepPanel(); return; }
  if (Math.hypot(S.pos.x, S.pos.z + 11.5) < 4.8) openTower();
}

// 지하 던전 방 선택 — 2D underdeep 패널과 같은 정보
function openDeepPanel() {
  const best = S.underdeepBestRoom || 0;
  const next = Math.min(DEEP_MAX, best + 1);
  const rowHtml = (n) => {
    const d = deepRoomDef(n);
    const locked = n > deepRoomsUnlocked();
    const kind = d.boss ? '<span style="color:#ff7ad9">레이드 보스</span>'
      : d.elite ? '<span style="color:#c94cff">바알급 정예</span>' : '일반 웨이브';
    return `<div class="row" style="align-items:center">
      <div style="flex:1"><b>제${n}실${locked ? ' 🔒' : ''}</b> <span style="color:#8d82b4">${d.n}</span>
        <div style="font-size:9px;color:#8d82b4">${kind} · 웨이브 ${deepWaveCount(n)}</div></div>
      <button class="btn ${n === next ? 'gold' : ''}" data-deep="${n}" ${locked ? 'disabled' : ''}>
        ${locked ? '잠김' : n === next ? '도전' : '재도전'}</button>
    </div>`;
  };
  openModal(`
    <div class="mh"><h3>🌌 지하 던전 <span style="font-size:11px">${walletLine()}</span></h3><button class="x" id="mClose">✕</button></div>
    <p style="font-size:10px;color:#b9aee2;margin:0 0 10px">층이 아닌 방을 차례로 돌파하는 레이드 던전입니다. 제3·7·13·17실에는 바알급 정예, 제5·10·15·20실에는 레이드 보스가 기다립니다. 11실부터는 방마다 더 강해집니다. 레이드 보스는 2% 확률로 <b style="color:#3ff0e0">유니크</b> 장비를 떨어뜨립니다.</p>
    <div class="row"><span>최고 기록</span><b style="color:#ffcf6e">제${best}실</b><span style="color:#8d82b4">/ ${DEEP_MAX}실</span></div>
    <div class="row"><span>클리어 보상</span><b>${DEEP_REWARD.goldBase.toLocaleString()} G + 방×${DEEP_REWARD.goldPer.toLocaleString()} · 정수 ${DEEP_REWARD.essBase}+방×${DEEP_REWARD.essPer} · 광석 ${DEEP_REWARD.oreBase}+방×${DEEP_REWARD.orePer}</b></div>
    ${best >= DEEP_TRADE_ROOM ? `<div class="row"><span>교역 마을</span><b style="color:#ff7ad9">개방됨 · 보급상 라온</b></div>` : `<div class="row"><span>교역 마을</span><span style="color:#8d82b4">제${DEEP_TRADE_ROOM}실 정복 시 개방</span></div>`}
    <div class="sec">다음 도전 · 제${next}실</div>
    <div class="row" style="align-items:center">
      <div style="flex:1"><b>${deepRoomDef(next).n}</b>
        <div style="font-size:9px;color:#8d82b4">${deepRoomDef(next).boss ? '레이드 보스' : deepRoomDef(next).elite ? '바알급 정예' : '일반 웨이브'} · 웨이브 ${deepWaveCount(next)}</div></div>
      <button class="btn gold" data-deepgo="${next}">입장</button>
    </div>
    <div class="sec">방 목록 <span style="color:#8d82b4">해금 ${deepRoomsUnlocked()} / ${DEEP_MAX}</span></div>
    ${Array.from({ length: DEEP_MAX }, (_, i) => rowHtml(i + 1)).join('')}
  `);
  $('mClose').onclick = closeModal;
  $('modalBox').querySelectorAll('[data-deep],[data-deepgo]').forEach(b => {
    b.onclick = () => { closeModal(); enterDeepRoom(+(b.dataset.deep || b.dataset.deepgo)); };
  });
}

// --- 2차 전직 / 상점 ---
function openNpc(key) {
  if (key === 'eldrin') openEldrin();
  else if (key === 'luna') openLuna();
  else if (key === 'thorgan') openThorgan();
  else if (key === 'raon') openRaon();
  else openQuest();
}

// 5번째 NPC — 지하 교역소의 보급상 라온 (2D 지하 보급상 가격 그대로)
function openRaon() {
  const potRow = (id, name, desc) => {
    const have = S.potions[id] || 0;
    const cost = { gold: 900, ess: 10 };
    return `<div class="row" style="align-items:center">
      <div style="flex:1"><b>${name}</b> <span style="color:#8d82b4">${have}/9</span>
        <div style="font-size:9px;color:#8d82b4">${desc} · ${costHtml(cost)}</div></div>
      <button class="btn gold" data-raonpot="${id}" ${have >= 9 || !canPay(cost) ? 'disabled' : ''}>구매</button>
    </div>`;
  };
  const bundleRow = (kind, name, cost) => {
    const have = kind === 'ess' ? (S.ess || 0) : (S.ore || 0);
    return `<div class="row" style="align-items:center">
      <div style="flex:1"><b>${name}</b> <span style="color:#8d82b4">보유 ${have}</span>
        <div style="font-size:9px;color:#8d82b4">${costHtml(cost)}</div></div>
      <button class="btn gold" data-raonmat="${kind}" ${canPay(cost) ? '' : 'disabled'}>구매</button>
    </div>`;
  };
  openModal(`
    <div class="mh"><h3>🧺 보급상 라온 <span style="font-size:11px">${walletLine()}</span></h3><button class="x" id="mClose">✕</button></div>
    <p style="font-size:10px;color:#b9aee2;margin:0 0 10px">"레이드에 들어가기 전엔 물자를 넉넉히 챙기게."</p>
    <div class="sec">비상 물약 <span style="color:#8d82b4">최대 9개</span></div>
    ${potRow('hp', '체력 물약', '최대 생명력의 45% 회복')}
    ${potRow('mp', '마나 물약', '최대 마나의 50% 회복')}
    <div class="sec">재료 꾸러미</div>
    ${bundleRow('ess', '정수 꾸러미 +50', { gold: 12000 })}
    ${bundleRow('ore', '광석 꾸러미 +50', { gold: 12000 })}`);
  $('mClose').onclick = closeModal;
  $('modalBox').querySelectorAll('[data-raonpot]').forEach(b => {
    b.onclick = () => {
      const id = b.dataset.raonpot;
      if ((S.potions[id] || 0) >= 9) { toast('9개까지 보유할 수 있습니다', 1200); return; }
      if (!pay({ gold: 900, ess: 10 })) return;
      S.potions[id] = (S.potions[id] || 0) + 1;
      sfx.potion(); syncHud(); markDirty(); openRaon();
    };
  });
  $('modalBox').querySelectorAll('[data-raonmat]').forEach(b => {
    b.onclick = () => {
      if (!pay({ gold: 12000 })) return;
      if (b.dataset.raonmat === 'ess') S.ess = (S.ess || 0) + 50;
      else S.ore = (S.ore || 0) + 50;
      sfx.gold(); syncHud(); markDirty(); openRaon();
    };
  });
}

function openEldrin() {
  const job = S.job;
  const c = clamp(S.circle || 1, 1, 9);
  const canJob = S.level >= JOB_LEVEL;
  const jobRow = f => `
    <div class="row" style="align-items:center;gap:8px">
      <div style="flex:1"><b style="color:${HERO_PAL[f][3]}">${JOB_INFO[f].name}</b>
      <div style="font-size:9px;color:#8d82b4">${JOB_INFO[f].desc}</div></div>
      <button class="btn ${job === f ? '' : 'gold'}" data-job="${f}" ${job === f ? 'disabled' : ''}>
        ${job === f ? '전직함' : '전직'}</button>
    </div>`;

  // 서클 승급 카드 (2D 엘드린 창과 같은 규칙)
  let circCard = '';
  if (c < 9) {
    const n = c + 1;
    const needLv = CIRC_LVL[n], needMast = CIRC_MAST[n];
    const lvOk = S.level >= needLv;
    const mastOk = (S.mast || 0) >= needMast;
    const pass = CIRC_PASS[n];
    const awake = CIRC_AWAKE.has(n);
    const frac = clamp((S.mast || 0) / needMast, 0, 1);
    circCard = `
      <div class="row" style="flex-direction:column;align-items:stretch;gap:6px">
        <div><b>${n}서클 · ${CIRC_TITLE[n]}</b>
          ${awake ? ' · <span style="color:#ffcf6e">새 속성 각성</span>' : ''}
          ${pass ? ` · <span style="color:#ffcf6e">${pass[0]}</span>` : ''}</div>
        <div style="font-size:9px;color:#a89dcc;line-height:1.6">
          마법 피해 +${(n - 1) * 12}% · 최대 마나 +${(n - 1) * 25} · 슬롯 ${CIRC_SLOTS[n]}칸
          ${pass ? `<br>${pass[0]}: ${pass[1]}` : ''}
          ${awake ? '<br>승급하면 새 속성을 하나 고를 수 있습니다.' : ''}
        </div>
        <div style="font-size:9px;color:#a89dcc">
          레벨 <span style="color:${lvOk ? '#9affc4' : '#ff9a9a'}">Lv.${needLv}</span> (지금 ${S.level})
          · 수련 <span style="color:${mastOk ? '#9affc4' : '#ff9a9a'}">${Math.floor(S.mast || 0)} / ${needMast}</span>
        </div>
        <div style="height:8px;background:#060a24;border:1px solid #000;position:relative">
          <i style="position:absolute;inset:0;transform-origin:left;transform:scaleX(${frac});
            background:linear-gradient(180deg,#c79bff,#5a35a8)"></i>
        </div>
        <button class="btn gold" style="width:100%" id="mCircle" ${lvOk && mastOk ? '' : 'disabled'}>서클 승급</button>
      </div>`;
  } else {
    circCard = `<div class="row" style="justify-content:center;color:#ffcf6e">9서클 · 초월자 — 모든 속성을 다룹니다</div>`;
  }

  // 속성 각성 (4·7서클 승급 직후 1회)
  let awakeCard = '';
  if ((S.affPend || 0) > 0) {
    awakeCard = `
      <div class="sec">새 속성 각성</div>
      <div style="font-size:10px;color:#a89dcc;margin-bottom:6px">
        다룰 속성 하나를 고르세요. 지금: ${(S.aff || []).map(e => (ELEMENT_BY_ID[e] || {}).name || e).join(', ')}
      </div>
      <div class="grid2">
        ${ELEMENTS.filter(e => !(S.aff || []).includes(e.id)).map(e =>
          `<button class="btn gold" data-awake="${e.id}" style="color:${e.color}">${e.name}</button>`).join('')}
      </div>`;
  }

  // 현재 다루는 속성 · 슬롯 상태
  const affTxt = (S.aff || []).map(e => (ELEMENT_BY_ID[e] || {}).name || e).join(' · ') || '없음';
  const slotTxt = (S.slots || []).filter(Boolean).length + ' / ' + CIRC_SLOTS[c] + '칸';

  openModal(`
    <div class="mh"><h3>🧙 마법사 엘드린</h3><button class="x" id="mClose">✕</button></div>
    <p style="font-size:10px;color:#b9aee2;margin:0 0 10px">"서클은 재물로 사는 게 아닐세. 마나를 쓰고 또 써서 심장에 고리를 새기는 걸세."</p>
    <div class="sec">서클</div>
    <div style="font-size:10px;color:#fff;margin-bottom:6px">
      현재 <b style="color:#ffcf6e">${c}서클 · ${CIRC_TITLE[c]}</b> · 슬롯 ${slotTxt} · 속성 ${affTxt}
    </div>
    ${circCard}
    ${awakeCard}
    <div class="sec">마법서 <span style="color:#8d82b4">2차 전직 마법은 전직으로 자동 습득</span></div>
    <div style="font-size:10px;color:#a89dcc;line-height:1.7">
      기본 5마법과 전직 마법은 서클·속성과 무관하게 사용할 수 있습니다.<br>
      전직 후에는 6·7·8 키에 전용 마법 3종이 장착됩니다.
    </div>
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
  const circBtn = $('mCircle');
  if (circBtn) circBtn.onclick = () => raiseCircle();
  $('modalBox').querySelectorAll('[data-awake]').forEach(b => {
    b.onclick = () => awakenElement(b.dataset.awake);
  });
}

const AURA_COLOR = ['', '#9ecbff', '#7fe0ff', '#7fe0a8', '#ffe27a', '#ffaa4a',
  '#ff7ad9', '#c79bff', '#ff5a7a', '#ffffff'];

// 서클 승급 — 레벨 + 수련치를 모두 채워야 한다 (2D와 동일)
function raiseCircle() {
  const c = clamp(S.circle || 1, 1, 9);
  if (c >= 9) return;
  const n = c + 1;
  if (S.level < CIRC_LVL[n] || (S.mast || 0) < CIRC_MAST[n]) {
    toast('레벨이나 수련치가 모자랍니다', 1600);
    sfx.err && sfx.err();
    return;
  }
  S.circle = n;
  S.mast = 0;
  // 새 속성 각성권 (4·7서클)
  if (CIRC_AWAKE.has(n)) S.affPend = (S.affPend || 0) + 1;
  // 슬롯 확장 (2D SLOTC)
  const want = CIRC_SLOTS[n];
  S.slots = S.slots || [];
  while (S.slots.length < want) S.slots.push(null);
  recalcStats(true);
  S.mp = S.maxMp;
  sfx.circle && sfx.circle();
  flash(0.4, AURA_COLOR[n] || '#c79bff');
  particles.spawn(S.pos.clone().setY(1.2), new THREE.Color(AURA_COLOR[n] || 0xc79bff), 44,
    { speed: 7, up: 7, life: 1.4, size: 2 });
  addShake(0.25);
  const pass = CIRC_PASS[n];
  toast(`${n}서클 승급! ${CIRC_TITLE[n]}${pass ? ` — ${pass[0]}` : ''}`, 3800);
  markDirty();
  syncHud();
  openEldrin();
}

// 속성 각성 — 4·7서클 승급 직후 한 번
function awakenElement(el) {
  if ((S.affPend || 0) <= 0) return;
  if (!ELEMENT_BY_ID[el]) return;
  S.aff = S.aff || [];
  if (S.aff.includes(el)) return;
  S.aff.push(el);
  S.affPend--;
  // 새 속성의 시작 마법서를 배우고 빈 슬롯에 넣어 준다 (2D와 같음)
  S.grim = S.grim || {};
  const starter = startSpellFor(el);
  if (starter) S.grim[starter] = S.grim[starter] || 1;
  S.slots = S.slots || [];
  const free = S.slots.slice(0, SLOT_MAX).indexOf(null);
  if (free >= 0 && starter) S.slots[free] = starter;
  else if (starter && S.slots.length < SLOT_MAX) S.slots.push(starter);
  recalcStats(true);
  markDirty();
  toast(`${ELEMENT_BY_ID[el].name} 속성 각성!`, 2600);
  flash(0.3, AURA_COLOR[S.circle] || '#c79bff');
  syncHud();
  openEldrin();
}

// 2D grantJobSpells — 전직하면 그 속성의 마법서를 전부 배우고 시작 마법을 장착한다
function grantJobSpells() {
  if (!S.job) return;
  const aff = Array.isArray(S.aff) ? S.aff.filter(el => ELEMENT_BY_ID[el]) : [];
  S.aff = [S.job, ...aff.filter(el => el !== S.job)];
  S.grim = S.grim || {};
  for (const sp of SPELLS) {
    const isJob = sp.o && sp.o.job === S.job;
    const isMain = sp.el === S.job && sp.c <= (S.circle || 1) && !(sp.o && sp.o.job);
    if (isJob || isMain) S.grim[sp.id] = S.grim[sp.id] || 1;
  }
  const starter = startSpellFor(S.job);
  if (starter && S.grim[starter]) {
    S.slots = S.slots || [];
    const n = CIRC_SLOTS[S.circle || 1] || SLOT_MAX;
    if (!S.slots.slice(0, n).includes(starter)) {
      const free = S.slots.slice(0, n).indexOf(null);
      if (free >= 0) S.slots[free] = starter;
    }
  }
  // 전직 전용 마법 3종은 뒤쪽 슬롯(6~8)에 자동 배치
  const jobs = SPELLS.filter(sp => sp.o && sp.o.job === S.job).slice(0, 3);
  S.slots = S.slots || [];
  jobs.forEach((sp, i) => {
    const at = 5 + i;
    if (S.slots[at] === sp.id) return;
    if (S.slots.includes(sp.id)) return;
    while (S.slots.length < SLOT_MAX) S.slots.push(null);
    S.slots[at] = sp.id;
  });
  recalcStats(true);
  markDirty();
}

function chooseJob(id) {
  if (!JOB_SKILLS[id]) return;
  S.job = id;
  S.cooldowns = {};
  grantJobSpells();
  updateHeroGear();
  buildSkillBar();
  sfx.level();
  flash(0.35, '#ffd36e');
  particles.spawn(S.pos.clone().setY(1.2), new THREE.Color(0xffd36e), 40, { speed: 8, up: 7, life: 1.3, size: 2 });
  addShake(0.25);
  toast(`2차 전직! ${JOB_INFO[id].name} — ${ELEMENT_BY_ID[id].name} 전용 마법을 배웠습니다`, 3600);
  syncHud();
  openEldrin();
}

// ---------------------------------------------------------------- 상점 공용 (2D와 같은 재화 규칙)
const STAT_RESET_GOLD = 100000;
function canPay(c) {
  return (S.gold || 0) >= (c.gold || 0) && (S.ess || 0) >= (c.ess || 0) && (S.ore || 0) >= (c.ore || 0);
}
function pay(c) {
  if (!canPay(c)) { toast('재화가 부족합니다', 1200); sfx.err(); return false; }
  S.gold -= c.gold || 0; S.ess -= c.ess || 0; S.ore -= c.ore || 0;
  return true;
}
// 비용 표시 — 골드/정수/광석을 한 줄로
function costHtml(c) {
  const p = [];
  if (c.gold) p.push(`${c.gold.toLocaleString()} G`);
  if (c.ess) p.push(`정수 ${c.ess}`);
  if (c.ore) p.push(`광석 ${c.ore}`);
  return p.join(' + ') || '무료';
}
function walletLine() {
  return `<span style="color:#ffcf6e">${S.gold.toLocaleString()} G</span>
    <span style="color:#b475ff">· 정수 ${S.ess || 0}</span>
    <span style="color:#d0a468">· 광석 ${S.ore || 0}</span>`;
}

function openLuna() {
  uiLuna.tab = uiLuna.tab || 'pot';
  const potRow = p => {
    const have = S.potions[p.id] || 0;
    const full = have >= 9;
    const craft = { gold: 20, ess: p.id === 'hp' ? 1 : 1 };
    return `<div class="row" style="align-items:center">
      <div style="flex:1"><b>${p.name}</b> <span style="color:#8d82b4">${have}/9</span>
        <div style="font-size:9px;color:#8d82b4">${p.heal ? (p.heal >= 999 ? 'HP 완전 회복' : `HP +${p.heal}`) : ''}${p.heal && p.mana ? ' · ' : ''}${p.mana ? (p.mana >= 999 ? 'MP 완전 회복' : `MP +${p.mana}`) : ''} · 제조 ${costHtml(craft)}</div></div>
      <div style="display:flex;gap:4px">
        <button class="btn" data-craft="${p.id}" ${full || !canPay(craft) ? 'disabled' : ''}>제조</button>
        <button class="btn gold" data-potion="${p.id}" ${full || S.gold < p.cost ? 'disabled' : ''}>구매 ${p.cost} G</button>
      </div>
    </div>`;
  };
  const tabBtn = (id, label) => `<button class="btn ${uiLuna.tab === id ? 'gold' : ''}" data-ltab="${id}">${label}</button>`;
  const head = `<div class="mh"><h3>⚗ 연금술사 루나 <span style="font-size:11px">${walletLine()}</span></h3><button class="x" id="mClose">✕</button></div>
    <div class="row" style="margin-bottom:8px">${tabBtn('pot', '물약')}${tabBtn('grim', '마법서')}</div>`;
  const body = uiLuna.tab === 'grim'
    ? `${grimShopHtml()}`
    : `<p style="font-size:10px;color:#b9aee2;margin:0 0 10px">"갓 끓인 물약이에요. 탑에 오르기 전에 넉넉히 챙겨 가요."</p>
      <div class="sec">물약 (Z: HP · X: MP) <span style="color:#8d82b4">최대 9개</span></div>
      ${POTIONS.map(potRow).join('')}
      <div class="sec">기타</div>
      <div class="row" style="align-items:center">
        <div style="flex:1"><b>스탯 초기화권</b> <span style="color:#8d82b4">보유 ${S.statReset || 0}개</span>
          <div style="font-size:9px;color:#8d82b4">찍은 능력치 포인트를 전부 돌려받습니다 (능력치 창에서 사용) · ${costHtml({ gold: STAT_RESET_GOLD })}</div></div>
        <button class="btn gold" data-buyreset="1" ${S.gold < STAT_RESET_GOLD ? 'disabled' : ''}>구매</button>
      </div>`;
  openModal(head + body);
  $('mClose').onclick = closeModal;
  $('modalBox').querySelectorAll('[data-ltab]').forEach(b => {
    b.onclick = () => { uiLuna.tab = b.dataset.ltab; openLuna(); };
  });
  $('modalBox').querySelectorAll('[data-potion]').forEach(b => {
    b.onclick = () => { buyPotion(b.dataset.potion); };
  });
  $('modalBox').querySelectorAll('[data-craft]').forEach(b => {
    b.onclick = () => craftPotion(b.dataset.craft);
  });
  const rb = $('modalBox').querySelector('[data-buyreset]');
  if (rb) rb.onclick = () => {
    if (!pay({ gold: STAT_RESET_GOLD })) return;
    S.statReset = (S.statReset || 0) + 1;
    sfx.circle(); toast('스탯 초기화권을 샀습니다', 1800);
    syncHud(); markDirty(); openLuna();
  };
  // 마법서 조작
  $('modalBox').querySelectorAll('[data-spc]').forEach(b => {
    b.onclick = () => { craftSpell(b.dataset.spc); };
  });
  $('modalBox').querySelectorAll('[data-spe]').forEach(b => {
    b.onclick = () => { enhanceSpell(b.dataset.spe); };
  });
  $('modalBox').querySelectorAll('[data-sps]').forEach(b => {
    b.onclick = () => { toggleSlot(b.dataset.sps); };
  });
  $('modalBox').querySelectorAll('[data-gf]').forEach(b => {
    b.onclick = () => { uiLuna.gf = b.dataset.gf; openLuna(); };
  });
}

// ---------------------------------------------------------------- 마법서 (2D grimList·craft·enh·slot)
const uiLuna = { tab: 'pot', gf: 'all' };

function grimShopHtml() {
  const els = spellTabElements(S);
  if (!els.includes(uiLuna.gf)) uiLuna.gf = 'all';
  // 슬롯 현황
  let slots = `<div class="row" style="gap:4px;margin-bottom:6px">`;
  for (let i = 0; i < SLOT_MAX; i++) {
    const id = (S.slots || [])[i];
    const sp = id ? SPELL_BY_ID[id] : null;
    slots += `<div style="flex:1;text-align:center;border:1px solid #4a3f78;border-radius:4px;padding:3px 0;
      font-size:8px;color:${sp ? spellColor(sp) : '#6a5f96'};background:${sp ? 'rgba(90,70,160,.25)' : 'transparent'}">
      <b>${SLOT_KEYS[i]}</b><br>${sp ? shortName(sp.n) : '—'}</div>`;
  }
  slots += `</div>`;

  const filters = ['all', ...els].map(el => {
    const nm = el === 'all' ? '전체' : (ELEMENT_BY_ID[el] || {}).name || '무속성';
    return `<button class="btn ${uiLuna.gf === el ? 'gold' : ''}" data-gf="${el}">${nm}</button>`;
  }).join('');

  const list = SPELLS.filter(sp => {
    if (uiLuna.gf !== 'all' && sp.el !== uiLuna.gf) return false;
    // 2차 전직 뒤에는 그 직업 마법만 보여 준다 (2D grimList와 같음)
    if (S.job && sp.el !== 'none' && sp.el !== S.job) return false;
    return true;
  }).sort((a, b) => a.c - b.c || (a.el < b.el ? -1 : 1));

  const rows = list.map(sp => {
    const lv = (S.grim || {})[sp.id] || 0;
    const canUse = spellCanUse(sp, S);
    const circleOk = spellCircleOk(sp, S);
    const slotI = (S.slots || []).indexOf(sp.id);
    const eq = slotI >= 0 && slotI < SLOT_MAX;
    const isJob = !!(sp.o && sp.o.job);
    const cc = craftCost(sp);
    const ec = lv ? spellEnhCost(sp, lv) : null;

    let btns = '';
    if (lv) {
      btns += `<button class="btn ${eq ? '' : 'gold'}" data-sps="${sp.id}">${eq ? `해제 (${slotI + 1})` : '장착'}</button>`;
      if (lv < 10) btns += `<button class="btn" data-spe="${sp.id}" ${canPay(ec) && canUse ? '' : 'disabled'}>강화</button>`;
      else btns += `<span class="gold" style="font-size:9px">최대</span>`;
    } else if (isJob) {
      btns += `<span class="gold" style="font-size:9px">전직으로 획득</span>`;
    } else {
      btns += `<button class="btn gold" data-spc="${sp.id}" ${canPay(cc) && canUse && circleOk ? '' : 'disabled'}>제작</button>`;
    }

    const costLine = (!lv && circleOk && !isJob) ? `<br>제작: ${costHtml(cc)}`
      : (lv && lv < 10 ? `<br>강화 → Lv.${lv + 1}: ${costHtml(ec)}` : '');
    const lock = (!circleOk && !lv) ? 'opacity:.45' : '';
    return `<div class="row" style="align-items:center;gap:6px;${lock}">
      <div style="width:22px;text-align:center;color:${spellColor(sp)}">${skillIcon(spellIcon(sp)).slice(0, 0)}<b style="font-size:10px">${sp.c}</b></div>
      <div style="flex:1;min-width:0">
        <b style="color:${spellColor(sp)}">${sp.n}</b>${lv ? ` <span class="gold">Lv.${lv}</span>` : ''}${!circleOk && !lv ? ` <span style="font-size:8px;color:#ff8a8a">${sp.c}서클 필요</span>` : ''}
        <div style="font-size:8px;color:#9a8fc4;line-height:1.5">${sp.d}<br>${KIND_N[sp.k]} · 마나 ${spellMpOf(sp, S.circle)} · 쿨 ${sp.cd}초${costLine}</div>
      </div>
      <div style="display:flex;gap:3px;flex-wrap:wrap;justify-content:flex-end;max-width:96px">${btns}</div>
    </div>`;
  }).join('');

  return `${slots}
    <div class="row" style="gap:3px;flex-wrap:wrap;margin-bottom:6px">${filters}</div>
    <div style="font-size:9px;color:#9a8fc4;margin-bottom:6px">마법서를 만들면 마법을 배웁니다. 같은 마법서를 강화하면 피해 +12%씩 오릅니다.</div>
    <div style="max-height:300px;overflow:auto">${rows || '<div style="color:#8d82b4;font-size:10px">표시할 마법이 없습니다.</div>'}</div>`;
}

function craftSpell(id) {
  const sp = SPELL_BY_ID[id];
  if (!sp) return;
  if (sp.o && sp.o.job) return sfx.err();
  if (!spellCanUse(sp, S)) { toast('이 속성은 아직 다룰 수 없습니다', 1400); return sfx.err(); }
  if ((S.circle || 1) < sp.c) { toast(`${sp.c}서클이 필요합니다`, 1400); return sfx.err(); }
  if (!pay(craftCost(sp))) return;
  S.grim = S.grim || {};
  S.grim[id] = 1;
  sfx.gold();
  toast(`마법서 제작: ${sp.n}`, 1600);
  // 2D처럼 빈 슬롯이 있으면 바로 장착
  S.slots = S.slots || [];
  const free = S.slots.slice(0, SLOT_MAX).indexOf(null);
  if (free >= 0) S.slots[free] = id;
  else if (S.slots.length < SLOT_MAX) S.slots.push(id);
  buildSkillBar(); syncMobileSlots(); syncHud(); markDirty();
  openLuna();
}

function enhanceSpell(id) {
  const sp = SPELL_BY_ID[id];
  if (!sp) return;
  const lv = (S.grim || {})[id] || 0;
  if (!lv || lv >= 10) return sfx.err();
  if (!spellCanUse(sp, S)) return sfx.err();
  if (!pay(spellEnhCost(sp, lv))) return;
  S.grim[id] = lv + 1;
  sfx.gold();
  toast(`${sp.n} Lv.${S.grim[id]} — 피해 +12%`, 1600);
  buildSkillBar(); syncHud(); markDirty();
  openLuna();
}

function toggleSlot(id) {
  const sp = SPELL_BY_ID[id];
  if (!sp) return;
  if (!spellCanUse(sp, S)) { toast('2차 전직 후에는 선택 속성의 마법만 쓸 수 있습니다', 1600); return sfx.err(); }
  S.slots = S.slots || [];
  const i = S.slots.indexOf(id);
  if (i >= 0 && i < SLOT_MAX) { S.slots[i] = null; }
  else {
    if (i >= 0) S.slots[i] = null;
    let free = S.slots.slice(0, SLOT_MAX).indexOf(null);
    if (free < 0) { toast('빈 슬롯이 없습니다. 다른 마법을 먼저 해제하세요', 1600); return sfx.err(); }
    S.slots[free] = id;
  }
  sfx.gold();
  buildSkillBar(); syncMobileSlots(); syncHud(); markDirty();
  openLuna();
}


function craftPotion(id) {
  const p = POTIONS.find(x => x.id === id);
  if (!p) return;
  if ((S.potions[id] || 0) >= 9) { toast('9개까지 보유할 수 있습니다', 1200); return; }
  if (!pay({ gold: 20, ess: 1 })) return;
  S.potions[id] = (S.potions[id] || 0) + 1;
  sfx.potion(); syncHud(); markDirty();
  if ($('modal').classList.contains('show')) openLuna();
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
    const up = it ? (it.up || 0) : 0;
    const max = up >= MAX_UP;
    const rate = Math.round(enhRate(up) * 100);
    const cost = it ? enhCost(it) : 0;
    const dRate = Math.round(destroyRate(up) * 100);
    return `<div class="row" style="align-items:center">
      <div style="flex:1"><b class="${it ? RARITY[it.rarity].css : ''}">${it ? it.name : SLOT_LABEL[k] + ' 없음'}
        ${it && up ? ` <span style="color:#ffcf6e">+${up}</span>` : ''}</b>
        <div style="font-size:9px;color:#8d82b4">${it
          ? (max ? '최대 강화' : `+${up + 1} 성공 ${rate}%${dRate ? ` · 실패 시 파괴 ${dRate}%` : enhDrop(up) ? ' · 실패 시 -1단계' : ' · 실패해도 유지'}`)
          : '장비를 먼저 장착하세요'}</div></div>
      <button class="btn gold" data-enh="${k}" ${!it || max || S.gold < cost ? 'disabled' : ''}>${max ? 'MAX' : cost + ' G'}</button>
    </div>`;
  };
  const scrollRow = (lower) => {
    const cost = 10000 * (lower ? 2 : 1);
    const have = lower ? (S.epotScroll || 0) : (S.potScroll || 0);
    return `<div class="row" style="align-items:center">
      <div style="flex:1"><b>${lower ? '아랫잠' : '윗잠'} 변경 스크롤</b>
        <div style="font-size:9px;color:#8d82b4">장비 잠재 3줄 재설정 · 보유 ${have}개</div></div>
      <button class="btn gold" data-scroll="${lower ? 'epot' : 'pot'}" ${S.gold < cost ? 'disabled' : ''}>${cost} G</button>
    </div>`;
  };
  // 장비 제작 (2D: 골드 80 + 아이템레벨×25, 광석 4 + (레벨>>1))
  const il = Math.max(1, S.deepest || 1);
  const forgeCost = { gold: 80 + il * 25, ore: 4 + (il >> 1) };
  const forgeRow = k => `<button class="btn" data-forge="${k}" ${canPay(forgeCost) ? '' : 'disabled'}>${SLOT_LABEL[k]}</button>`;
  // 파괴 방지권 (2D: gold 3000 + maxFloor*200, ess 30)
  const protCost = { gold: 3000 + (S.deepest || 1) * 200, ess: 30 };
  openModal(`
    <div class="mh"><h3>🔨 대장장이 토르간 <span style="font-size:11px">${walletLine()}</span></h3><button class="x" id="mClose">✕</button></div>
    <p style="font-size:10px;color:#b9aee2;margin:0 0 10px">"쇠는 두드릴수록 강해진다. 다만 두드리다 부러질 수도 있지."</p>
    <div class="sec">장비 제작 <span style="color:#8d82b4">아이템 레벨 ${il} · 고급 이상</span></div>
    <div class="row" style="align-items:center">
      <div style="flex:1"><b>제작 비용</b>
        <div style="font-size:9px;color:#8d82b4">${costHtml(forgeCost)} · 슬롯을 고르세요</div></div>
      <div style="display:flex;gap:4px">${['robe', 'staff', 'ring'].map(forgeRow).join('')}</div>
    </div>
    <div class="sec">파괴 방지권 <span style="color:#8d82b4">보유 ${S.prot || 0}개</span></div>
    <div class="row" style="align-items:center">
      <div style="flex:1"><b>${S.useProt ? '사용 중' : '사용 안 함'}</b>
        <div style="font-size:9px;color:#8d82b4">+10부터 파괴될 때 대신 깨지고 장비는 1단계만 내려갑니다 · ${costHtml(protCost)}</div></div>
      <div style="display:flex;gap:4px">
        <button class="btn ${S.useProt ? 'gold' : ''}" data-prot="toggle">${S.useProt ? '켜짐' : '꺼짐'}</button>
        <button class="btn" data-prot="buy" ${canPay(protCost) ? '' : 'disabled'}>구매</button>
      </div>
    </div>
    <div class="sec">장비 강화 <span style="color:#8d82b4">최대 +${MAX_UP} · +6부터 실패하면 -1단계 · +10부터 파괴 위험</span></div>
    ${['staff', 'robe', 'ring'].map(slotRow).join('')}
    <div class="sec">잠재능력 스크롤</div>
    ${scrollRow(false)}${scrollRow(true)}
    <div style="font-size:9px;color:#8d82b4;margin-top:10px">잠재는 가방에서 장비를 눌러 스크롤을 사용하세요.</div>`);
  $('mClose').onclick = closeModal;
  $('modalBox').querySelectorAll('[data-enh]').forEach(b => {
    b.onclick = () => enhanceEquipped(b.dataset.enh);
  });
  $('modalBox').querySelectorAll('[data-scroll]').forEach(b => {
    b.onclick = () => buyPotScroll(b.dataset.scroll === 'epot');
  });
  $('modalBox').querySelectorAll('[data-forge]').forEach(b => {
    b.onclick = () => forgeEquip(b.dataset.forge);
  });
  $('modalBox').querySelectorAll('[data-prot]').forEach(b => {
    b.onclick = () => {
      if (b.dataset.prot === 'toggle') {
        S.useProt = !S.useProt;
        toast(S.useProt ? '파괴 방지권을 켰습니다' : '파괴 방지권을 껐습니다', 1500);
      } else {
        if (!pay(protCost)) return;
        S.prot = (S.prot || 0) + 1;
        toast(`파괴 방지권을 샀습니다 · 보유 ${S.prot}개`, 1800);
      }
      syncHud(); markDirty(); openThorgan();
    };
  });
}

// 장비 제작 — 2D와 같은 비용, 고급 이상 보장
function forgeEquip(slot) {
  if (S.inventory.length >= 24) { toast('가방이 가득 찼습니다', 1400); sfx.err(); return; }
  const il = Math.max(1, S.deepest || 1);
  if (!pay({ gold: 80 + il * 25, ore: 4 + (il >> 1) })) return;
  const it = makeItem(il, 1, slot);
  S.inventory.push(it);
  sfx.level();
  toast(`제작 완료: [${RARITY[it.rarity].n}] ${it.name}`, 2200);
  syncHud(); markDirty();
  if ($('modal').classList.contains('show')) openThorgan();
}

// 강화 — 성공/실패/파괴 (2D 확률표 그대로)
function enhanceEquipped(k) {
  const it = S.equip[k];
  if (!it) return;
  const up = it.up || 0;
  if (up >= MAX_UP) return;
  const cost = enhCost(it);
  if (S.gold < cost) { toast('골드가 부족합니다', 1200); return; }
  S.gold -= cost;
  const rate = enhRate(up);
  if (Math.random() < rate) {
    it.up = up + 1;
    toast(`강화 성공! ${it.name} +${it.up}`, 2200);
    sfx.level();
    flash(0.2, '#ffcf6e');
  } else if (up >= 10 && Math.random() < destroyRate(up)) {
    // +10부터는 실패 시 장비가 부서진다 — 방지권을 켜 두면 대신 깨진다
    if (S.useProt && (S.prot || 0) > 0) {
      S.prot--;
      it.up = Math.max(0, up - 1);
      toast(`방지권이 대신 깨졌습니다 — ${it.name} +${it.up} (남은 ${S.prot}개)`, 2600);
      sfx.err();
      flash(0.25, '#ffcf6e');
    } else {
      S.equip[k] = null;
      toast(`${it.name}이(가) 부서졌습니다…`, 2800);
      sfx.death();
      flash(0.3, '#ff2a3a');
    }
  } else if (enhDrop(up)) {
    it.up = up - 1;
    toast(`강화 실패 — ${it.name} +${it.up}로 내려갔습니다`, 2400);
    sfx.err();
  } else {
    toast('강화 실패 — 단계는 그대로입니다', 2000);
    sfx.err();
  }
  recalcStats(true); updateHeroGear(); syncHud();
  markDirty();
  if ($('modal').classList.contains('show')) openThorgan();
}

function buyPotScroll(lower) {
  const cost = 10000 * (lower ? 2 : 1);
  if (S.gold < cost) { toast('골드가 부족합니다', 1200); return; }
  S.gold -= cost;
  if (lower) S.epotScroll = (S.epotScroll || 0) + 1;
  else S.potScroll = (S.potScroll || 0) + 1;
  sfx.potion();
  toast(`${lower ? '아랫잠' : '윗잠'} 변경 스크롤을 샀습니다 · 보유 ${lower ? S.epotScroll : S.potScroll}개`, 2200);
  syncHud(); markDirty();
  if ($('modal').classList.contains('show')) openThorgan();
}

// 스크롤 사용 — 해당 잠재 3줄을 다시 굴린다
function usePotScroll(it, lower) {
  if (!it) return;
  const have = lower ? (S.epotScroll || 0) : (S.potScroll || 0);
  if (have <= 0) { toast('스크롤이 없습니다', 1200); return; }
  if (lower) S.epotScroll--; else S.potScroll--;
  const grade = potGrade(it);
  if (lower) it.epot = rollPotential(it, true, grade);
  else it.pot = rollPotential(it, false, grade);
  sfx.circle();
  recalcStats(true); syncHud(); markDirty();
  toast(`${lower ? '아랫잠' : '윗잠'}을 다시 뽑았습니다`, 1800);
  openItemDetail(it);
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
      deepest: S.deepest, underdeepBestRoom: S.underdeepBestRoom,
    }));
  } catch (e) {}
}
setInterval(() => { if (S.mode === "playing" || S.mode === "paused") { saveRun(); markDirty(); } }, 6000);

function startRun(fresh = true) {
  initAudio();
  if (fresh) {
    S.level = 1; S.xp = 0; S.xpNext = xpToNext(1); S.gold = 0; S.statPoints = 0;
    S.spent = { atk: 0, hp: 0, crit: 0 };
    S.equip = { staff: null, robe: null, ring: null };
    S.inventory = [];
    S.hp = 100; S.mp = 60;
    S.runTime = 0; S.kills = 0; S.cooldowns = {};
    S.job = null;
    S.potions = { hp: 2, mp: 2, full: 0 };
    S.ess = 0; S.ore = 0; S.potScroll = 0; S.epotScroll = 0; S.statReset = 0; S.prot = 0; S.useProt = true;
    S.deepest = 1; S.bounty = 0;
    S.underdeepBestRoom = 0; S.room = 0; S.deepWave = null; S.deepCleared = false;
    S.floor = debugFloor || 1;
    // 서클·속성은 캐릭터 생성 시 고른 값을 유지한다
    S.circle = 1; S.mast = 0; S.affPend = 0;
    S.aff = S.aff && S.aff.length ? S.aff : ['ice'];
    S.slots = S.slots && S.slots.length ? S.slots : [null, null, null, null, null, null, null, null];
    S.grim = S.grim || { arrow: 1 };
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
    if (JOB_SKILLS[j]) { S.job = j; grantJobSpells(); updgradeAfterJob(); }
  }
  if (params.has('talk')) {
    const t = params.get('talk');
    setTimeout(() => {
      openNpc(t === '1' ? (nearNpc?.key || 'eldrin') : t);
      // 화면 확인용: 루나의 마법서 탭을 바로 연다 (?tab=grim)
      if (params.get('tab')) { uiLuna.tab = params.get('tab'); openLuna(); }
    }, 220);
  }
  toast('아케인 마을 — NPC에게 다가가 F로 대화 · 탑 입구로 가면 던전', 4000);
  syncHud();
}

function updgradeAfterJob() {
  updateHeroGear();
  buildSkillBar();
  syncMobileSlots();
}

function restart() {
  S.mode = 'playing';
  $('dead').classList.remove('show');
  hero.rotation.set(0, 0, 0); hero.position.y = 0;
  S.hp = S.maxHp; S.mp = S.maxMp;
  S.camPos = null;
  enterDungeon(Math.max(1, Math.min(100, S.deepest || 1)));
}

// 쓰러진 뒤 — 마을로 돌아가기 (레벨·장비 유지, 2D와 같은 흐름)
function backToTown() {
  S.mode = 'playing';
  $('dead').classList.remove('show');
  hero.rotation.set(0, 0, 0); hero.position.y = 0;
  if (DUEL.DU.on) DUEL.endDuel('quit', true);
  S.hp = S.maxHp; S.mp = S.maxMp;
  S.kills = 0; S.killGoal = 9;
  enterTown(false);
  saveRun(); saveRunCloudNow();
  toast('마을로 돌아왔습니다', 2400);
}

$('bRetry').onclick = () => backToTown();
$('bDeadTower').onclick = () => restart();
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
if (params.has('mark')) document.title = 'MODLOADED';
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
  fpsFrames++;
  const raw = (now - last) / 1000;
  last = now;
  // fixed 60Hz logic steps so slow render devices still play at the right speed
  acc += Math.min(raw, 0.25);
  const STEP = 1 / 60;
  let steps = 0;
  while (acc >= STEP && steps < 5) {
    acc -= STEP; steps++;
    if (S.mode === 'playing' || S.mode === 'title' || S.mode === 'dead') {
      try { tick(STEP); }
      catch (err) {
        if (!window.__TICK_ERR) {
          window.__TICK_ERR = 1;
          const box = document.getElementById('bootErr');
          if (box) { box.style.display = 'block'; box.textContent = 'TICK FAIL: ' + ((err && err.stack) || err); }
          console.error('[tick]', err);
        }
      }
    }
  }
  if (steps === 5) acc = 0;
  const T = now / 1000;
  $('danger').style.boxShadow = S.mode === 'playing' && S.hp / S.maxHp < 0.3 && S.hp > 0
    ? `inset 0 0 ${70 + Math.sin(T * 5) * 30}px rgba(255,30,50,${0.35 - S.hp / S.maxHp * 0.4})` : 'inset 0 0 0 rgba(0,0,0,0)';
  // 실명 — 2D처럼 화면 가장자리만 어둡게 남기고 시야를 좁힌다
  const blind = S.mode === 'playing' ? Math.min(1, S.db.blind || 0) : 0;
  const bv = document.getElementById('blindFx');
  if (bv) {
    const a = blind * 0.92;
    bv.style.opacity = a;
    bv.style.display = a > 0.02 ? 'block' : 'none';
  }
  renderer.render(scene, camera);
  if (now - fpsT > 1000) {
    const fps = Math.round(fpsFrames * 1000 / (now - fpsT));
    const el = document.getElementById('fps');
    if (el) el.textContent = `${fps} FPS · ${renderer.info.render.calls} calls · ${renderer.info.render.triangles} tris · ${enemies.length} 적 · ${canvas.width}×${canvas.height}`;
    fpsFrames = 0; fpsT = now;
  }
}

function tick(dt) {
  const T = performance.now() / 1000;
  if (S.hitstop > 0) { S.hitstop -= dt; dt *= 0.15; }
  animateRoom(getRoom(), T, dt, camera);
  updateModels(dt);
  if (S.mode === 'playing') {
    updatePlayer(dt);
    if (S.zone === 'town') {
      updateTown(dt);
      animateTown(townGroup, camera, T, dt);
      updateCamera(dt);
      particles.update(dt, camera);
      tele.update(dt);
      MULTI.update(dt);
    } else if (S.zone === 'duel') {
      DUEL.update(dt);
      updateCamera(dt);
      particles.update(dt, camera);
      tele.update(dt);
    } else {
      updateEnemies(dt);
      updateProjectiles(dt);
      updatePickups(dt);
      updateSpellFx(dt);
      updateDebuffs(dt);
      if (S.zone === 'underdeep') updateDeep(dt);
      else updateFloorLogic(dt);
      updateCamera(dt);
      particles.update(dt, camera);
      tele.update(dt);
      MULTI.update(dt);
    }
  } else {
    if (view === 'third') camYaw += dt * 0.08;
    updateCamera(dt);
    particles.update(dt, camera);
  }
  impacts.update(dt, camera);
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
MULTI.attach(scene);
DUEL.attach(scene);
SPELLFX.attach(scene);
// 마법 엔진이 게임 내부를 쓰도록 연결 (순환 import 회피)
SPELLFX.setHooks({
  state: () => S,
  targets: () => (S.boss ? [...enemies, S.boss].filter(Boolean) : enemies.filter(Boolean)),
  damage: (e, dmg, color, crit, knock, src) => damageEnemy(e, dmg, color, crit, knock, src),
  fireProjectile: (o, d, opt) => fireProjectile(o, d, opt),
  nearestEnemy: (maxD, from) => {
    if (!from) return nearestEnemy(maxD);
    let best = null, bd = (maxD || 26) ** 2;
    for (const e of (S.boss ? [...enemies, S.boss] : enemies)) {
      if (!e || e.dead) continue;
      const dd = (e.g.position.x - from.x) ** 2 + (e.g.position.z - from.z) ** 2;
      if (dd < bd) { bd = dd; best = e; }
    }
    return best;
  },
  particles,
  impact: (pos, color, size, big) => impacts.spawn(pos, color, size, big),
  telegraph: (x, z, r, dur, col) => tele.show(x, z, r, dur, typeof col === 'number' ? col : 0xff5a3d),
  toast, flash, addShake, hitstop,
  sfx: (k) => { if (typeof sfx[k] === 'function') sfx[k](); },
  floatText,
  gainMast,
  aimFromPointer,
  syncSkillCds: () => syncSkillCds(),
  syncHud: () => syncHud(),
});

requestAnimationFrame(loop);

// expose a couple of helpers for the modal close button
window.__closeModal = closeModal;

// test hooks (only reachable from this page's own console/automation)
window.__arcane = { S, enemies, spawnDeepBoss: k => spawnDeepBoss(k), spawnEnemy: (t, x, z) => spawnEnemy(t, x, z, false) };

// ---- 자동 업데이트: 새 버전 배포 감지 시 안전할 때(타이틀/마을/사망) 새로고침 ----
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
  check(); setInterval(check, 90000);
  setInterval(() => { if(pending && safe()) location.reload(); }, 3000);
})();

// ---------------------------------------------------------------- 계정 화면
// 2D와 같은 흐름: 로그인 → 캐릭터 확인 → (처음이면) 속성 선택 → 시작
const UI = {
  auth: $('authPanel'), char: $('charPanel'), pick: $('pickPanel'),
  msg: $('auMsg'), charMsg: $('charMsg'), pickMsg: $('pickMsg'),
};
function setMsg(el, text, ok = false) {
  if (!el) return;
  el.textContent = text || '';
  el.className = ok ? 'ok' : '';
}

function showScreen(which) {
  UI.auth.hidden = which !== 'auth';
  UI.char.hidden = which !== 'char';
  UI.pick.hidden = which !== 'pick';
}

function refreshAccountUI() {
  if (!loggedIn()) { showScreen('auth'); return; }
  const nm = Session.auth.name || Session.auth.u;
  $('whoami').textContent = `${nm}(으)로 로그인됨${Session.auth.dev ? ' · 개발자 계정' : ''}`;
  $('bCont').hidden = !Session.hasChar;
  $('bNewChar').hidden = !!Session.hasChar;
  if (Session.hasChar) $('bCont').textContent = `이어하기 · Lv.${S.level}`;
  else $('bNewChar').textContent = `${nm} · 캐릭터 만들기`;
  showScreen('char');
}

function buildPickGrid() {
  $('pickGrid').innerHTML = ELEMENTS.map(e => {
    return `<button class="pk" data-el="${e.id}">
      <b style="color:${e.color}">${e.name}</b>
      <span>${e.desc}<br>시작 마법: ${START_SKILL[e.id]}</span>
    </button>`;
  }).join('');
}

async function doAuth(kind) {
  const u = $('auU').value.trim();
  const p = $('auP').value;
  if (!NICK_RE.test(u)) { setMsg(UI.msg, '닉네임은 한글·영문·숫자·_ 2~12글자예요'); return; }
  if (kind === 'register' && !pwOk(p)) { setMsg(UI.msg, '비밀번호는 8글자 이상, 영문과 숫자를 섞어 주세요'); return; }
  if (!p) { setMsg(UI.msg, '비밀번호를 입력해 주세요'); return; }
  setMsg(UI.msg, kind === 'login' ? '로그인 중…' : '계정 만드는 중…', true);
  $('bLogin').disabled = true; $('bReg').disabled = true;
  const r = kind === 'login' ? await login(u, p) : await register(u, p);
  $('bLogin').disabled = false; $('bReg').disabled = false;
  if (!r.ok) {
    setMsg(UI.msg, r.err === 'net'
      ? '서버에 연결할 수 없어요. 인터넷을 확인해 주세요'
      : (r.err || '실패했어요'));
    return;
  }
  setMsg(UI.msg, '');
  $('auP').value = '';
  revive();
  if (r.save) {
    applySave(r.save, S);
    recalcStats();
    syncHud();
  }
  refreshAccountUI();
}

function pickElement(el) {
  const e = ELEMENT_BY_ID[el];
  if (!e) return;
  S.aff = [el];
  const starter = startSpellFor(el);
  S.grim = { arrow: 1, [starter]: 1 };
  S.slots = [starter, null, null, null, null, null, null, null];
  S.circle = 1;
  S.spell = null;
  recalcStats(true);
  startRun(false);
  markDirty();
  pushSave(S, true);
  $('start').style.display = 'none';
}

$('bLogin').onclick = () => doAuth('login');
$('bReg').onclick = () => doAuth('register');
$('auP').addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') doAuth('login'); });
$('auU').addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') $('auP').focus(); });
$('bCont').onclick = () => { startRun(false); $('start').style.display = 'none'; };
$('bNewChar').onclick = () => { buildPickGrid(); showScreen('pick'); };
$('bPickBack').onclick = () => refreshAccountUI();
$('pickGrid').addEventListener('click', (e) => {
  const b = e.target.closest('.pk');
  if (b) pickElement(b.dataset.el);
});
$('bOut').onclick = async () => {
  await logout();
  try { localStorage.removeItem(SAVE_KEY); } catch {}
  location.reload();
};

// 저장: 15초마다 + 창 닫을 때 (2D와 같은 주기)
setInterval(() => { if (S.mode === 'playing' || S.mode === 'paused') pushSave(S); }, 15000);
addEventListener('beforeunload', () => { if (S.mode !== 'title') pushSave(S, true); });
// 휴대폰·아이패드는 창을 닫을 때 beforeunload가 안 올 때가 많다 → 화면이 가려질 때 바로 저장
document.addEventListener('visibilitychange', () => { if (document.hidden && S.mode !== 'title') pushSave(S, true); });
addEventListener('pagehide', () => { if (S.mode !== 'title') pushSave(S, true); });

// 저장이 멈췄을 때(다른 기기에서 로그인 · 서버가 거부) 화면에 크게 알린다
(() => {
  const bar = document.createElement('div');
  bar.id = 'saveWarn';
  bar.style.cssText = 'position:fixed;left:50%;top:8px;transform:translateX(-50%);z-index:60;display:none;'
    + 'background:#3a0d14;border:2px solid #ff6a7a;color:#fff;padding:8px 12px;border-radius:10px;font-size:13px;'
    + 'box-shadow:0 4px 18px rgba(0,0,0,.6);max-width:92vw;text-align:center';
  document.body.appendChild(bar);
  let shownWhy = '';
  const relogin = async () => {
    const nick = (Session.auth && Session.auth.name) || $('auU').value || '';
    const pw = prompt(`저장을 다시 켜려면 비밀번호를 입력하세요 (${nick})`);
    if (!pw) return;
    const r = await login(nick, pw);
    if (!r.ok) { toast(r.err === 'net' ? '서버에 연결할 수 없어요' : (r.err || '로그인 실패'), 2200); return; }
    // 지금 하던 진행을 그대로 서버에 올린다 (서버의 옛 저장으로 되돌리지 않는다)
    revive(); Session.hasChar = true; markDirty();
    const s2 = await pushSave(S, true);
    toast(s2 && s2.ok ? '저장이 다시 켜졌어요' : '저장 실패 — 잠시 뒤 다시 시도돼요', 2200);
    bar.style.display = 'none';
  };
  setInterval(() => {
    if (S.mode === 'title') { bar.style.display = 'none'; return; }
    if (isDead()) {
      bar.innerHTML = '⚠ 다른 곳에서 로그인해서 이 화면의 저장이 멈췄어요 <button id="saveRe" style="margin-left:8px;padding:4px 10px;border-radius:8px;border:1px solid #fff;background:#7a1c2a;color:#fff;font:inherit">다시 로그인</button>';
      bar.style.display = 'block';
      $('saveRe').onclick = relogin;
    } else if (cloud.lastWhy && Date.now() - (cloud.badAt || 0) < 20000) {
      if (shownWhy !== cloud.lastWhy) { shownWhy = cloud.lastWhy; console.warn('[save] 서버 거부:', cloud.lastWhy); }
      bar.textContent = '⚠ 서버가 저장을 거부했어요: ' + cloud.lastWhy;
      bar.style.display = 'block';
    } else bar.style.display = 'none';
  }, 1500);
})();

async function bootAccount() {
  // 테스트/자동 실행(?play, ?selftest)은 계정 없이 로컬로 돈다
  if (params.has('play') || params.has('selftest')) { refreshAccountUI(); return; }
  const a = loadStoredAuth();
  if (!a) { refreshAccountUI(); return; }
  setMsg(UI.msg, '서버에서 불러오는 중…', true);
  const r = await reload();
  if (r.ok) {
    if (r.save) { applySave(r.save, S); recalcStats(); syncHud(); }
    refreshAccountUI();
  } else {
    clearAuth();
    refreshAccountUI();
    setMsg(UI.msg, '다시 로그인해 주세요');
  }
}


// 계정 화면 부팅 (로그인 상태면 서버에서 캐릭터를 불러온다)
if (!params.has('play') && !params.has('selftest')) {
  // ?pick 으로는 계정 없이 속성 선택 화면만 확인할 수 있다 (검사용)
  if (params.has('pick')) {
    buildPickGrid(); showScreen('pick');
    // ?pick&el=ice 로 속성 선택 로직만 바로 검사한다 (자동화용)
    if (params.get('el')) setTimeout(() => pickElement(params.get('el')), 300);
  }
  else bootAccount();
}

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
      document.title = 'PLAYFAIL ' + ((err && err.message) || err);
      const box = document.getElementById('bootErr');
      if (box) { box.style.display = 'block'; box.textContent = 'PLAY FAIL: ' + ((err && err.stack) || err); }
    }
    if (params.has('cast')) {
      const list = (params.get('cast') || '').split(',').filter(Boolean);
      list.forEach((n, k) => {
        setTimeout(() => { try { castJobSkill(+n - 6); } catch {} }, 400 + k * 700);
      });
    }
    // 검사용: 장비를 만들어 가방/대장장이 화면을 바로 띄운다 (?inv, ?forge)
    const demo = params.get('demo');
    if (demo) {
      setTimeout(() => {
        try {
          for (const r of [5, 4, 2, 0]) S.inventory.push(makeItem(12 + r * 3, r, rollSlot()));
          S.inventory.forEach(it => { it.up = Math.min(3, it.rarity); });
          // 화면 확인용: 지팡이·로브·반지를 실제로 착용해 둔다
          for (const k of ['staff', 'robe', 'ring']) {
            const idx = S.inventory.findIndex(i => i.slot === k && !S.equip[k]);
            if (idx >= 0) { S.equip[k] = S.inventory.splice(idx, 1)[0]; S.equip[k].rarity = k === 'staff' ? 5 : 4; }
            if (!S.equip[k]) S.equip[k] = makeItem(30, k === 'staff' ? 5 : 4, k);
            S.equip[k].up = k === 'staff' ? 9 : 4;
          }
          recalcStats(true);
          S.gold = 250000;
          S.ess = 60; S.ore = 40;
          if (params.has('best')) S.underdeepBestRoom = Math.min(20, +(params.get('best') || 0));
          if (demo === 'forge') openThorgan();
          else if (demo === 'raon') openRaon();
          else if (demo === 'deep') openDeepPanel();
          else if (demo === 'deeproom') enterDeepRoom(+(params.get('room') || 5));
          else if (demo === 'tower') openTower();
          else if (demo === 'social') { MULTI.openSocial(); }
          else if (demo === 'dead') { S.floor = 9; S.gold = 12000; die(); }
          else if (demo === 'debuff') {
            enterDeepRoom(+(params.get('room') || 5));
            applyDebuff('poison', 6); applyDebuff('burn', 5);
            applyDebuff('curse', 8); applyDebuff('silence', 4);
            updateDebuffs(0.05);
          }
          else if (demo === 'duel') {
            enterTown(false);
            DUEL.startDuel({ nick: '도전자', el: 'fire', side: 1 });
            S.mode = 'playing';
            DUEL.update(0.02);
          }
          else openInventory();
        } catch (e) { console.error('[demo]', e); }
      }, 500);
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
      ok('town has 5 npcs', townGroup && townGroup.userData.npcs.length === 5, townGroup ? townGroup.userData.npcs.map(n => n.key).join(',') : 'no town');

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
      openNpc('raon'); ok('raon shop opens', $('modal').classList.contains('show')); closeModal();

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
      ok('job applied + skills equip', S.job === 'fire' && jobSkills().length === 3, S.job + ' ' + jobSkills().map(s => s.n).join('/'));
      const jobSlots = (S.slots || []).slice(5, 8);
      ok('job spells auto-slotted', jobSlots.filter(Boolean).length === 3, jobSlots.join(','));
      ok('job grants grim', !!S.grim.jfNova && !!S.grim.jfMeteor && !!S.grim.jfPhoenix, Object.keys(S.grim).length + ' books');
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

      // ---- 6등급 · 잠재 · 강화 (2D 규칙)
      let clipped = 0;
      for (let i = 0; i < 60; i++) { const it = makeItem(20, i % 6, 'staff'); if (it.rarity > 5) clipped++; }
      ok('rarity stays 0..5', clipped === 0, 'over ' + clipped);
      const mit = makeItem(50, 5, 'staff');
      ok('mythic rarity exists', RARITY[5] && RARITY[5].n === '신화' && mit.rarity === 5, 'r ' + mit.rarity);
      ok('item has both potentials', !!mit.pot && !!mit.epot
        && mit.pot.lines.length === 3 && mit.epot.lines.length === 3);
      ok('potential grade follows rarity', potGrade(mit) === 3 && potGrade(makeItem(1, 0, 'ring')) === 0);
      const p0 = makeItem(30, 2, 'staff');
      const beforePot = p0.pot.lines.map(l => l.v).join(',');
      p0.pot = rollPotential(p0, false, potGrade(p0));
      ok('reroll changes lines', p0.pot.lines.length === 3, beforePot + ' -> ' + p0.pot.lines.map(l => l.v).join(','));
      S.equip.staff = makeItem(10, 4, 'staff');
      S.equip.robe = null; S.equip.ring = null;
      recalcStats(true);
      const atkNoUp = S.atk;
      S.equip.staff.up = 5; recalcStats(true);
      ok('enhancement scales item stats', S.atk > atkNoUp, atkNoUp.toFixed(1) + ' -> ' + S.atk.toFixed(1));
      S.equip.staff.pot = { g: 3, lines: [{ k: 'pow', v: 10 }, { k: 'critD', v: 10 }, { k: 'def', v: 10 }] };
      S.equip.staff.epot = { g: 3, lines: [{ k: 'pow', v: 10 }, { k: 'basic', v: 10 }, { k: 'hp', v: 10 }] };
      recalcStats(true);
      ok('potential pow raises atk', S.atk > atkNoUp, 'atk ' + S.atk.toFixed(1));
      ok('potential critD sets multiplier', Math.abs(S.critD - 1.7) < 1e-9, 'critD ' + S.critD);
      ok('potential boosts basic and def', S.basicMul > 1 && S.defPct >= 10, `basic ${S.basicMul} def ${S.defPct}`);
      S.gold = 200000; S.potScroll = 0;
      buyPotScroll(false);
      ok('scroll purchase adds scroll', S.potScroll === 1, 'scroll ' + S.potScroll);
      const sc0 = S.potScroll;
      usePotScroll(S.equip.staff, false);
      ok('scroll use consumed', S.potScroll === sc0 - 1, 'scroll ' + S.potScroll + ' left');
      ok('enhance cost grows with level', enhCost({ up: 5, rarity: 2, level: 20 }) > enhCost({ up: 0, rarity: 2, level: 20 }));
      closeModal();

      // ---------- 마법서: 제작 → 장착 → 강화 (2D 루나 상점과 같은 흐름)
      // 뒤에 오는 속성 마법 검사가 좌표·슬롯을 쓰므로, 이 구간 상태는 끝나고 되돌린다.
      const grimBak = { job: S.job, circle: S.circle, grim: S.grim, slots: S.slots, gold: S.gold, ess: S.ess };
      S.job = null; S.circle = 9;
      S.grim = { arrow: 1 }; S.slots = [null, null, null, null, null, null, null, null];
      S.gold = 50000; S.ess = 200;
      recalcStats(true);
      const cRef = SPELL_BY_ID.arrow;
      ok('grim shop html renders', typeof grimShopHtml() === 'string' && grimShopHtml().length > 100);
      const cc = craftCost(cRef);
      const grimGold = S.gold, grimEss = S.ess;
      craftSpell(cRef.id);
      ok('craft spell learns book', (S.grim || {})[cRef.id] === 1, `${cRef.id} Lv.${(S.grim || {})[cRef.id]}`);
      ok('craft spell charges cost', S.gold === grimGold - cc.gold && S.ess === grimEss - cc.ess, `gold ${grimGold}->${S.gold} ess ${grimEss}->${S.ess}`);
      // 2D와 같이 제작하면 빈 슬롯에 바로 들어간다
      ok('craft auto-equips into slot', (S.slots || []).includes(cRef.id), S.slots.map(x => x || '—').join(','));
      toggleSlot(cRef.id);
      ok('unequip clears the slot', !(S.slots || []).includes(cRef.id), S.slots.map(x => x || '—').join(','));
      toggleSlot(cRef.id);
      ok('equip puts spell back in a slot', (S.slots || []).includes(cRef.id), S.slots.map(x => x || '—').join(','));
      const dmg1 = spellDmg(cRef, 1, S.atk), dmg10 = spellDmg(cRef, 10, S.atk);
      ok('spell damage scales +12% per level', dmg1 > 0 && Math.abs(dmg10 / dmg1 - 2.08) < 0.02, `${Math.round(dmg1)} -> ${Math.round(dmg10)}`);
      const gp = S.gold, ep = S.ess;
      const ec = spellEnhCost(cRef, 1);
      enhanceSpell(cRef.id);
      ok('enhance spell raises level', (S.grim || {})[cRef.id] === 2, 'Lv.' + (S.grim || {})[cRef.id]);
      ok('enhance spell charges cost', S.gold === gp - ec.gold && S.ess === ep - ec.ess, `gold ${gp}->${S.gold} ess ${ep}->${S.ess}`);
      // 서클 제한: 1서클 캐릭터는 9서클 마법을 쓸 수 없다
      S.circle = 1;
      const high = SPELLS.find(s => s && s.c === 9 && !(s.o && s.o.job));
      ok('high circle spell blocked at circle 1', !spellCircleOk(high, S), high.c + '서클 ' + high.n);
      ok('all 100 spells present', SPELLS.length === 100, SPELLS.length + ' spells');
      S.job = grimBak.job; S.circle = grimBak.circle; S.grim = grimBak.grim; S.slots = grimBak.slots;
      S.gold = grimBak.gold; S.ess = grimBak.ess;
      recalcStats(true);
      buildSkillBar();
      closeModal();

      // ---- 4단계: 상점 · NPC 5종
      S.ess = 0; S.ore = 20; S.gold = 200000; S.deepest = 12;
      openThorgan();
      const forgeBtn = $('modalBox').querySelector('[data-forge="staff"]');
      const invBefore = S.inventory.length;
      forgeBtn.click();
      ok('forge makes gear', S.inventory.length === invBefore + 1, 'inv ' + S.inventory.length);
      ok('forge spent gold+ore', S.gold === 200000 - (80 + 12 * 25) && S.ore === 10, 'gold ' + S.gold + ' ore ' + S.ore);
      closeModal();
      S.gold = 200000; S.ess = 40; S.prot = 0;
      openThorgan();
      $('modalBox').querySelector('[data-prot="buy"]').click();
      ok('prot purchase adds protection', S.prot === 1, 'prot ' + S.prot);
      ok('prot purchase costs ess', S.ess === 10, 'ess ' + S.ess);
      closeModal();
      S.gold = 200000; S.ess = 20; S.potions.hp = 0;
      openRaon();
      $('modalBox').querySelector('[data-raonpot="hp"]').click();
      ok('raon sells potion for 900g+10ess', S.potions.hp === 1 && S.gold === 199100 && S.ess === 10, 'hp ' + S.potions.hp + ' gold ' + S.gold + ' ess ' + S.ess);
      closeModal();
      S.gold = 200000; S.ess = 0;
      openRaon();
      $('modalBox').querySelector('[data-raonmat="ess"]').click();
      ok('raon sells essence bundle', S.ess === 50 && S.gold === 188000, 'ess ' + S.ess + ' gold ' + S.gold);
      closeModal();
      S.gold = 200000; S.statReset = 0;
      openLuna();
      $('modalBox').querySelector('[data-buyreset]').click();
      ok('stat reset scroll purchasable', S.statReset === 1 && S.gold === 100000, 'reset ' + S.statReset + ' gold ' + S.gold);
      closeModal();

      // dungeon entry from town
      enterDungeon(debugFloor || 1);
      stepSim(0.2);
      ok('enter dungeon', S.zone === 'dungeon' && enemies.length > 0, S.zone + ' ' + enemies.length + ' enemies');
      ok('start floor', S.floor === debugFloor, 'floor ' + S.floor + ' mode ' + S.mode);

      // 슬롯 시전 — 2차 전직 마법 3종이 6~8번 슬롯에 있고, 숫자키로 시전된다
      const castDbg = (i) => `slot${i}=${S.slots[i]} lv=${S.level} c=${S.circle} mp=${Math.round(S.mp)}/${Math.round(S.maxMp)} cd=${JSON.stringify(S.cooldowns)}`;
      // 고서클 마법은 마나가 넉넉해야 시전된다 (2D와 같은 규칙). 검사용으로 최대 마나를 채운다.
      recalcStats(true); S.mp = S.maxMp; S.cooldowns = {};
      castSlot(5); stepSim(0.6);
      ok('job skill 1 casts', (S.cooldowns.jfNova || 0) > 0, castDbg(5));
      S.mp = S.maxMp; S.cooldowns = {};
      castSlot(6); stepSim(0.4);
      ok('job skill 2 casts', (S.cooldowns.jfMeteor || 0) > 0, castDbg(6));
      S.mp = S.maxMp; S.cooldowns = {};
      castSlot(7); stepSim(0.3);
      ok('job skill 3 casts', (S.cooldowns.jfPhoenix || 0) > 0, castDbg(7));

      // 기본 공격 + 속성 마법 — 전직하면 선택 속성만 쓸 수 있으므로(2D와 같음)
      // 이 구간은 전직 전 상태로 되돌려 검사한다.
      const jobBak = S.job;
      S.job = null; S.circle = 9;  // 9서클은 모든 속성을 다룬다
      recalcStats(true); S.mp = S.maxMp;
      buildSkillBar();
      S.pos.set(0, 0, 6);
      // 앞선 직업 마법에 이미 죽은 몬스터가 있을 수 있으므로 살아 있는 개체를 고른다
      let near = enemies.find(e => e && !e.dead);
      if (!near) { spawnRandomEnemy(); near = enemies[enemies.length - 1]; }
      near.g.position.set(0, 0, 3);
      // 자동 조준이 다른 적을 겨냥하면 검사 대상이 안 맞으므로 끄고 직접 조준한다
      S.autoAim = false;
      S.aim = Math.atan2(near.g.position.x - S.pos.x, near.g.position.z - S.pos.z);
      S.attackCd = 0;
      const hp0 = near.hp;
      basicAttack();
      stepSim(0.4);
      ok('magic arrow damages', near.hp < hp0, `hp ${hp0} -> ${Math.round(near.hp)}`);

      S.cooldowns = {}; S.mp = S.maxMp;
      // 슬롯 0에 원하는 마법서를 넣고 시전하면 그 마법의 쿨타임이 돈다
      S.slots[0] = 'fire'; S.grim.fire = 1;
      castSlot(0); stepSim(0.6);
      ok('fire skill casts', (S.cooldowns.fire || 0) > 0);
      S.cooldowns = {}; S.mp = S.maxMp;
      S.slots[0] = 'iceArrow'; S.grim.iceArrow = 1;
      castSlot(0); stepSim(0.5);
      ok('ice skill casts', (S.cooldowns.iceArrow || 0) > 0);
      S.cooldowns = {}; S.mp = S.maxMp;
      S.slots[0] = 'lightning'; S.grim.lightning = 1;
      castSlot(0); stepSim(0.3);
      ok('bolt skill casts', (S.cooldowns.lightning || 0) > 0);
      S.cooldowns = {}; S.mp = S.maxMp;
      S.slots[0] = 'rock'; S.grim.rock = 1;
      castSlot(0); stepSim(0.5);
      ok('earth skill casts', (S.cooldowns.rock || 0) > 0);
      S.hp = S.maxHp * 0.5; S.cooldowns = {}; S.mp = S.maxMp;
      const hpBefore = S.hp;
      S.slots[0] = 'heal'; S.grim.heal = 1;
      castSlot(0); stepSim(0.2);
      ok('heal restores hp', S.hp > hpBefore, `${Math.round(hpBefore)} -> ${Math.round(S.hp)}`);

      // 작업한 슬롯·직업 상태를 되돌린다
      S.job = jobBak; S.circle = 9;
      recalcStats(true);
      buildSkillBar();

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
        for (let i = 0; i < 60 * 24; i++) {
          tick(1 / 60);
          const n = tele.pool.filter(t => t.active).length;
          if (n > 0) sawTele = true;
          if (n > maxTele) maxTele = n;
        }
        ok('boss attacks telegraph', sawTele, 'max active telegraphs ' + maxTele
          + ' mode ' + S.mode + ' zone ' + S.zone + ' atkCd ' + (S.boss ? Math.round(S.boss.atkCd * 10) / 10 : 'x')
          + ' busy ' + (S.boss ? Math.round(S.boss.busy * 10) / 10 : 'x') + ' t ' + (S.boss ? Math.round(S.boss.t) : 'x'));
        ok('boss patterns do not overlap', maxTele <= 8, 'max active telegraphs ' + maxTele);
        damageEnemy(S.boss, 999999, '#fff', false, 0, null);
        stepSim(0.1);
        ok('boss dies -> portal', !S.boss && roomPortal.visible);
        S.pos.set(0, 0, 0);
        stepSim(0.2);
        ok('portal advances floor', S.floor >= 5, 'floor ' + S.floor);
      }

      // ---- 서클 시스템 (2D 규칙)
      const keptJob = S.job;
      S.job = null; // 직업이 있으면 그 속성만 다루므로, 서클 규칙만 따로 검사한다
      S.circle = 1; S.mast = 0; S.aff = ['ice']; S.affPend = 0; S.mode = 'playing';
      recalcStats(true);
      const mp1 = S.maxMp;
      S.circle = 9; recalcStats(true);
      ok('circle raises mp', S.maxMp > mp1, `${mp1} -> ${S.maxMp}`);
      ok('9circle unlocks all elements', hasElement('fire') && hasElement('dark'), 'circle 9');
      S.circle = 1; S.aff = ['ice']; recalcStats(true);
      ok('1circle only main element', hasElement('ice') && !hasElement('fire'), 'aff ice');
      ok('main element deals +20%', Math.abs(elementMul('ice') - 1.2) < 1e-6 && elementMul('fire') === 1);
      S.level = CIRC_LVL[2]; S.mast = 0;
      ok('circle blocked without mastery', (S.mast || 0) < CIRC_MAST[2], `mast ${S.mast}`);
      S.mast = CIRC_MAST[2];
      const c0 = S.circle;
      raiseCircle();
      ok('circle raises when ready', S.circle === c0 + 1 && S.mast === 0, `circle ${S.circle} mast ${S.mast}`);
      S.circle = 3; S.level = CIRC_LVL[4]; S.mast = CIRC_MAST[4];
      raiseCircle();
      ok('4circle grants element awakening', S.circle === 4 && S.affPend === 1, `pend ${S.affPend}`);
      awakenElement('fire');
      ok('awaken adds element', S.aff.includes('fire') && S.affPend === 0, S.aff.join(','));
      S.circle = 7; recalcStats(true);
      ok('7circle adds hp', S.hpMul === 1.3, 'hpMul ' + S.hpMul);
      S.circle = 9; recalcStats(true);
      ok('9circle cooldown -15%', Math.abs(S.cdMul - 0.85) < 1e-9, 'cdMul ' + S.cdMul);
      // 승급·각성은 엘드린 창을 다시 열며 게임을 일시정지시킨다 → 검사를 계속하려면 닫는다
      closeModal();
      S.mode = 'playing';
      S.job = keptJob;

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

      // ---- 5단계: 지하 20방
      S.mode = 'playing'; S.debugGod = true;
      S.hp = S.maxHp; S.mp = S.maxMp;
      ok('underdeep has 20 rooms', UNDERDEEP_ROOMS.length === 20 && DEEP_MAX === 20);
      ok('deep rooms match 2D names',
        UNDERDEEP_ROOMS[0].n === '무광의 회랑' && UNDERDEEP_ROOMS[9].n === '무저갱 핵심부'
        && UNDERDEEP_ROOMS[19].n === '심연의 근원', UNDERDEEP_ROOMS[19].n);
      ok('raid bosses at 5/10/15/20',
        UNDERDEEP_ROOMS[4].boss === 'underdeepGatekeeper' && UNDERDEEP_ROOMS[9].boss === 'underdeepCore'
        && UNDERDEEP_ROOMS[14].boss === 'underdeepLord' && UNDERDEEP_ROOMS[19].boss === 'underdeepOrigin');
      ok('elites at 3/7/13/17',
        UNDERDEEP_ROOMS[2].elite === 'dreadMarshal' && UNDERDEEP_ROOMS[6].elite === 'voidTyrant'
        && UNDERDEEP_ROOMS[12].elite === 'dreadMarshal' && UNDERDEEP_ROOMS[16].elite === 'voidTyrant');

      // 방 해금 — 기록이 없으면 1실만, 기록이 있으면 다음 방까지
      S.underdeepBestRoom = 0;
      enterDeepRoom(2);
      ok('locked room blocked', S.zone !== 'underdeep' && !S.room, 'zone ' + S.zone + ' room ' + S.room);
      S.underdeepBestRoom = 4;
      ok('unlock follows best room', deepRoomsUnlocked() === 5, 'unlocked ' + deepRoomsUnlocked());

      S.underdeepBestRoom = 0; S.room = 0; S.deepWave = null;
      S.gold = 0; S.ess = 0; S.ore = 0;
      enterDeepRoom(1);
      ok('deep room 1 enters', S.zone === 'underdeep' && S.room === 1 && !!S.deepWave,
        'zone ' + S.zone + ' room ' + S.room);
      ok('deep wave count matches 2D', S.deepWave.q.length === deepWaveCount(1),
        'q ' + S.deepWave.q.length + ' vs ' + deepWaveCount(1));
      ok('deep room 1 has no boss', !S.deepWave.boss && !S.deepWave.elite);

      // 웨이브 → 클리어 → 보상·해금
      let dguard = 0;
      while (!S.deepWave.cleared && dguard++ < 900) {
        for (const e of [...enemies]) damageEnemy(e, 999999, '#fff', false, 0, null);
        if (S.boss) damageEnemy(S.boss, 999999, '#fff', false, 0, null);
        S.pos.set(0, 0, 6);
        stepSim(0.1);
      }
      ok('deep room clears', !!S.deepWave.cleared, 'guard ' + dguard);
      ok('deep clear rewards 2D amounts',
        S.gold === DEEP_REWARD.goldBase + 6500 && S.ess === 25 && S.ore === 15,
        `gold ${S.gold} ess ${S.ess} ore ${S.ore}`);
      ok('deep clear unlocks next room', S.underdeepBestRoom === 1, 'best ' + S.underdeepBestRoom);
      ok('deep clear opens portal', roomPortal.visible);

      // 보스 방 — 보스가 등장하고 처치하면 클리어
      S.underdeepBestRoom = 4;
      enterDeepRoom(5);
      ok('deep boss room spawns boss', S.zone === 'underdeep' && S.room === 5);
      let bguard = 0;
      while (!S.boss && bguard++ < 120) stepSim(0.1);
      ok('deep raid boss appears', !!S.boss && S.boss.deepKey === 'underdeepGatekeeper',
        S.boss ? S.boss.deepKey : 'none');
      if (S.boss) damageEnemy(S.boss, 99999999, '#fff', false, 0, null);
      let cguard = 0;
      while (!S.deepWave.cleared && cguard++ < 300) {
        for (const e of [...enemies]) damageEnemy(e, 999999, '#fff', false, 0, null);
        stepSim(0.1);
      }
      ok('deep boss room clears', !!S.deepWave.cleared, 'guard ' + cguard);
      ok('deep boss room unlocks', S.underdeepBestRoom >= 5, 'best ' + S.underdeepBestRoom);

      // 마지막 방은 마을로 돌아간다
      S.underdeepBestRoom = 19;
      enterDeepRoom(20);
      ok('last room enters', S.room === 20 && S.deepWave.boss === 'underdeepOrigin');

      // 지하 전용 적 3종 + 정예·보스 정의
      ok('deep enemies defined',
        !!DEEP_ENEMY_DEFS.riftfang && !!DEEP_ENEMY_DEFS.abyssalArcanist && !!DEEP_ENEMY_DEFS.obsidianGuard);
      ok('deep bosses defined', Object.keys(DEEP_BOSS_DEFS).length === 6, Object.keys(DEEP_BOSS_DEFS).join(','));
      S.pos.set(0, 0, 6);
      const de = spawnEnemy('riftfang', 6, -4, false);
      ok('deep enemy spawns with 2D hp', de.hp > 200, 'hp ' + Math.round(de.hp));
      const dg = spawnEnemy('obsidianGuard', -6, -4, true);
      ok('deep elite scales hp', dg.hp > de.hp, Math.round(dg.hp) + ' vs ' + Math.round(de.hp));
      S.deepWave = null;
      exitDeep();
      ok('exit deep returns to town', S.zone === 'town' && !S.deepWave);

      // 방 선택 창
      S.underdeepBestRoom = 3;
      openDeepPanel();
      ok('deep panel opens', $('modal').classList.contains('show'));
      const deepBtns = $('modalBox').querySelectorAll('[data-deep]');
      ok('deep panel lists 20 rooms', deepBtns.length === 20, 'buttons ' + deepBtns.length);
      ok('deep panel locks far rooms',
        deepBtns[3].disabled === false && deepBtns[5].disabled === true,
        `room4 ${deepBtns[3].disabled} room6 ${deepBtns[5].disabled}`);
      closeModal();
      S.underdeepBestRoom = 0;
      S.debugGod = false; S.mode = 'playing';

      // ---- 8단계: 탑 패널 (2D tower 패널)
      S.deepest = 12; S.mode = 'playing';
      openTower();
      ok('tower panel opens', $('modal').classList.contains('show'));
      const floorBtns = $('modalBox').querySelectorAll('[data-floor]');
      ok('tower panel lists checkpoints', floorBtns.length >= 4, 'buttons ' + floorBtns.length);
      ok('tower panel shows next floor', /13층/.test($('modalBox').textContent));
      closeModal();
      buildFloor(9);
      ok('deepest tracks best floor', S.deepest >= 12, 'deepest ' + S.deepest);
      S.mode = 'playing'; S.floor = 9;
      const g0 = S.gold = 10000;
      die();
      ok('death keeps progress', S.mode === 'dead' && S.gold === g0 - 1000 && S.level > 1,
        `gold ${S.gold} mode ${S.mode}`);
      ok('death screen shows loss', /-1,000/.test($('deadFloor').textContent));
      backToTown();
      ok('death returns to town', S.zone === 'town' && S.mode === 'playing', S.zone + ' ' + S.mode);

      // ---- 7단계: 디버프 (2D DB·RAID_DB 그대로)
      S.db = {}; S.dbT = {};
      S.hp = S.maxHp; S.mode = 'playing';
      applyDebuff('poison', 3);
      ok('debuff applies', (S.db.poison || 0) > 0, 'poison ' + (S.db.poison || 0).toFixed(1));
      ok('debuff chip renders',
        !!$('dbChips') && $('dbChips').querySelectorAll('.dbchip').length === 1,
        'chips ' + ($('dbChips') ? $('dbChips').querySelectorAll('.dbchip').length : 'x'));
      const hpD0 = S.hp;
      for (let i = 0; i < 70; i++) updateDebuffs(1 / 60);
      ok('poison ticks dot', S.hp < hpD0, `${Math.round(hpD0)} -> ${Math.round(S.hp)}`);
      S.db = { poison: 1 }; S.dbT = {}; S.hp = S.maxHp;
      for (let i = 0; i < 90; i++) updateDebuffs(1 / 60);
      ok('debuff expires', !(S.db.poison > 0) && !$('dbChips').classList.contains('show'));
      S.db = { curse: 5 }; updateDebuffs(0.01);
      ok('curse cuts healing 40%', Math.abs((S.healMul || 1) - 0.4) < 1e-6, 'healMul ' + S.healMul);
      S.db = { silence: 2 }; S.cooldowns = {}; S.mp = S.maxMp;
      castSkill(0);
      ok('silence blocks spells', !((S.cooldowns.fire || 0) > 0));
      S.db = {}; updateDebuffs(0.01);
      ok('RAID_DB matches 2D bosses',
        Object.keys(RAID_DB).length === 6 && RAID_DB.underdeepOrigin.length === 4,
        Object.keys(RAID_DB).join(','));
      ok('DEBUFFS match 2D values',
        DEBUFFS.poison.dot === .03 && DEBUFFS.burn.dot === .04 && DEBUFFS.bleed.dot === .025);

      // ---- 6단계: 결투 규칙 (dend는 진 쪽이 보낸다)
      DUEL.startDuel({ nick: '검사', el: 'fire', side: 1 });
      ok('duel starts with 1000 hp', DUEL.DU.on && DUEL.DU.hp === 1000 && S.maxHp === 1000,
        `hp ${S.maxHp} zone ${S.zone}`);
      S.mode = 'playing';
      DUEL.hurtMe(9999);
      ok('duel death ends match', DUEL.DU.on === false, 'res ' + DUEL.DU.res);
      ok('duel restores hp', S.maxHp !== 1000 && S.zone !== 'duel', `${Math.round(S.maxHp)} ${S.zone}`);

      // ---- 6단계: 멀티 상태 변환 (네트워크 없이 로컬)
      ok('multi hooks attached', typeof MULTI.update === 'function' && typeof MULTI.connect === 'function');
      let socialErr = '';
      try { MULTI.openSocial(); } catch (e) { socialErr = e.message; }
      ok('social panel opens offline', $('modal').classList.contains('show') && /마을 사람들/.test($('modalBox').textContent),
        socialErr || `show ${$('modal').classList.contains('show')}`);
      closeModal();
    } catch (e) {
      out.push('ERROR ' + e.message + ' | ' + String(e.stack).split('\n')[1]);
    }
    const fails = out.filter(l => !l.startsWith('PASS')).length;
    const div = document.createElement('div');
    div.style.cssText = 'position:fixed;left:0;top:0;right:0;bottom:0;background:#08060f;color:#d9d2ff;' +
      'font:12px/1.6 monospace;padding:16px;overflow:auto;z-index:9999;white-space:pre-wrap';
    div.id = 'selfTestOut';
    const head = `SELF TEST — ${out.filter(l => l.startsWith('PASS')).length}/${out.length} passed`;
    const failsOnly = out.filter(l => !l.startsWith('PASS'));
    div.textContent = head + (failsOnly.length ? '\n\nFAILED:\n' + failsOnly.join('\n') : '\n\nALL PASS')
      + '\n\n---\n' + out.join('\n');
    div.style.color = fails ? '#ffb3c0' : '#b6ffcf';
    document.body.appendChild(div);
    S.mode = 'dead';
    document.title = fails ? 'SELFTEST FAIL' : 'SELFTEST PASS';
  })();
}
