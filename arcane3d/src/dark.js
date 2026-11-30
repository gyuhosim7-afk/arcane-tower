// 다크 판타지(디아블로 느낌) 3D 몬스터 — 직접 만든 모델
import * as THREE from '../vendor/three/three.module.js';
import { slimeBodyGeo } from './toon.js';

const texCache = new Map();
function canvasTex(key, w, h, draw, repeat = false) {
  if (texCache.has(key)) return texCache.get(key);
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'));
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  texCache.set(key, t);
  return t;
}
// 빛나는 핏줄 (고정 시드라 매번 같은 무늬)
function veinTex() {
  return canvasTex('veins', 512, 512, (x) => {
    let seed = 7;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    x.fillStyle = '#000'; x.fillRect(0, 0, 512, 512);
    x.strokeStyle = '#9dff4a'; x.lineCap = 'round';
    for (let i = 0; i < 26; i++) {
      x.lineWidth = 1 + rnd() * 3;
      x.beginPath();
      let px = rnd() * 512, py = rnd() * 512;
      x.moveTo(px, py);
      for (let k = 0; k < 6; k++) { px += (rnd() - 0.5) * 90; py += (rnd() - 0.5) * 90; x.lineTo(px, py); }
      x.stroke();
    }
  }, true);
}
function bumpTex() {
  return canvasTex('bump', 256, 256, (x) => {
    let seed = 3;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 4000; i++) {
      const v = rnd() * 255 | 0;
      x.fillStyle = `rgb(${v},${v},${v})`;
      x.fillRect(rnd() * 256, rnd() * 256, 3, 3);
    }
  }, true);
}
function glowTex() {
  return canvasTex('eyeGlow', 64, 64, (x) => {
    const gr = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(255,200,60,0.9)'); gr.addColorStop(1, 'rgba(255,80,0,0)');
    x.fillStyle = gr; x.fillRect(0, 0, 64, 64);
  });
}

// 울퉁불퉁하고 바닥으로 흘러내리는 몸
let lumpGeo = null;
function lumpyGeo() {
  if (lumpGeo) return lumpGeo;
  const g = slimeBodyGeo().clone();
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    if (y < 0.01) continue;
    const n = 0.07 * Math.sin(x * 5.3 + y * 4.1) + 0.05 * Math.sin(z * 7.7 - y * 6.3) + 0.03 * Math.sin(x * 13 + z * 11);
    const drip = y < 0.45 ? 0.08 * Math.max(0, Math.sin(Math.atan2(z, x) * 7)) : 0;
    p.setXYZ(i, x * (1 + n + drip), y * (1 + n * 0.3), z * (1 + n + drip));
  }
  g.computeVertexNormals();
  lumpGeo = g;
  return g;
}

// 피격 번쩍임: material.color.setScalar(v) 호출을 받아 몸을 밝게 만든다
function flashHandle(mat) {
  const base = mat.color.clone(), em = mat.emissiveIntensity;
  let cur = 1;
  return {
    color: {
      setScalar(v) {
        if (v === cur) return;
        cur = v;
        mat.color.copy(base).multiplyScalar(v > 1 ? 4 : 1);
        mat.emissiveIntensity = v > 1 ? em * 2.2 : em;
      },
      set() {},
    },
  };
}

