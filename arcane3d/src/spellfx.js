// 2D 원작(SPELL_DATA)의 시전 방식을 3D로 옮긴 엔진.
// main.js가 넘겨주는 고리(engine hooks)만 쓰고, 게임 내부 상태는 직접 만지지 않는다.
import * as THREE from '../vendor/three/three.module.js';
import { SPELL_BY_ID, spellUnits, spellColor, spellDmg, spellMpOf, spellCanUse } from './spells.js';

let H = {};                 // main.js 연결 고리
export function setHooks(h) { H = h; }

const TAU = Math.PI * 2;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// 지속 장판 — 2D ZONE.hell/bliz/torn/quake/poison/grav/flood + 3D 전직 장판
export const zones = [];
// 바닥에서 솟는 가시 — 2D KIND.spikes
export const spikes = [];
// 3D 전용 이펙트 오브젝트(보호막·소환수·궤도구 등)를 담는 그룹
let fxRoot = null;
export function attach(scene) {
  fxRoot = new THREE.Group();
  fxRoot.name = 'spellFx';
  scene.add(fxRoot);
}

// ---------------------------------------------------------------- 상태이상
// 2D status(e,st,t,dmg): burn 3초·피해×0.18, poison 4.5초·피해×0.5, bleed 4초·피해×0.25
export function applyStatus(e, st, t, dmg) {
  if (!e || !st || e.dead) return;
  const boss = !!e.isBoss;
  const dur = (v) => (boss ? v * 0.5 : v);
  if (st === 'burn') {
    e.status.burn = Math.max(e.status.burn || 0, 3);
    e.burnD = Math.max(e.burnD || 0, dmg * 0.18);
  } else if (st === 'poison') {
    e.status.poison = Math.max(e.status.poison || 0, 4.5);
    e.poisonD = Math.max(e.poisonD || 0, dmg * 0.5);
  } else if (st === 'bleed') {
    e.status.bleed = Math.max(e.status.bleed || 0, 4);
    e.bleedD = Math.max(e.bleedD || 0, dmg * 0.25);
  } else if (st === 'slow') {
    e.status.slow = Math.max(e.status.slow || 0, dur(t || 2));
  } else if (st === 'stun') {
    e.status.stun = Math.max(e.status.stun || 0, dur(t || 0.5));
  } else if (st === 'freeze') {
    if (boss) e.status.slow = Math.max(e.status.slow || 0, 1.5);
    else e.status.freeze = Math.max(e.status.freeze || 0, t || 2);
  } else if (st === 'weak') {
    e.weakT = Math.max(e.weakT || 0, t || 4);
  }
}

export const spellById = (id) => SPELL_BY_ID[id] || null;

// 마법 하나를 시전한다. 2D cast(id)에 대응.
export function castSpell(sp, opts = {}) {
  if (!sp || !H.state) return false;
  const S = H.state();
  const lv = (S.grim && S.grim[sp.id]) || 0;
  // 배우지 않았거나 조건이 안 되면 2D처럼 조용히 실패
  if (!opts.force && (!lv || !spellCanUse(sp, S))) return false;
  const mp = spellMpOf(sp, S.circle);
  if (S.mp < mp) { H.toast('마나가 부족합니다', 900); return false; }
  const cd = (S.cooldowns[sp.id] || 0);
  if (cd > 0 && !opts.force) return false;

  if (!S.hasTouchAim) H.aimFromPointer?.();
  const aimAt = () => {
    if (H.autoAim && H.nearestEnemy) {
      const t = H.nearestEnemy(26);
      if (t) return Math.atan2(t.g.position.x - S.pos.x, t.g.position.z - S.pos.z);
    }
    return S.aim;
  };
  const aim = aimAt();
  S.mp -= mp;
  S.cooldowns[sp.id] = sp.cd * (S.cdMul || 1);
  S.castT = 0.2;
  H.gainMast?.(mp);

  const dmg = spellDmg(sp, lv, S.atk, (S.aff && S.aff[0]) || null) * (S.circMul ? 1 : 1);
  const col = new THREE.Color(spellColor(sp)).getHex();
  const units = spellUnits(sp.o);
  const origin = S.pos.clone().setY(1.25);
  const dir = new THREE.Vector3(Math.sin(aim), 0, Math.cos(aim));
  const o = sp.o || {};
  const ctx = { sp, S, o, dmg, col, origin, dir, aim, units, lv };

  const fn = KINDS[sp.k] || KINDS.bolt;
  fn(ctx);

  H.syncSkillCds?.(); H.syncHud?.();
  return true;
}

