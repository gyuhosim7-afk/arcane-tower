// 1대1 결투 — 2D와 같은 규칙: 체력 1000, 기본 공격과 순간이동만, 90초.
// 마을과 별개의 작은 경기장을 세우고 서버가 중계해 준다.
import * as THREE from '../vendor/three/three.module.js';
import { makeSpriteObject, R, hoodPal, HERO_PAL } from './pixels.js';
import { hasModel, makeModel } from './models.js';
import { glowSprite } from './art.js';
import { ELEMENT_BY_ID } from './data.js';

export const DU = {
  on: false, done: false, t: 0, dur: 90, hp: 1000, ohp: 1000,
  o: null, side: 1, nick: '', el: 'dark', group: null, bolts: [],
  castCd: 0, mvT: 0, lastHp: 1000, ox: 0, oz: 0, tx: 0, tz: 0, of: 1, startAt: 0,
};

let H = {};
let scene = null;
export function setHooks(h) { H = h; }

const ARENA_R = 9;
const CENTER = { x: 0, z: 0 };

// ---------------------------------------------------------------- 경기장
export function attach(sc) {
  scene = sc;
  const g = new THREE.Group();
  g.name = 'duelArena';
  g.visible = false;
  scene.add(g);

  const floor = new THREE.Mesh(
    new THREE.CircleGeometry(ARENA_R, 48),
    new THREE.MeshStandardMaterial({ color: 0x232038, roughness: 0.95 }),
  );
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true;
  g.add(floor);

  for (let i = 0; i < 3; i++) {
    const r = 2.4 + i * 2.6;
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(r, r + 0.12, 64),
      new THREE.MeshBasicMaterial({ color: i === 2 ? 0x9d5cff : 0x4a3f8a, transparent: true, opacity: i === 2 ? 0.55 : 0.35, side: THREE.DoubleSide, depthWrite: false }),
    );
    ring.rotation.x = -Math.PI / 2; ring.position.y = 0.02;
    g.add(ring);
  }

  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const x = Math.cos(a) * (ARENA_R + 0.6), z = Math.sin(a) * (ARENA_R + 0.6);
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.42, 3.2, 6),
      new THREE.MeshStandardMaterial({ color: 0x3a3358, roughness: 0.9 }));
    p.position.set(x, 1.6, z); p.castShadow = true;
    g.add(p);
    const orb = glowSprite(0x9d7bff, 1.8);
    orb.position.set(x, 3.5, z);
    g.add(orb);
    const light = new THREE.PointLight(0x9d7bff, 4, 10, 2);
    light.position.set(x, 3.2, z);
    g.add(light);
  }

  const wall = new THREE.Mesh(
    new THREE.CylinderGeometry(ARENA_R + 0.75, ARENA_R + 0.75, 1.2, 48, 1, true),
    new THREE.MeshBasicMaterial({ color: 0x7a5cff, transparent: true, opacity: 0.14, side: THREE.DoubleSide, depthWrite: false }),
  );
  wall.position.y = 0.6; g.add(wall);

  DU.group = g;
}

function makeOpponent(el, nick) {
  const grp = new THREE.Group();
  const pal = HERO_PAL[el] || HERO_PAL.dark;
  const sp = hasModel('wizard')
    ? makeModel('wizard', { height: 2.15, tint: new THREE.Color(pal[0]).getHex(), tintK: 0.4, dark: 1.15, rim: 0xff7a8a, anim: 'idle' })
    : makeSpriteObject(R.hood, hoodPal(pal, '#c9a6ff'), 2.3, { glow: 0.2, shadow: true, dark: 1.15 });
  grp.add(sp);
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.5, 0.7, 18),
    new THREE.MeshBasicMaterial({ color: 0xff7a8a, transparent: true, opacity: 0.8, side: THREE.DoubleSide, depthWrite: false }),
  );
  ring.rotation.x = -Math.PI / 2; ring.position.y = 0.04;
  grp.add(ring);
  const nameTag = document.createElement('div');
  nameTag.className = 'mpTag';
  nameTag.style.display = 'none';
  nameTag.innerHTML = `<s>「결투」</s> ${nick}`;
  document.getElementById('hud').appendChild(nameTag);
  grp.userData = { sp, ring, tag: nameTag };
  return grp;
}