export function createDarkSlime(opts = {}) {
  const root = new THREE.Group();
  const g = new THREE.Group();
  root.add(g);
  const body = new THREE.Mesh(lumpyGeo(), new THREE.MeshStandardMaterial({
    color: 0x1c2a16, roughness: 0.28, metalness: 0.1,
    emissive: 0x5cff2a, emissiveMap: veinTex(), emissiveIntensity: 0.9,
    bumpMap: bumpTex(), bumpScale: 1.5,
  }));
  body.castShadow = true;
  g.add(body);
  body.updateMatrixWorld(true);
  const ray = new THREE.Raycaster();
  const place = (o, x, y, push = 0) => {
    ray.set(new THREE.Vector3(x, y, 5), new THREE.Vector3(0, 0, -1));
    const h = ray.intersectObject(body, false)[0];
    if (!h) return o;
    o.position.copy(h.point).addScaledVector(h.face.normal, push);
    o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), h.face.normal);
    g.add(o);
    return o;
  };
  // 이글거리는 노란 눈 (찢어진 모양)
  const eyeM = new THREE.MeshBasicMaterial({ color: 0xffd23a, toneMapped: false });
  const pupM = new THREE.MeshBasicMaterial({ color: 0x220000 });
  const glowM = new THREE.SpriteMaterial({ map: glowTex(), blending: THREE.AdditiveBlending, depthWrite: false });
  for (const sx of [-1, 1]) {
    const e = place(new THREE.Mesh(new THREE.SphereGeometry(0.13, 20, 12), eyeM), sx * 0.3, 0.92, 0);
    e.scale.set(1.3, 0.55, 0.4); e.rotateZ(sx * -0.4);
    const pu = new THREE.Mesh(new THREE.SphereGeometry(0.05, 10, 8), pupM);
    pu.position.copy(e.position).add(new THREE.Vector3(0, 0, 0.05)); pu.scale.set(0.35, 1.1, 0.5);
    g.add(pu);
    const sp = new THREE.Sprite(glowM);
    sp.position.copy(e.position); sp.scale.setScalar(0.55);
    g.add(sp);
  }
  // 이빨 달린 입
  const mouth = place(new THREE.Mesh(new THREE.CircleGeometry(0.32, 20), new THREE.MeshBasicMaterial({ color: 0x050203 })), 0, 0.48, 0.01);
  mouth.scale.set(1.3, 0.5, 1);
  const teethM = new THREE.MeshStandardMaterial({ color: 0xd8d0b0, roughness: 0.5 });
  const toothG = new THREE.ConeGeometry(0.045, 0.16, 5);
  for (let i = 0; i < 7; i++) {
    const xx = -0.33 + i * 0.11;
    const t = new THREE.Mesh(toothG, teethM);
    t.position.copy(mouth.position).add(new THREE.Vector3(xx, 0.12 - Math.abs(xx) * 0.15, 0.05));
    t.rotation.z = Math.PI;
    g.add(t);
    if (i % 2 === 0) { const b = t.clone(); b.position.y -= 0.24; b.rotation.z = 0; g.add(b); }
  }
  // 바닥에 떨어진 독 방울
  const dropM = new THREE.MeshBasicMaterial({ color: 0x8dff50, toneMapped: false });
  const dropG = new THREE.SphereGeometry(1, 10, 8);
  for (let i = 0; i < 5; i++) {
    const a = i * 1.3 + 0.4;
    const d = new THREE.Mesh(dropG, dropM);
    d.position.set(Math.cos(a) * 1.25, 0.04, Math.sin(a) * 1.15 + 0.15);
    d.scale.set(0.07, 0.035, 0.07);
    root.add(d);
  }
  g.scale.setScalar(opts.size ?? 0.95);
  root.userData.pixelMat = flashHandle(body.material);
  root.userData.dark = true;
  return root;
}

// ---------- 공통 ----------
function flashMany(mats) {
  const bases = mats.map(m => m.color.clone());
  let cur = 1;
  return {
    color: {
      setScalar(v) {
        if (v === cur) return;
        cur = v;
        mats.forEach((m, i) => m.color.copy(bases[i]).multiplyScalar(v > 1 ? 3 : 1));
      },
      set() {},
    },
  };
}
function eyeGlow(color, size) {
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({
    map: canvasTex('glow' + color, 64, 64, (x) => {
      const c = new THREE.Color(color);
      const rgb = `${c.r * 255 | 0},${c.g * 255 | 0},${c.b * 255 | 0}`;
      const gr = x.createRadialGradient(32, 32, 0, 32, 32, 32);
      gr.addColorStop(0, `rgba(${rgb},0.95)`); gr.addColorStop(1, `rgba(${rgb},0)`);
      x.fillStyle = gr; x.fillRect(0, 0, 64, 64);
    }),
    blending: THREE.AdditiveBlending, depthWrite: false,
  }));
  sp.scale.setScalar(size);
  return sp;
}
function shadowDisc(r) {
  const sh = new THREE.Mesh(new THREE.CircleGeometry(r, 20),
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.32, depthWrite: false }));
  sh.rotation.x = -Math.PI / 2; sh.position.y = 0.02;
  return sh;
}
function furTex() {
  return canvasTex('fur', 256, 256, (x) => {
    let seed = 11;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    x.fillStyle = '#808080'; x.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 2600; i++) {
      const v = 60 + rnd() * 150 | 0;
      x.strokeStyle = `rgb(${v},${v},${v})`; x.lineWidth = 1;
      const px = rnd() * 256, py = rnd() * 256;
      x.beginPath(); x.moveTo(px, py); x.lineTo(px + (rnd() - 0.5) * 4, py + 5 + rnd() * 5); x.stroke();
    }
  }, true);
}
function boneTex() {
  return canvasTex('bone', 256, 256, (x) => {
    let seed = 5;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    x.fillStyle = '#d8cfb4'; x.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 900; i++) {
      const v = rnd();
      x.fillStyle = v < 0.5 ? `rgba(90,70,40,${0.08 + rnd() * 0.2})` : `rgba(255,250,230,${rnd() * 0.15})`;
      x.beginPath(); x.arc(rnd() * 256, rnd() * 256, 1 + rnd() * 6, 0, 7); x.fill();
    }
    x.strokeStyle = 'rgba(60,40,20,0.35)';
    for (let i = 0; i < 40; i++) {
      x.lineWidth = 0.5 + rnd();
      x.beginPath(); let px = rnd() * 256, py = rnd() * 256; x.moveTo(px, py);
      for (let k = 0; k < 3; k++) { px += (rnd() - 0.5) * 30; py += (rnd() - 0.5) * 30; x.lineTo(px, py); }
      x.stroke();
    }
  }, true);
}