// ---------------------------------------------------------------- 공용 도우미
const targetList = () => H.targets ? H.targets() : [];

function hitArea(at, r, dmg, col, o = {}, skip = null) {
  let n = 0;
  for (const e of targetList()) {
    if (!e || e.dead || e === skip) continue;
    const d = Math.hypot(e.g.position.x - at.x, e.g.position.z - at.z);
    if (d < r + (e.radius || 0)) {
      H.damage(e, Math.round(dmg), '#' + new THREE.Color(col).getHexString(), false, o.kb ? 0.5 : 0.2, null);
      applyStatus(e, o.st, o.stT, dmg);
      if (o.st2) applyStatus(e, o.st2, 4, dmg);
      if (o.pull && !e.isBoss) {
        e.g.position.x = clamp(e.g.position.x + (at.x - e.g.position.x) * 0.18, -23, 23);
        e.g.position.z = clamp(e.g.position.z + (at.z - e.g.position.z) * 0.18, -23, 23);
      }
      n++;
    }
  }
  return n;
}

function burst(at, col, n = 14, power = 6) {
  H.particles?.spawn(at.clone().setY(0.7), new THREE.Color(col), n, { speed: power, up: 3, life: 0.6, size: 1.5 });
  // 폭발 지점에 충격 링 — 타격감을 준다 (너무 크면 화면을 덮으므로 작게)
  H.impact?.(at.clone().setY(0.9), new THREE.Color(col).getHex(), 1.2, n >= 24);
}

// 2D later() 대응 — 게임이 멈추면 같이 멈추도록 mode를 확인한다
function later(sec, fn) {
  const S = H.state ? H.state() : null;
  const mode0 = S && S.mode;
  setTimeout(() => {
    const s = H.state ? H.state() : null;
    if (!s || s.mode !== 'playing' || s.mode !== mode0) return;
    fn();
  }, sec * 1000);
}

