// 마을 — 원작 2D의 네 NPC를 3D 공간에 세운다. 상점·승급·현상금 UI는 main.js가 맡는다.
import * as THREE from '../vendor/three/three.module.js';
import { makeSpriteObject, NPC_DEFS, R, hoodPal, PAL } from './pixels.js';
import { mat, basic, glowSprite, glowTex } from './art.js';
import { hasModel, makeModel } from './models.js';
import { THEMES } from './data.js';

export const TOWN_R = 13;

// 각도를 부드럽게 따라가기 (NPC가 플레이어 쪽으로 천천히 돌아본다)
function lerpAngle(a, b, t) {
  let d = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (d < -Math.PI) d += Math.PI * 2;
  return a + d * t;
}

// 8x8 픽셀 타일 하나를 캔버스 텍스처로
function tileTexture(base, accent) {
  const c = document.createElement('canvas'); c.width = c.height = 8;
  const g = c.getContext('2d');
  g.fillStyle = base; g.fillRect(0, 0, 8, 8);
  g.fillStyle = accent;
  for (const [x, y] of [[1,1],[5,2],[3,5],[6,6],[0,4]]) g.fillRect(x, y, 1, 1);
  const t = new THREE.CanvasTexture(c);
  t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function buildTown(scene) {
  const g = new THREE.Group();
  scene.add(g);
  // 마을도 던전과 같은 팔레트를 쓴다 (1층 '잊힌 지하묘지' 테마) — 색감·조명 통일
  const T0 = THEMES[0];
  const T = { bg: T0.bg, fog: T0.fog, floor: T0.floor, floor2: T0.floor2, stone: T0.stone, accent: T0.accent, flame: 0xffd36e, hemi: T0.hemi, dir: T0.dir };

  // 바닥: 픽셀 돌바닥
  const tex = tileTexture('#2b2842', '#3a3660');
  tex.repeat.set(8, 8);
  const floor = new THREE.Mesh(
    new THREE.CircleGeometry(TOWN_R + 8.5, 40),
    new THREE.MeshStandardMaterial({ map: tex, roughness: 0.95, metalness: 0 }),
  );
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; g.add(floor);

  // 던전과 같은 돌판 바닥 + 테두리 단
  for (let r = 0; r < 3; r++) {
    const rad = 4.6 + r * 3.4;
    const count = 8 + r * 6;
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + r * 0.27;
      const tile = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.1, 2.5),
        mat(i % 4 === 0 ? T.floor2 : T.floor, { roughness: 1 }));
      tile.position.set(Math.cos(a) * rad, 0.05, Math.sin(a) * rad);
      tile.rotation.y = -a; tile.receiveShadow = true; g.add(tile);
    }
  }
  for (let t = 0; t < 2; t++) {
    const rr = 11.4 + t * 1.5;
    const step = new THREE.Mesh(new THREE.RingGeometry(rr, rr + 1.5, 40),
      basic(t % 2 ? T.floor2 : T.stone, { side: THREE.DoubleSide }));
    step.rotation.x = -Math.PI / 2; step.position.y = 0.13 + t * 0.02; g.add(step);
  }

  // 던전과 같은 룬 링
  const rune = new THREE.Mesh(new THREE.RingGeometry(4.0, 4.6, 48),
    basic(T.accent, { transparent: true, opacity: 0.16, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false }));
  rune.rotation.x = -Math.PI / 2; rune.position.y = 0.14; g.add(rune);

  // 던전과 같은 높은 기둥 (마을 외곽)
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    const x = Math.cos(a) * 20, z = Math.sin(a) * 20;
    const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.75, 8.5, 7), mat(T.stone));
    pillar.position.set(x, 4.25, z); pillar.castShadow = true; g.add(pillar);
    const base = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.2, 0.5, 7), mat(T.floor2));
    base.position.set(x, 0.25, z); g.add(base);
    const top = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.6, 0.55, 7), mat(T.floor2));
    top.position.set(x, 8.5, z); g.add(top);
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.06, 5, 8), basic(T.accent, { transparent: true, opacity: 0.55 }));
    band.position.set(x, 5.2, z); band.rotation.x = Math.PI / 2; g.add(band);
  }

  // 던전처럼 떠도는 마법 입자 — 각진 다면체 대신 부드러운 불티
  const moteGeo = new THREE.PlaneGeometry(1, 1);
  const moteMat = new THREE.MeshBasicMaterial({ map: glowTex, color: T.accent, transparent: true, opacity: 0.6,
    blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
  const motes = new THREE.InstancedMesh(moteGeo, moteMat, 60);
  g.add(motes);

  // 중앙 분수
  const fount = new THREE.Group();
  const basin = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 2.3, 0.5, 12), mat(0x4a4670));
  basin.position.y = 0.25; fount.add(basin);
  const water = new THREE.Mesh(new THREE.CircleGeometry(1.85, 12), basic(0x6fc8ff, { transparent: true, opacity: 0.55 }));
  water.rotation.x = -Math.PI / 2; water.position.y = 0.46; fount.add(water);
  const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.42, 2.4, 8), mat(0x5a5488));
  pillar.position.y = 1.5; fount.add(pillar);
  const top = new THREE.Mesh(new THREE.IcosahedronGeometry(0.55, 0), basic(0xa678ff));
  top.position.y = 2.9; fount.add(top);
  const fGlow = glowSprite(0xa678ff, 4.5); fGlow.position.y = 2.9; fount.add(fGlow);
  fount.add(new THREE.PointLight(0xa678ff, 10, 12, 2));
  g.add(fount);

  // 둘레 건물 실루엣 — 카메라가 들어가지 않도록 바깥으로 멀리
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + 0.4;
    const h = 6 + (i % 3) * 3;
    const b = new THREE.Mesh(new THREE.BoxGeometry(4.4, h, 4.4), mat(0x2a2444));
    b.position.set(Math.cos(a) * 26, h / 2, Math.sin(a) * 26);
    b.rotation.y = -a; g.add(b);
    const roof = new THREE.Mesh(new THREE.ConeGeometry(3.6, 3, 4), mat(0x3a2f60));
    roof.position.set(b.position.x, h + 1.4, b.position.z); roof.rotation.y = -a + Math.PI / 4; g.add(roof);
    const win = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 1.3), basic(0xffd36e));
    win.position.set(Math.cos(a) * 23.7, 2.4 + (i % 2) * 2.4, Math.sin(a) * 23.7);
    win.lookAt(0, win.position.y, 0); g.add(win);
  }

  // 가로등
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.1, 2.6, 5), mat(0x3a3458));
    post.position.set(Math.cos(a) * 9, 1.3, Math.sin(a) * 9); g.add(post);
    const lamp = glowSprite(0xffd36e, 2.2);
    lamp.position.set(post.position.x, 2.7, post.position.z); g.add(lamp);
    const pl = new THREE.PointLight(0xffd36e, 8, 12, 2);
    pl.position.copy(lamp.position); g.add(pl);
  }

  // NPC 네 명
  const npcs = [];
  const spots = [
    { key: 'eldrin',  x: -6.5, z: -5.2, labelY: 3.05 },
    { key: 'luna',    x:  6.5, z: -5.2, labelY: 3.05 },
    { key: 'thorgan', x: -6.5, z:  5.4, labelY: 3.05 },
    { key: 'quest',   x:  6.5, z:  5.4, labelY: 3.05 },
    { key: 'raon',    x:  0.0, z: -3.4, labelY: 3.55 },
  ];
  for (const s of spots) {
    const def = NPC_DEFS[s.key];
    // 우리 편 NPC는 밝고 귀여운 KayKit 모델 (원래 색 그대로)
    const NPC_MODEL = {
      eldrin: ['kkMage', { hide: ['Spellbook', '1H_Wand'] }],
      luna: ['kkRogueHooded', { hide: ['Crossbow', 'Knife', 'Throwable'] }],
      thorgan: ['kkBarbarian', { hide: ['Mug', '2H_Axe', '1H_Axe_Offhand', 'Barbarian_Round_Shield'] }],
      quest: ['kkRogue', { hide: ['Crossbow', 'Throwable', 'Knife_Offhand'] }],
      raon: ['kkKnight', { hide: ['2H_Sword', '1H_Sword_Offhand', 'Badge_Shield', 'Rectangle_Shield', 'Spike_Shield'] }],
    };
    const nm = NPC_MODEL[s.key];
    const ng = nm && hasModel(nm[0])
      ? makeModel(nm[0], { height: 2.0, bright: true, shadow: false, anim: 'idle', ...nm[1] })
      : makeSpriteObject(def.rows(), def.map, def.h, { glow: 0.2, shadow: false, dark: 1.15 });
    const wrap = new THREE.Group();
    wrap.add(ng);
    wrap.position.set(s.x, 0, s.z);
    // 이름표 — NPC 머리 위에 떠 있고 겹치면 위로 올린다
    const label = new THREE.Mesh(
      new THREE.PlaneGeometry(2.5, 0.52),
      new THREE.MeshBasicMaterial({ map: namePlate(def.name), transparent: true, depthWrite: false, toneMapped: false }),
    );
    label.position.y = s.labelY || 3.05;
    label.renderOrder = 5;
    wrap.add(label);
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(1.0, 1.25, 16),
      basic(0xa678ff, { transparent: true, opacity: 0.38, side: THREE.DoubleSide }),
    );
    ring.rotation.x = -Math.PI / 2; ring.position.y = 0.03; wrap.add(ring);
    g.add(wrap);
    npcs.push({ key: s.key, name: def.name, hint: def.hint, g: wrap, sprite: ng, ring, label, pos: new THREE.Vector3(s.x, 0, s.z) });
  }

  // 마을 출입구(던전 포탈)
  const gate = new THREE.Group();
  const arch = new THREE.Mesh(new THREE.TorusGeometry(2.2, 0.22, 6, 20, Math.PI), mat(0x6a5aa8));
  arch.position.y = 2.2; gate.add(arch);
  const portal = new THREE.Mesh(
    new THREE.CircleGeometry(2.0, 24),
    basic(0xb98cff, { transparent: true, opacity: 0.35, side: THREE.DoubleSide }),
  );
  portal.position.y = 2.0; gate.add(portal);
  const gateGlow = glowSprite(0xb98cff, 7); gateGlow.position.y = 2.0; gate.add(gateGlow);
  gate.position.set(0, 0, -11.5);
  g.add(gate);

  // 지하 균열문 — 2D의 지하 던전 입구를 마을 서쪽에 세운다
  const deep = new THREE.Group();
  const dArch = new THREE.Mesh(new THREE.TorusGeometry(2.1, 0.2, 6, 20, Math.PI), mat(0x4a2a66));
  dArch.position.y = 2.1; deep.add(dArch);
  const rift = new THREE.Mesh(
    new THREE.CircleGeometry(1.9, 22),
    basic(0xc94cff, { transparent: true, opacity: 0.4, side: THREE.DoubleSide }),
  );
  rift.position.y = 1.95; deep.add(rift);
  const riftGlow = glowSprite(0xc94cff, 7); riftGlow.position.y = 1.95; deep.add(riftGlow);
  const riftLight = new THREE.PointLight(0xc94cff, 9, 14, 2); riftLight.position.y = 2.2; deep.add(riftLight);
  deep.position.set(-11.5, 0, 0);
  deep.rotation.y = Math.PI / 2;
  g.add(deep);

  g.userData = { npcs, gate, portal, fount, water, top, gateGlow, motes, deep, rift, riftGlow };
  return g;
}