// ---------- 박쥐 (흡혈 박쥐) ----------
function wingGeo() {
  // 날개 펼친 모양: y = 날개 길이 방향, x = 앞뒤 폭. 뒷전은 물결 모양
  const s = new THREE.Shape();
  s.moveTo(0, 0);
  s.lineTo(0.16, 0.35);
  s.lineTo(0.12, 0.85);
  s.lineTo(0.02, 1.32);           // 날개 끝 (손가락 끝)
  s.quadraticCurveTo(-0.12, 1.05, -0.3, 1.0);
  s.quadraticCurveTo(-0.3, 0.78, -0.5, 0.66);
  s.quadraticCurveTo(-0.42, 0.42, -0.58, 0.28);
  s.quadraticCurveTo(-0.36, 0.12, -0.34, 0.0);
  s.lineTo(0, 0);
  const g = new THREE.ShapeGeometry(s, 10);
  g.rotateY(-Math.PI / 2); // x(폭) → z 축으로: 날개가 펼쳐지면 수평이 된다
  return g;
}
export function createDarkBat() {
  const root = new THREE.Group();
  const g = new THREE.Group();
  root.add(g);
  const fur = new THREE.MeshStandardMaterial({ color: 0x3a2228, roughness: 0.95, bumpMap: furTex(), bumpScale: 2.5 });
  const skin = new THREE.MeshStandardMaterial({ color: 0x5a2a30, roughness: 0.7 });
  const membrane = new THREE.MeshStandardMaterial({ color: 0x4a0f18, roughness: 0.55, side: THREE.DoubleSide, transparent: true, opacity: 0.92 });
  const boneM = new THREE.MeshStandardMaterial({ color: 0x24141a, roughness: 0.6 });
  // 몸통·머리
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.26, 20, 14), fur);
  body.scale.set(1, 1.25, 0.9); body.castShadow = true; g.add(body);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.2, 20, 14), fur);
  head.position.set(0, 0.36, 0.06); head.scale.set(1.05, 0.95, 1); g.add(head);
  const snout = new THREE.Mesh(new THREE.SphereGeometry(0.09, 14, 10), skin);
  snout.position.set(0, 0.31, 0.24); snout.scale.set(1.2, 0.8, 0.9); g.add(snout);
  // 큰 뾰족 귀
  for (const sx of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.34, 4), skin);
    ear.position.set(sx * 0.12, 0.6, 0.02); ear.rotation.z = sx * -0.35; ear.scale.z = 0.5; g.add(ear);
  }
  // 빨간 눈 + 빛
  const eyeM = new THREE.MeshBasicMaterial({ color: 0xff2a1a, toneMapped: false });
  for (const sx of [-1, 1]) {
    const e = new THREE.Mesh(new THREE.SphereGeometry(0.04, 10, 8), eyeM);
    e.position.set(sx * 0.08, 0.4, 0.22); e.scale.set(1.3, 0.8, 0.6); g.add(e);
    const gl = eyeGlow(0xff3a1a, 0.3); gl.position.copy(e.position); g.add(gl);
  }
  // 송곳니
  const fangM = new THREE.MeshStandardMaterial({ color: 0xeee6cc, roughness: 0.4 });
  for (const sx of [-1, 1]) {
    const f = new THREE.Mesh(new THREE.ConeGeometry(0.018, 0.09, 5), fangM);
    f.position.set(sx * 0.04, 0.24, 0.29); f.rotation.x = Math.PI; g.add(f);
  }
  // 날개 (main.js가 wingL/wingR의 rotation.z로 날갯짓시킨다)
  const wg = wingGeo();
  const mkWing = (sx) => {
    const pivot = new THREE.Group();
    pivot.position.set(sx * 0.18, 0.12, 0);
    // 날개막을 앞쪽으로 기울여 정면·위에서 모두 잘 보이게
    const tilt = new THREE.Group(); tilt.rotation.y = 0.75; pivot.add(tilt);
    const m = new THREE.Mesh(wg, membrane);
    m.castShadow = true;
    tilt.add(m);
    // 손가락 뼈
    for (const [y, z, len, rx] of [[0.66, -0.02, 1.3, 0.04], [0.5, -0.2, 1.0, -0.42], [0.36, -0.28, 0.72, -0.85]]) {
      const b = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.02, len * 0.72, 5), boneM);
      b.position.set(0, y * 0.95, z * 0.55); b.rotation.x = rx; tilt.add(b);
    }
    if (sx < 0) pivot.scale.x = -1;
    g.add(pivot);
    return pivot;
  };
  const wingL = mkWing(-1), wingR = mkWing(1);
  // 날개는 y축으로 뻗어 있다 → rotation.z = ±90°일 때 옆으로 펼쳐진다
  wingL.rotation.z = Math.PI / 2; wingR.rotation.z = -Math.PI / 2;
  g.scale.setScalar(1.15);
  root.add(shadowDisc(0.45));
  root.userData.wingL = wingL; root.userData.wingR = wingR;
  root.userData.pixelMat = flashMany([fur, skin, membrane]);
  root.userData.dark = true;
  return root;
}