// ---------------------------------------------------------------- 시전 방식
const KINDS = {
  // 2D bolt — n발, spread, pierce, homing, drain
  bolt({ sp, S, o, dmg, col, origin, dir, aim }) {
    const n = o.n || 1;
    const speed = Math.max(8, (o.spd || 260) / 10);
    const color2 = new THREE.Color(spellColor(sp)).getHex();
    for (let i = 0; i < n; i++) {
      const a = aim + (i - (n - 1) / 2) * (o.spread || 0);
      const d = new THREE.Vector3(Math.sin(a), 0, Math.cos(a));
      H.fireProjectile?.(origin, d, {
        speed, dmg, color: color2,
        pierce: o.pierce || 0,
        st: o.st, stT: o.stT, st2: o.st2,
        drain: o.drain || 0,
        homing: o.homing ? 1 : 0,
        big: !!o.size && o.size >= 3,
        aoe: o.size ? o.size * 0.5 : 0,
      });
    }
    H.sfx?.(sp.el === 'fire' ? 'fire' : sp.el === 'ice' ? 'ice' : sp.el === 'thunder' ? 'bolt' : 'arrow');
  },

  // 2D orb — 명중하면 R 반경 폭발 (fireball / iceCannon / aquaBall)
  orb({ sp, o, dmg, col, origin, aim }) {
    const d = new THREE.Vector3(Math.sin(aim), 0, Math.cos(aim));
    H.fireProjectile?.(origin, d, {
      speed: Math.max(8, (o.spd || 190) / 10), dmg, color: col,
      orbR: Math.max(2.2, (o.R || 32) / 10),
      st: o.st, stT: o.stT, big: true,
    });
    H.sfx?.('fire');
  },

  // 2D cone — 부채꼴 즉시 타격
  cone({ S, o, dmg, col, aim }) {
    const range = Math.max(3, (o.range || 56) / 10);
    const arc = o.arc || 0.5;
    const ox = S.pos.x, oz = S.pos.z;
    for (const e of targetList()) {
      if (!e || e.dead) continue;
      const dx = e.g.position.x - ox, dz = e.g.position.z - oz;
      const d = Math.hypot(dx, dz);
      if (d > range + (e.radius || 0)) continue;
      let da = Math.atan2(dx, dz) - aim;
      da = Math.abs(((da + Math.PI * 3) % TAU) - Math.PI);
      if (da < arc + 0.2) {
        H.damage(e, Math.round(dmg), '#' + new THREE.Color(col).getHexString(), false, 0.5, null);
        applyStatus(e, o.st, o.stT, dmg);
      }
    }
    // 불꽃 부채꼴 이펙트
    for (let k = 0; k < 22; k++) {
      const a = aim + (Math.random() - 0.5) * arc * 2;
      const r = range * (0.4 + Math.random() * 0.6);
      H.particles?.spawn(new THREE.Vector3(ox + Math.sin(a) * r, 1.1, oz + Math.cos(a) * r),
        new THREE.Color(col), 1, { speed: 2, up: 1.2, life: 0.3, size: 1.3 });
    }
    H.addShake?.(0.1);
    H.sfx?.('fire');
  },

  // 2D strike — 지정 지점에 delay 후 타격
  strike({ sp, S, o, dmg, col, aim, origin, dir }) {
    const R = Math.max(1.6, (o.R || 40) / 10);
    let tx = origin.x + dir.x * 4.4, tz = origin.z + dir.z * 4.4;
    const limit = 19;
    const dd = Math.hypot(tx - S.pos.x, tz - S.pos.z);
    if (dd > limit) { tx = S.pos.x + (tx - S.pos.x) / dd * limit; tz = S.pos.z + (tz - S.pos.z) / dd * limit; }
    const at = new THREE.Vector3(tx, 0, tz);
    H.telegraph?.(tx, tz, R, o.delay || 0.3, col);
    later(o.delay || 0.3, () => {
      burst(at, col, o.big ? 26 : 16, o.big ? 9 : 6);
      hitArea(at, R, dmg, col, o);
      H.addShake?.(o.big ? 0.35 : 0.18);
      if (o.big) H.flash?.(0.16, '#' + new THREE.Color(col).getHexString());
      H.sfx?.(sp.el === 'thunder' ? 'bolt' : sp.el === 'earth' ? 'earth' : 'fire');
    });
  },

  // 2D nova — 자기 중심 폭발, pulses
  nova({ S, o, dmg, col }) {
    const R = Math.max(2, (o.R || 80) / 10);
    const pulses = o.pulses || 1;
    const at = S.pos.clone();
    for (let p = 0; p < pulses; p++) {
      later(p * 0.42, () => {
        burst(at.clone().setY(0.9), col, 18, 8);
        hitArea(at, R, dmg, col, o);
        if (o.healP) {
          const s2 = H.state();
          s2.hp = Math.min(s2.maxHp, s2.hp + s2.maxHp * o.healP);
        }
        H.addShake?.(0.3);
        H.flash?.(0.16, '#' + new THREE.Color(col).getHexString());
        H.sfx?.(p === 0 ? 'fire' : 'boss');
      });
    }
  },

  // 2D spikes — 진행 방향으로 n개가 gap 간격으로 솟는다
  spikes({ S, o, dmg, col, aim }) {
    const n = Math.max(1, o.n || 5);
    const gap = Math.max(1.6, (o.gap || 20) / 10);
    const R = Math.max(1.2, (o.R || 18) / 10);
    const sx = S.pos.x, sz = S.pos.z;
    for (let i = 0; i < n; i++) {
      later(i * 0.07, () => {
        const x = clamp(sx + Math.sin(aim) * (1.8 + i * gap), -22, 22);
        const z = clamp(sz + Math.cos(aim) * (1.8 + i * gap), -22, 22);
        spawnSpike(x, z, R, dmg, col, o);
      });
    }
  },

  // 2D chain — 가까운 적에서 시작해 jumps번 튄다 (피해 ×0.88씩 감소)
  chain({ S, o, dmg, col }) {
    let cur = H.nearestEnemy?.(Math.max(8, (o.range || 150) / 10));
    if (!cur) return;
    const seen = new Set([cur]);
    let d = dmg;
    const jumps = o.jumps == null ? 5 : o.jumps;
    for (let j = 0; j <= jumps; j++) {
      H.damage(cur, Math.round(d), '#' + new THREE.Color(col).getHexString(), false, 0.1, null);
      applyStatus(cur, 'stun', 0.12, d);
      H.particles?.spawn(cur.g.position.clone().setY(1), new THREE.Color(col), 8, { speed: 6, up: 2, life: 0.3 });
      const next = targetList().filter(e => e && !e.dead && !seen.has(e))
        .sort((a, b) => a.g.position.distanceToSquared(cur.g.position) - b.g.position.distanceToSquared(cur.g.position))[0];
      if (!next || next.g.position.distanceTo(cur.g.position) > 9.5) break;
      seen.add(next); cur = next; d *= 0.88;
    }
    H.flash?.(0.1, '#e0f4ff');
    H.sfx?.('bolt');
  },

  // 2D wave — 전방으로 퍼지는 파동
  wave({ sp, S, o, dmg, col, aim }) {
    const wd = Math.max(3, (o.wd || 84) / 10);
    const dist = Math.max(8, (o.dist || 240) / 10);
    const spd = Math.max(8, (o.spd || 200) / 10);
    const hit = new Set();
    const sx = S.pos.x, sz = S.pos.z;
    const dx = Math.sin(aim), dz = Math.cos(aim);
    const px = -dz, pz = dx;
    let travelled = 0;
    const step = (dt) => {
      if (!H.state || H.state().mode !== 'playing') return;
      travelled += spd * dt;
      const cx = sx + dx * travelled, cz = sz + dz * travelled;
      for (const e of targetList()) {
        if (!e || e.dead || hit.has(e)) continue;
        const rx = e.g.position.x - sx, rz = e.g.position.z - sz;
        const along = rx * dx + rz * dz;
        const side = rx * px + rz * pz;
        if (Math.abs(along - travelled) < 1.4 && Math.abs(side) < wd / 2) {
          hit.add(e);
          H.damage(e, Math.round(dmg), '#' + new THREE.Color(col).getHexString(), false, 0.8, null);
          applyStatus(e, o.st || (sp.el === 'water' ? 'slow' : null), 1.5, dmg);
        }
      }
      if (Math.random() < 0.8) {
        const j = (Math.random() - 0.5) * wd;
        H.particles?.spawn(new THREE.Vector3(cx + px * j, 0.8, cz + pz * j),
          new THREE.Color(col), 2, { speed: 3, up: 2.5, life: 0.4, size: 1.6 });
      }
      if (travelled > dist) { waveLoop.delete(step); return; }
    };
    waveLoop.add(step);
    H.addShake?.(o.big ? 0.4 : 0.15);
    if (o.big) H.flash?.(0.15, '#' + new THREE.Color(col).getHexString());
    H.sfx?.(sp.el === 'water' ? 'ice' : 'earth');
  },

  // 2D rain — dur 동안 rate 간격으로 떨어진다 (v: fire/ice/water/holy/thunder/meteor)
  rain({ sp, S, o, dmg, col, aim, origin, dir }) {
    const dur = o.dur || 4, rate = o.rate || 0.1;
    const R = Math.max(2, (o.R || 34) / 10);
    const center = new THREE.Vector3(origin.x + dir.x * 4, 0, origin.z + dir.z * 4);
    let t = 0, next = 0;
    const step = (dt) => {
      if (!H.state || H.state().mode !== 'playing') { rainLoop.delete(step); return; }
      t += dt;
      if (t >= next) {
        next += rate;
        const a = Math.random() * TAU, r = Math.sqrt(Math.random()) * R;
        const at = new THREE.Vector3(center.x + Math.cos(a) * r, 0, center.z + Math.sin(a) * r);
        const big = o.v === 'meteor';
        fallOrb(at, big ? 3.2 : 1.6, R * (big ? 0.9 : 0.6), dmg * (big ? 1 : 0.6), col, o, sp);
      }
      if (t >= dur) rainLoop.delete(step);
    };
    rainLoop.add(step);
    H.addShake?.(0.2);
    H.sfx?.(o.v === 'thunder' ? 'bolt' : 'ice');
  },

  // 2D zone — 지속 장판. v로 7가지 변형
  zone({ S, o, dmg, col, aim, origin, dir }) {
    const R = Math.max(2, (o.R || 60) / 10);
    const at = o.self ? S.pos.clone() : new THREE.Vector3(origin.x + dir.x * 3.4, 0, origin.z + dir.z * 3.4);
    zones.push({
      at, R, t: 0, dur: o.dur || 4, tick: o.tick || 0.35, dmg, col,
      v: o.v || 'plain', st: o.st || null, stT: o.stT, self: !!o.self,
      fz: o.fz || 0, crush: o.crush || 0, n: o.n || 1, next: 0, idx: 0,
      drift: o.v === 'torn' ? [] : null,
    });
    if (o.v === 'torn') {
      const z = zones[zones.length - 1];
      for (let i = 0; i < (o.n || 1); i++) {
        const a = (i / Math.max(1, o.n)) * TAU;
        z.drift.push(new THREE.Vector3(at.x + Math.cos(a) * (o.n > 1 ? 4.4 : 0), 0, at.z + Math.sin(a) * (o.n > 1 ? 4.4 : 0)));
      }
    }
    burst(at, col, 20, 7);
    H.sfx?.(o.v === 'thunder' ? 'bolt' : o.v === 'poison' ? 'hit' : 'earth');
    H.addShake?.(0.12);
  },

  // 2D meteor — 하늘에서 큰 운석
  meteor({ S, o, dmg, col, aim, origin, dir }) {
    const R = Math.max(3, (o.R || 100) / 10);
    const at = new THREE.Vector3(origin.x + dir.x * 5, 0, origin.z + dir.z * 5);
    H.telegraph?.(at.x, at.z, R, 1.1, col);
    H.sfx?.('boss');
    const start = at.clone().add(new THREE.Vector3(9, 22, 6));
    const dur = 1.1;
    let t = 0;
    const step = (dt) => {
      if (!H.state || H.state().mode !== 'playing') { meteorLoop.delete(step); return; }
      t += dt;
      const k = Math.min(1, t / dur);
      const p = start.clone().lerp(at, k).setY(0.6 + (1 - k) * 2);
      H.particles?.spawn(p, new THREE.Color(col), 3, { speed: 3, up: -6, life: 0.35, size: 2.2 });
      if (k >= 1) {
        meteorLoop.delete(step);
        burst(at, col, 42, 12);
        hitArea(at, R, dmg, col, { st: 'burn', stT: 3, kb: 1 });
        H.addShake?.(0.6); H.flash?.(0.3, '#ffe0b0'); H.hitstop?.(0.1);
        H.sfx?.('boss');
      }
    };
    meteorLoop.add(step);
    H.particles?.spawn(start, new THREE.Color(col), 18, { speed: 2, up: -8, life: 0.5, size: 2.4 });
  },

  // 2D shield — 5초간 받는 피해의 절반을 대신 받는다 (최대 생명력 20%)
  shield({ S, o, dmg, col, lv }) {
    S.shield = Math.round(S.maxHp * 0.2 * (1 + 0.05 * (lv - 1)));
    S.shieldT = o.dur || 5;
    const g = new THREE.Mesh(new THREE.IcosahedronGeometry(1.5, 1),
      new THREE.MeshBasicMaterial({ color: 0x9d7bff, wireframe: true, transparent: true, opacity: 0.55 }));
    g.position.copy(S.pos).setY(1.1);
    fxRoot?.add(g);
    shieldOrbs.push({ g, t: 0, dur: o.dur || 5 });
    H.particles?.spawn(S.pos.clone().setY(1.1), new THREE.Color(0x9d7bff), 24, { speed: 3, up: 3, life: 0.7, size: 1.4 });
    H.sfx?.('heal');
    H.toast?.(`보호막 ${Math.round(S.shield)}`, 1200);
  },

  // 2D summon — 따라다니며 적을 쏘는 광구
  summon({ S, o, dmg, col }) {
    const orb = {
      t: 0, dur: o.dur || 10, rate: o.rate || 0.5, cd: 0.2,
      ang: 0, dmg, col, g: glowBall(col, 0.28, 1.6),
    };
    fxRoot?.add(orb.g);
    summons.push(orb);
    H.sfx?.('heal');
  },

  // 2D heal — 최대 생명력 비례 회복, R이 있으면 주변도 태운다
  heal({ S, o, dmg, col, sp, lv }) {
    const pct = sp.m; // 2D: sp.m이 회복 비율
    const amount = Math.round(S.maxHp * pct);
    S.hp = Math.min(S.maxHp, S.hp + amount);
    H.floatText?.(S.pos.clone().setY(2.4), '+' + amount, '#8affc2', 14);
    H.particles?.spawn(S.pos.clone().setY(1.1), new THREE.Color(0x8affc2), 26, { speed: 4, up: 5, life: 1, size: 1.5 });
    H.flash?.(0.14, '#8affc2');
    H.sfx?.('heal');
    if (o.R) {
      const R = o.R / 10;
      const dm = S.atk * (o.dm || 0) * (1 + 0.12 * (lv - 1));
      hitArea(S.pos, R, dm, 0xfff2b0, { st: 'stun', stT: o.stT || 0.6 });
      burst(S.pos, col, 22, 7);
    }
    if (o.inv) S.invuln = Math.max(S.invuln, o.inv);
  },

  // 2D ult — 6속성이 차례로 모든 적을 심판
  ult({ S, dmg }) {
    const els = ['fire', 'water', 'ice', 'wind', 'earth', 'thunder'];
    H.flash?.(0.3, '#ffffff');
    els.forEach((el, i) => {
      later(0.15 + i * 0.45, () => {
        const list = targetList().filter(e => e && !e.dead).slice(0, 14);
        for (const e of list) {
          H.damage(e, Math.round(dmg), spellColor({ el }), false, 0.4, null);
          H.particles?.spawn(e.g.position.clone().setY(1), new THREE.Color(spellColor({ el })), 10, { speed: 6, up: 3, life: 0.5 });
        }
        H.addShake?.(0.2);
        H.sfx?.('bolt');
      });
    });
    later(3.1, () => {
      const all = targetList().filter(e => e && !e.dead);
      for (const e of all) H.damage(e, Math.round(dmg * 2), '#ffffff', false, 0.6, null);
      H.flash?.(0.45, '#ffffff');
      H.addShake?.(0.5);
      H.sfx?.('boss');
    });
  },
};