// ---------------------------------------------------------------- 시작 / 종료
export function startDuel(m) {
  if (DU.on) return;
  DU.on = true; DU.done = false; DU.t = 0; DU.hp = 1000; DU.ohp = 1000;
  DU.sentDend = false;
  DU.nick = m.nick || '도전자';
  DU.el = ELEMENT_BY_ID[m.el] ? m.el : 'dark';
  DU.side = m.side === 0 ? 0 : 1;
  DU.bolts.splice(0).forEach(b => DU.group.remove(b.g));
  DU.startAt = performance.now();
  DU.lastHp = 1000;

  H.enterArena?.();
  const S = H.state();
  DU.prevHp = { hp: S.hp, maxHp: S.maxHp };
  S.maxHp = 1000; S.hp = 1000;
  const sign = DU.side ? 1 : -1;
  S.pos.set(CENTER.x, 0, CENTER.z + sign * 3.6);
  S.vel.set(0, 0, 0);
  S.facing = sign > 0 ? Math.PI : 0;
  S.aim = S.facing;

  if (DU.o) { DU.group.remove(DU.o); DU.o.userData.tag?.remove(); }
  DU.o = makeOpponent(DU.el, DU.nick);
  DU.o.position.set(CENTER.x, 0, CENTER.z - sign * 3.6);
  DU.group.add(DU.o);
  DU.group.visible = true;
  DU.ox = DU.tx = DU.o.position.x; DU.oz = DU.tz = DU.o.position.z;
  DU.of = DU.side ? 1 : -1;

  H.toast?.(`${DU.nick} 님과 결투 시작! 기본 공격과 순간이동만 쓸 수 있습니다`, 3200);
  H.sfx?.boss?.();
  H.setDuelHud?.(true);
  H.closeModal?.();
  H.syncHud?.();
}

export function endDuel(res, silent) {
  if (!DU.on || DU.done) return;
  DU.done = true;
  const verdict = res === 'time' ? (DU.hp > DU.ohp ? 'win' : DU.hp < DU.ohp ? 'lose' : 'draw') : res;
  DU.res = verdict;
  // 서버 규칙: 'dend'를 보낸 쪽이 패배로 기록되고 상대가 승리한다.
  // 그래서 지거나 시간이 끝났을 때만 알린다 (이겼을 때는 상대가 알려 준다).
  if (!DU.sentDend) {
    DU.sentDend = true;
    if (verdict === 'lose') H.sendDuel?.({ t: 'dend', res: 'lose' });
    else if (res === 'time') H.sendDuel?.({ t: 'dend', res: 'time' });
    else if (res === 'quit') H.sendDuel?.({ t: 'dend', res: 'quit' });
  }
  if (!silent && verdict === 'win') { /* 상대가 결과를 보내면 그때 처리 */ }
  if (!silent) {
    if (verdict === 'win') { H.toast?.('결투 승리!', 3200); H.flash?.(0.3, '#ffe27a'); H.sfx?.levelup?.(); }
    else if (verdict === 'lose') { H.toast?.('결투 패배…', 2800); H.flash?.(0.3, '#ff5a6a'); }
    else { H.toast?.('결투 무승부', 2400); }
  }
  DU.on = false;
  if (DU.prevHp) {
    const S = H.state();
    S.maxHp = DU.prevHp.maxHp;
    S.hp = Math.max(1, Math.min(DU.prevHp.hp, S.maxHp));
    DU.prevHp = null;
  }
  if (DU.o) { DU.group.remove(DU.o); DU.o.userData.tag?.remove(); DU.o = null; }
  DU.group.visible = false;
  DU.bolts.splice(0).forEach(b => DU.group.remove(b.g));
  H.setDuelHud?.(false);
  H.leaveArena?.();
  H.syncHud?.();
}

function finish(res) {
  if (DU.done) return;
  endDuel(res);
}

// 상대가 확인한 피해를 내 쪽에서도 반영한다
export function hurtMe(amount) {
  if (!DU.on || DU.done) return;
  DU.hp = Math.max(0, DU.hp - amount);
  H.sfx?.hurt?.();
  H.flash?.(0.12, '#ff2a3a');
  H.addShake?.(0.2);
  if (DU.hp <= 0) finish('lose');   // 체력이 0이 되는 즉시 종료 (다음 프레임을 기다리지 않음)
}

// ---------------------------------------------------------------- 수신
export function recv(d) {
  if (!DU.on || !d) return;
  const S = H.state();
  if (d.k === 'm') {
    DU.tx = (+d.x) / 10 - 200; DU.tz = (+d.y) / 10 - 200;
    DU.of = d.f < 0 ? -1 : 1;
  } else if (d.k === 'bl') {
    H.sfx?.teleport?.();
    const bo = glowSprite(0x9d7bff, 3);
    bo.position.set(DU.ox, 1, DU.oz);
    DU.group.add(bo);
    setTimeout(() => { DU.group.remove(bo); }, 320);
  } else if (d.k === 's') {
    const ox = (+d.x) / 10 - 200, oz = (+d.y) / 10 - 200;
    spawnBolt(ox, oz, +d.a || 0, true);
    H.sfx?.arrow?.();
  } else if (d.k === 'hp') {
    DU.ohp = Math.max(0, Math.min(1000, +d.hp || 0));
  }
}