// ---------- 해골 전사 ----------
export function createDarkSkeleton() {
  const root = new THREE.Group();
  const g = new THREE.Group();
  root.add(g);
  const bone = new THREE.MeshStandardMaterial({ color: 0xc9bc98, roughness: 0.82, map: boneTex() });
  const dark = new THREE.MeshStandardMaterial({ color: 0x14100c, roughness: 1 });
  const rust = new THREE.MeshStandardMaterial({ color: 0x6a5a4a, roughness: 0.5, metalness: 0.75 });
  const cloth = new THREE.MeshStandardMaterial({ color: 0x3a1418, roughness: 1, side: THREE.DoubleSide });
  const cyl = (r1, r2, len) => new THREE.CylinderGeometry(r1, r2, len, 8);
  const limb = (parent, len, r = 0.045) => {
    const m = new THREE.Mesh(cyl(r, r * 0.8, len), bone);
    m.position.y = -len / 2; m.castShadow = true; parent.add(m);
    const knob = new THREE.Mesh(new THREE.SphereGeometry(r * 1.5, 8, 6), bone);
    knob.position.y = -len; parent.add(knob);
    return knob;
  };
  // 골반·척추
  const hips = new THREE.Group(); hips.position.y = 0.95; g.add(hips);
  const pelvis = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.05, 6, 12, Math.PI), bone);
  pelvis.rotation.x = Math.PI / 2; pelvis.rotation.z = Math.PI; hips.add(pelvis);
  for (let i = 0; i < 6; i++) {
    const v = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.05, 0.06, 8), bone);
    v.position.y = 0.06 + i * 0.075; hips.add(v);
  }
  // 갈비뼈
  const chest = new THREE.Group(); chest.position.y = 0.42; hips.add(chest);
  for (let i = 0; i < 4; i++) {
    const rib = new THREE.Mesh(new THREE.TorusGeometry(0.17 - i * 0.012, 0.018, 5, 16, Math.PI * 1.55), bone);
    rib.rotation.x = Math.PI / 2; rib.rotation.z = Math.PI * 0.72;
    rib.position.y = i * 0.075; rib.position.z = 0.01; rib.scale.set(1.1, 1, 1); chest.add(rib);
  }
  const sternum = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.26, 0.03), bone);
  sternum.position.set(0, 0.13, 0.18); chest.add(sternum);
  const collar = new THREE.Mesh(cyl(0.025, 0.025, 0.5), bone);
  collar.rotation.z = Math.PI / 2; collar.position.y = 0.32; chest.add(collar);
  // 찢어진 망토 조각
  const cape = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.7, 4, 6), cloth);
  const cp = cape.geometry.attributes.position;
  for (let i = 0; i < cp.count; i++) { const y = cp.getY(i); if (y < -0.2) cp.setY(i, y - Math.abs(Math.sin(cp.getX(i) * 18)) * 0.12); cp.setZ(i, Math.sin(cp.getX(i) * 6) * 0.03); }
  cape.position.set(0, 0.02, -0.2); chest.add(cape);
  // 해골 머리 + 불타는 눈구멍
  const head = new THREE.Group(); head.position.y = 0.48; chest.add(head);
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.15, 18, 14), bone);
  skull.scale.set(0.95, 1.05, 1.05); skull.castShadow = true; head.add(skull);
  const jaw = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.07, 0.14), bone);
  jaw.position.set(0, -0.13, 0.04); head.add(jaw);
  const ember = new THREE.MeshBasicMaterial({ color: 0xff7a1a, toneMapped: false });
  for (const sx of [-1, 1]) {
    const sock = new THREE.Mesh(new THREE.SphereGeometry(0.045, 10, 8), dark);
    sock.position.set(sx * 0.055, 0.01, 0.12); sock.scale.set(1, 1.1, 0.6); head.add(sock);
    const e = new THREE.Mesh(new THREE.SphereGeometry(0.018, 8, 6), ember);
    e.position.set(sx * 0.055, 0.0, 0.15); head.add(e);
    const gl = eyeGlow(0xff6a10, 0.11); gl.position.copy(e.position); head.add(gl);
  }
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.02, 0.04, 3), dark);
  nose.position.set(0, -0.05, 0.15); nose.rotation.x = Math.PI; head.add(nose);
  for (let i = -2; i <= 2; i++) {
    const t = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.03, 0.012), bone);
    t.position.set(i * 0.024, -0.095, 0.15); head.add(t);
  }
  // 투구 (녹슨 반쪽 투구)
  const helm = new THREE.Mesh(new THREE.SphereGeometry(0.17, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.34), rust);
  helm.position.y = 0.05; head.add(helm);
  // 팔
  const arm = (sx) => {
    const sh = new THREE.Group(); sh.position.set(sx * 0.25, 0.3, 0); chest.add(sh);
    const elbow = limb(sh, 0.32);
    const fore = new THREE.Group(); fore.position.copy(elbow.position); sh.add(fore);
    const wrist = limb(fore, 0.3, 0.035);
    sh.rotation.z = sx * 0.18;
    return { sh, fore, wrist };
  };
  const armR = arm(1), armL = arm(-1);
  // 녹슨 검 (오른손)
  const sword = new THREE.Group(); sword.position.copy(armR.wrist.position); armR.fore.add(sword);
  const blade = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.8, 0.012), rust);
  blade.position.y = 0.45; sword.add(blade);
  const guard = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.03, 0.04), rust); guard.position.y = 0.04; sword.add(guard);
  const grip = new THREE.Mesh(cyl(0.018, 0.018, 0.14), dark); grip.position.y = -0.04; sword.add(grip);
  sword.rotation.x = 2.5;
  // 부서진 방패 (왼손)
  const shield = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.04, 7, 1, false, 0, Math.PI * 1.7), new THREE.MeshStandardMaterial({ color: 0x3a2a1c, roughness: 0.9 }));
  shield.rotation.x = Math.PI / 2; shield.position.copy(armL.wrist.position).add(new THREE.Vector3(-0.04, 0.05, 0.1));
  armL.fore.add(shield);
  const boss = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 8), rust);
  boss.position.copy(shield.position).add(new THREE.Vector3(0, 0, 0.03)); armL.fore.add(boss);
  // 다리
  const leg = (sx) => {
    const hip = new THREE.Group(); hip.position.set(sx * 0.11, -0.02, 0); hips.add(hip);
    const knee = limb(hip, 0.45, 0.05);
    const shin = new THREE.Group(); shin.position.copy(knee.position); hip.add(shin);
    const ankle = limb(shin, 0.44, 0.04);
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.04, 0.18), bone);
    foot.position.copy(ankle.position).add(new THREE.Vector3(0, -0.02, 0.05)); shin.add(foot);
    return { hip, shin };
  };
  const legL = leg(-1), legR = leg(1);
  root.add(shadowDisc(0.45));
  // 걷기 애니메이션 (main.js가 매 프레임 walk 값을 넘겨준다)
  root.userData.walkAnim = (t) => {
    const s = Math.sin(t * 3.4);
    legL.hip.rotation.x = s * 0.5; legR.hip.rotation.x = -s * 0.5;
    legL.shin.rotation.x = Math.max(0, -s) * 0.6; legR.shin.rotation.x = Math.max(0, s) * 0.6;
    armL.sh.rotation.x = -s * 0.35; armR.sh.rotation.x = s * 0.25 - 0.3;
    armR.fore.rotation.x = -0.5;
    head.rotation.y = Math.sin(t * 1.3) * 0.15;
    jaw.position.y = -0.13 - Math.max(0, Math.sin(t * 5)) * 0.03;
    hips.position.y = 0.95 + Math.abs(Math.cos(t * 3.4)) * 0.04;
  };
  root.userData.walkAnim(0);
  root.userData.pixelMat = flashMany([bone, cloth]);
  root.userData.dark = true;
  return root;
}