// ---------------------------------------------------------------- 이펙트 오브젝트
export const shieldOrbs = [];
export const summons = [];
const waveLoop = new Set();
const rainLoop = new Set();
const meteorLoop = new Set();

function glowBall(col, r, glow) {
  const g = new THREE.Group();
  const core = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 1),
    new THREE.MeshBasicMaterial({ color: col, toneMapped: false }));
  g.add(core);
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({
    color: col, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
  }));
  halo.scale.setScalar(glow);
  g.add(halo);
  const light = new THREE.PointLight(col, 2.4, 5, 2);
  g.add(light);
  return g;
}

// 2D fallOrb — 비/메테오 하나가 떨어져 터진다
function fallOrb(at, height, R, dmg, col, o, sp) {
  const dur = height > 2 ? 0.45 : 0.35;
  let t = 0;
  const start = at.clone().add(new THREE.Vector3(2.6, 9, 1.8));
  const local = (dt) => {
    if (!H.state || H.state().mode !== 'playing') { rainOrbs.delete(local); return; }
    t += dt;
    const k = Math.min(1, t / dur);
    const p = start.clone().lerp(at, k).setY(0.3 + (1 - k) * 3);
    H.particles?.spawn(p, new THREE.Color(col), 2, { speed: 2, up: -5, life: 0.3, size: 1.4 });
    if (k >= 1) {
      rainOrbs.delete(local);
      burst(at, col, height > 2 ? 20 : 10, height > 2 ? 8 : 5);
      hitArea(at, R, dmg, col, { st: o.v === 'ice' ? 'slow' : o.v === 'meteor' ? 'burn' : null, stT: 1.5 });
      if (height > 2) { H.addShake?.(0.25); H.sfx?.('boss'); }
    }
  };
  rainOrbs.add(local);
}
const rainOrbs = new Set();