function namePlate(text) {
  const c = document.createElement('canvas');
  c.width = 128; c.height = 26;
  const g = c.getContext('2d');
  g.fillStyle = 'rgba(6,8,26,.85)'; g.fillRect(0, 0, 128, 26);
  g.strokeStyle = '#a3acdc'; g.lineWidth = 2; g.strokeRect(1, 1, 126, 24);
  g.fillStyle = '#ffe27a';
  g.font = 'bold 14px "Do Hyeon","Malgun Gothic",sans-serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(text, 64, 14);
  const t = new THREE.CanvasTexture(c);
  t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function animateTown(town, camera, t, dt) {
  const d = town.userData;
  // 떠도는 입자를 던전처럼 갱신
  if (d.motes) {
    if (!d.moteData) {
      d.moteData = [];
      d.moteDummy = new THREE.Object3D();
      for (let i = 0; i < d.motes.count; i++) {
        d.moteData.push({ a: Math.random() * Math.PI * 2, r: Math.random() * 13, y: 0.5 + Math.random() * 6, s: 0.4 + Math.random() * 1.2, sp: 0.15 + Math.random() * 0.3 });
      }
    }
    for (let i = 0; i < d.motes.count; i++) {
      const m = d.moteData[i];
      const a = m.a + t * m.sp * 0.15;
      d.moteDummy.position.set(Math.cos(a) * m.r, m.y + Math.sin(t * m.sp + i) * 0.45, Math.sin(a) * m.r);
      // 카메라를 향하는 부드러운 불티
      d.moteDummy.quaternion.copy(camera.quaternion);
      d.moteDummy.scale.setScalar(m.s * 0.22 * (0.7 + Math.sin(t * 2 + i) * 0.25));
      d.moteDummy.updateMatrix();
      d.motes.setMatrixAt(i, d.moteDummy.matrix);
    }
    d.motes.instanceMatrix.needsUpdate = true;
  }
  d.top.rotation.y += dt * 0.7;
  d.water.rotation.z += dt * 0.25;
  d.fount.userData.phase = (d.fount.userData.phase || 0) + dt;
  for (const n of d.npcs) {
    // NPC는 자기 자리에서 플레이어 쪽으로 살짝 돌아본다
    const yaw = Math.atan2(camera.position.x - n.pos.x, camera.position.z - n.pos.z);
    n.sprite.rotation.y = lerpAngle(n.sprite.rotation.y, yaw, 0.16);
    n.sprite.position.y = Math.sin(t * 1.6 + n.pos.x) * 0.045;
    n.ring.material.opacity = 0.28 + Math.sin(t * 2 + n.pos.x) * 0.1;
    n.label.quaternion.copy(camera.quaternion);
  }
  d.gate.userData.phase = (d.gate.userData.phase || 0) + dt;
  d.portal.material.opacity = 0.28 + Math.sin(t * 2.4) * 0.12;
  d.gateGlow.scale.setScalar(6.4 + Math.sin(t * 3) * 0.5);
  if (d.rift) {
    d.rift.material.opacity = 0.3 + Math.sin(t * 1.8) * 0.13;
    d.riftGlow.scale.setScalar(6.2 + Math.sin(t * 2.2) * 0.6);
    d.riftGlow.rotation.z += dt * 0.3;
  }
}