// ---------------------------------------------------------------- 탄
function spawnBolt(x, z, ang, theirs) {
  if (!DU.group) return;
  const g = new THREE.Group();
  const core = new THREE.Mesh(
    new THREE.SphereGeometry(0.16, 6, 5),
    new THREE.MeshBasicMaterial({ color: theirs ? 0xff8a9a : 0xd9c2ff, toneMapped: false }),
  );
  const glow = glowSprite(theirs ? 0xff6a7a : 0xb98cff, 1.1);
  g.add(core, glow);
  g.position.set(x, 1.3, z);
  DU.group.add(g);
  DU.bolts.push({ g, dx: Math.sin(ang), dz: Math.cos(ang), life: 2.2, theirs });
}

export function shoot() {
  if (!DU.on || DU.done) return;
  if (DU.castCd > 0) return;
  DU.castCd = 0.34;
  const S = H.state();
  const a = S.aim;
  spawnBolt(S.pos.x, S.pos.z, a, false);
  H.sendDuel?.({ t: 'drel', d: { k: 's', x: Math.round((S.pos.x + 200) * 10), y: Math.round((S.pos.z + 200) * 10), a: +a.toFixed(3) } });
  H.sfx?.arrow?.();
  H.particlesAt?.(S.pos.clone().setY(1.3), 0xb98cff, 4);
}

// ---------------------------------------------------------------- 매 프레임
export function update(dt) {
  if (!DU.on) return;
  const S = H.state();
  DU.t += dt;
  DU.castCd -= dt;

  const dx0 = S.pos.x - CENTER.x, dz0 = S.pos.z - CENTER.z;
  const rr = Math.hypot(dx0, dz0);
  if (rr > ARENA_R - 0.6) {
    S.pos.x = CENTER.x + (dx0 / rr) * (ARENA_R - 0.6);
    S.pos.z = CENTER.z + (dz0 / rr) * (ARENA_R - 0.6);
  }
  DU.mvT += dt;
  if (DU.mvT >= 0.05) {
    DU.mvT = 0;
    H.sendDuel?.({
      t: 'drel',
      d: { k: 'm', x: Math.round((S.pos.x + 200) * 10), y: Math.round((S.pos.z + 200) * 10), f: Math.cos(S.facing) < 0 ? -1 : 1 },
    });
  }

  if (DU.o) {
    const k = 1 - Math.pow(0.0008, dt);
    DU.ox += (DU.tx - DU.ox) * k;
    DU.oz += (DU.tz - DU.oz) * k;
    DU.o.position.set(DU.ox, Math.abs(Math.sin(performance.now() / 260)) * 0.04, DU.oz);
    const mdx = DU.tx - DU.ox, mdz = DU.tz - DU.oz;
    if (Math.hypot(mdx, mdz) > 0.05) DU.o.rotation.y = Math.atan2(mdx, mdz);
    DU.o.userData.sp?.userData?.play?.(Math.hypot(mdx, mdz) > 0.05 ? 'run' : 'idle');
    DU.o.userData.ring.material.opacity = 0.45 + Math.sin(performance.now() / 300) * 0.2;
    if (H.camera) {
      const v = new THREE.Vector3(DU.ox, 2.8, DU.oz).project(H.camera());
      const el = DU.o.userData.tag;
      if (v.z < 1) {
        el.style.display = 'block';
        el.style.left = ((v.x * 0.5 + 0.5) * innerWidth) + 'px';
        el.style.top = ((-v.y * 0.5 + 0.5) * innerHeight) + 'px';
      } else el.style.display = 'none';
    }
  }

  for (let i = DU.bolts.length - 1; i >= 0; i--) {
    const b = DU.bolts[i];
    b.life -= dt;
    b.g.position.x += b.dx * 24 * dt;
    b.g.position.z += b.dz * 24 * dt;
    let hit = false;
    if (b.theirs) {
      if (Math.hypot(b.g.position.x - S.pos.x, b.g.position.z - S.pos.z) < 0.85) {
        hit = true;
        hurtMe(100);
      }
    } else if (DU.o && Math.hypot(b.g.position.x - DU.ox, b.g.position.z - DU.oz) < 0.9) {
      hit = true;
      DU.ohp = Math.max(0, DU.ohp - 100);
      H.particlesAt?.(b.g.position.clone(), 0xffd36e, 8);
      H.sfx?.hit?.();
    }
    if (hit || b.life <= 0 || Math.hypot(b.g.position.x, b.g.position.z) > ARENA_R + 2) {
      DU.group.remove(b.g);
      DU.bolts.splice(i, 1);
    }
  }

  H.duelHud?.(DU.hp, DU.ohp, Math.max(0, DU.dur - DU.t), DU.nick);

  if (DU.hp <= 0) { finish('lose'); return; }
  if (DU.ohp <= 0) { finish('win'); return; }
  if (DU.t >= DU.dur) finish('time');
}

export const active = () => DU.on && !DU.done;
export const hudActive = () => DU.on;