// 2D KIND.spikes 하나 — 바닥에서 솟았다가 내려간다
export function spawnSpike(x, z, R, dmg, col, o) {
  const g = new THREE.Group();
  const n = 4;
  for (let i = 0; i < n; i++) {
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.3, 1.5, 5),
      new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0.45, roughness: 0.5 }));
    cone.position.set((Math.random() - 0.5) * 0.7, 0.4, (Math.random() - 0.5) * 0.7);
    cone.rotation.set((Math.random() - 0.5) * 0.35, Math.random() * 3, (Math.random() - 0.5) * 0.35);
    g.add(cone);
  }
  g.position.set(x, -1.4, z);
  fxRoot?.add(g);
  spikes.push({ g, t: 0, x, z, R, dmg, col, o, hit: false });
}

// ---------------------------------------------------------------- 매 프레임 갱신
export function update(dt) {
  // 장판
  for (let i = zones.length - 1; i >= 0; i--) {
    const z = zones[i];
    z.t += dt;
    if (z.t >= z.dur) {
      if (z.crush && z.v === 'grav') {
        hitArea(z.at, z.R, z.dmg * z.crush, z.col, { kb: 1 });
        burst(z.at, z.col, 26, 9);
        H.addShake?.(0.3);
        H.sfx?.('boss');
      }
      zones.splice(i, 1); continue;
    }
    // 회오리는 적을 쫓는다
    if (z.v === 'torn' && z.drift) {
      for (const d of z.drift) {
        const e = H.nearestEnemy?.(9, d);
        if (e) {
          const dx = e.g.position.x - d.x, dz = e.g.position.z - d.z;
          const dd = Math.hypot(dx, dz);
          if (dd > 0.5) { d.x += dx / dd * 2.2 * dt; d.z += dz / dd * 2.2 * dt; }
        }
      }
    }
    // 물/중력 장판은 적을 끌어당긴다
    if (z.v === 'flood' || z.v === 'grav') {
      for (const e of targetList()) {
        if (!e || e.dead || e.isBoss) continue;
        const dx = z.at.x - e.g.position.x, dz = z.at.z - e.g.position.z;
        const d = Math.hypot(dx, dz);
        if (d < z.R && d > 0.4) {
          const pull = (z.v === 'grav' ? 3.2 : 1.6) * dt;
          e.g.position.x = clamp(e.g.position.x + dx / d * pull, -23, 23);
          e.g.position.z = clamp(e.g.position.z + dz / d * pull, -23, 23);
        }
      }
    }
    // 파티클
    if (Math.random() < 0.75) {
      const a = Math.random() * TAU, r = Math.sqrt(Math.random()) * z.R;
      const px = z.at.x + Math.cos(a) * r, pz = z.at.z + Math.sin(a) * r;
      H.particles?.spawn(new THREE.Vector3(px, 0.3, pz), new THREE.Color(z.col), 1, { speed: 1, up: 2.2, life: 0.5, size: 1.2 });
    }
    if (z.t >= z.next) {
      z.next += z.tick;
      // 회오리는 각 소용돌이 위치에서, 나머지는 중심에서
      const ats = (z.v === 'torn' && z.drift) ? z.drift : [z.at];
      for (const at of ats) {
        const rr = z.v === 'torn' ? z.R * 0.75 : z.R;
        hitArea(at, rr, z.dmg, z.col, {
          st: z.v === 'bliz' ? 'slow' : z.v === 'poison' ? 'poison' : z.v === 'hell' ? 'burn'
            : z.v === 'quake' ? 'stun' : z.st,
          stT: z.v === 'quake' ? (z.stT || 0.4) : (z.stT || 1.2),
        });
        if (z.v === 'bliz' && z.fz) {
          for (const e of targetList()) {
            if (e && !e.dead && Math.random() < z.fz) applyStatus(e, 'freeze', 1.2, z.dmg);
          }
        }
      }
    }
  }

  // 가시
  for (let i = spikes.length - 1; i >= 0; i--) {
    const s = spikes[i];
    s.t += dt;
    if (s.t < 0.22) s.g.position.y = -1.4 + (s.t / 0.22) * 1.7;
    else s.g.position.y = 0.3;
    if (!s.hit && s.t >= 0.2) {
      s.hit = true;
      hitArea(new THREE.Vector3(s.x, 0, s.z), s.R, s.dmg, s.col, s.o || {});
      burst(new THREE.Vector3(s.x, 0.5, s.z), s.col, 12, 5);
      H.addShake?.(0.1);
    }
    if (s.t > 0.9) s.g.position.y -= dt * 6;
    if (s.t > 1.4) { fxRoot?.remove(s.g); spikes.splice(i, 1); }
  }

  // 보호막
  for (let i = shieldOrbs.length - 1; i >= 0; i--) {
    const o = shieldOrbs[i];
    o.t += dt;
    o.g.position.copy(H.state().pos).setY(1.1);
    o.g.rotation.y += dt * 1.4;
    if (o.t >= o.dur || (H.state().shieldT || 0) <= 0) {
      fxRoot?.remove(o.g); shieldOrbs.splice(i, 1);
    }
  }
  if ((H.state().shieldT || 0) > 0) H.state().shieldT -= dt;

  // 소환수
  for (let i = summons.length - 1; i >= 0; i--) {
    const s = summons[i];
    const S = H.state();
    s.t += dt; s.ang += dt * 2.4; s.cd -= dt;
    const px = S.pos.x + Math.cos(s.ang) * 1.9;
    const pz = S.pos.z + Math.sin(s.ang) * 1.9;
    s.g.position.set(px, 1.5 + Math.sin(s.ang * 2) * 0.12, pz);
    if (s.cd <= 0) {
      const e = H.nearestEnemy?.(19, s.g.position);
      if (e) {
        s.cd = s.rate;
        const dir = e.g.position.clone().sub(s.g.position).setY(0).normalize();
        H.fireProjectile?.(s.g.position.clone(), dir, { speed: 26, dmg: s.dmg, color: s.col, pierce: 0, big: false });
        H.sfx?.('arrow');
      }
    }
    if (s.t >= s.dur) { fxRoot?.remove(s.g); summons.splice(i, 1); }
  }

  // 파동·비·메테오·운석은 dt가 필요해서 콜백으로 돌린다
  for (const fn of [...waveLoop]) fn(dt);
  for (const fn of [...rainLoop]) fn(dt);
  for (const fn of [...meteorLoop]) fn(dt);
  for (const fn of [...rainOrbs]) fn(dt);
}

export function clearAll() {
  for (const z of zones) { /* 즉시 정리 */ }
  zones.length = 0;
  for (const s of spikes) fxRoot?.remove(s.g);
  spikes.length = 0;
  for (const o of shieldOrbs) fxRoot?.remove(o.g);
  shieldOrbs.length = 0;
  for (const s of summons) fxRoot?.remove(s.g);
  summons.length = 0;
  waveLoop.clear(); rainLoop.clear(); meteorLoop.clear(); rainOrbs.clear();
}
