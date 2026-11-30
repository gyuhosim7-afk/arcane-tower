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
    x.strokeStyle = '#ffffff'; x.lineCap = 'round';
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

// =====================================================================
// 나머지 몹·보스 (디아블로풍) — 모두 직접 만든 모델
// =====================================================================
const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.85, ...o });
const glowM = (color) => new THREE.MeshBasicMaterial({ color, toneMapped: false });
function addEyes(parent, color, pos, size = 0.05, gap = 0.08, glow = 0.3) {
  const m = glowM(color);
  for (const sx of [-1, 1]) {
    const e = new THREE.Mesh(new THREE.SphereGeometry(size, 10, 8), m);
    e.position.set(pos.x + sx * gap, pos.y, pos.z); e.scale.set(1.3, 0.7, 0.6);
    parent.add(e);
    const g = eyeGlow(color, glow); g.position.copy(e.position); parent.add(g);
  }
}
function crackMat(color, glow, o = {}) {
  return std(color, { emissive: glow, emissiveMap: veinTex(), emissiveIntensity: 1.2, bumpMap: bumpTex(), bumpScale: 2, ...o });
}
function hornGeo(len = 0.5, r = 0.08, curl = 0.6) {
  const pts = [];
  for (let i = 0; i <= 8; i++) { const t = i / 8; pts.push(new THREE.Vector3(Math.sin(t * curl) * len * 0.5, t * len, -Math.pow(t, 2) * len * 0.3)); }
  const curve = new THREE.CatmullRomCurve3(pts);
  const g = new THREE.TubeGeometry(curve, 10, r, 6, false);
  const p = g.attributes.position;
  // 끝으로 갈수록 가늘게
  const n = g.parameters.tubularSegments + 1, rs = g.parameters.radialSegments + 1;
  for (let i = 0; i < n; i++) {
    const c = curve.getPointAt(i / (n - 1)), k = 1 - (i / (n - 1)) * 0.92;
    for (let j = 0; j < rs; j++) {
      const idx = i * rs + j;
      p.setXYZ(idx, c.x + (p.getX(idx) - c.x) * k, c.y + (p.getY(idx) - c.y) * k, c.z + (p.getZ(idx) - c.z) * k);
    }
  }
  g.computeVertexNormals();
  return g;
}
function wingPair(parent, mat, boneMat, size, y, flapOut) {
  const wg = wingGeo();
  const make = (sx) => {
    const pivot = new THREE.Group(); pivot.position.set(sx * 0.25 * size, y, -0.15 * size);
    const tilt = new THREE.Group(); tilt.rotation.y = 0.6; pivot.add(tilt);
    const m = new THREE.Mesh(wg, mat); m.scale.setScalar(size * 1.6); tilt.add(m);
    for (const [yy, rx] of [[0.66, 0.04], [0.5, -0.42], [0.36, -0.85]]) {
      const b = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.03, 1.3 * 0.72, 5), boneMat);
      b.scale.setScalar(size * 1.6); b.position.set(0, yy * size * 1.6, 0); b.rotation.x = rx; tilt.add(b);
    }
    if (sx < 0) pivot.scale.x = -1;
    pivot.rotation.z = sx * -1.2;
    parent.add(pivot);
    return pivot;
  };
  const L = make(-1), R = make(1);
  flapOut.push((t, speed = 3) => { const f = Math.sin(t * speed) * 0.35; L.rotation.z = 1.2 + f; R.rotation.z = -1.2 - f; });
}
// 높이를 맞추고 바닥에 세운다
export function fitHeight(obj, h) {
  obj.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(obj);
  const cur = box.max.y - Math.min(0, box.min.y);
  // 바깥 그룹의 크기는 게임 코드가 따로 바꾸므로(정예·보스 배율) 안쪽 자식들을 키운다
  if (cur > 0) { const k = h / cur; for (const c of obj.children) { c.scale.multiplyScalar(k); c.position.multiplyScalar(k); } }
  return obj;
}

// ---------- 망령 (떠다니는 두건 유령) ----------
export function createDarkWraith(opts = {}) {
  const root = new THREE.Group(); const g = new THREE.Group(); root.add(g);
  const col = opts.color ?? 0x1a3a3e, eye = opts.eye ?? 0x6affe8;
  const cloth = std(col, { transparent: true, opacity: 0.88, side: THREE.DoubleSide, emissive: col, emissiveIntensity: 0.25 });
  // 찢어진 망토 (아래가 들쭉날쭉)
  const prof = [[0.05, 1.9], [0.3, 1.8], [0.38, 1.5], [0.45, 1.1], [0.55, 0.6], [0.66, 0.15]].map(([x, y]) => new THREE.Vector2(x, y));
  const robeG = new THREE.LatheGeometry(prof, 24);
  const p = robeG.attributes.position;
  for (let i = 0; i < p.count; i++) { if (p.getY(i) < 0.3) { const a = Math.atan2(p.getZ(i), p.getX(i)); p.setY(i, p.getY(i) + Math.abs(Math.sin(a * 6)) * 0.35); } }
  robeG.computeVertexNormals();
  const robe = new THREE.Mesh(robeG, cloth); g.add(robe);
  // 두건 + 텅 빈 얼굴
  const hood = new THREE.Mesh(new THREE.SphereGeometry(0.34, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.7), cloth);
  hood.position.y = 1.85; hood.rotation.x = -0.35; g.add(hood);
  const face = new THREE.Mesh(new THREE.CircleGeometry(0.22, 16), glowM(0x020406));
  face.position.set(0, 1.78, 0.25); face.rotation.x = -0.2; g.add(face);
  addEyes(g, eye, new THREE.Vector3(0, 1.8, 0.27), 0.035, 0.08, 0.32);
  // 앙상한 손
  const handM = std(0x8a9a98);
  for (const sx of [-1, 1]) {
    const arm = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.7, 6, 1, true), cloth);
    arm.position.set(sx * 0.42, 1.35, 0.15); arm.rotation.z = sx * 0.9; arm.rotation.x = -0.6; g.add(arm);
    for (let f = 0; f < 3; f++) {
      const fi = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.015, 0.18, 4), handM);
      fi.position.set(sx * (0.72 + f * 0.02), 1.1 - f * 0.02, 0.38 + f * 0.04); fi.rotation.x = 0.9; g.add(fi);
    }
  }
  const aura = eyeGlow(eye, 2.2); aura.position.y = 1.2; aura.material.opacity = 0.25; g.add(aura);
  root.add(shadowDisc(0.5));
  root.userData.walkAnim = (t) => { robe.rotation.y = Math.sin(t * 0.7) * 0.15; hood.rotation.z = Math.sin(t) * 0.05; };
  root.userData.pixelMat = flashMany([cloth]);
  return root;
}

// ---------- 균열 늑대 ----------
export function createDarkWolf(opts = {}) {
  const root = new THREE.Group(); const g = new THREE.Group(); root.add(g);
  const fur = std(opts.color ?? 0x3a2440, { bumpMap: furTex(), bumpScale: 3 });
  const dark = std(0x120a14);
  const eye = opts.eye ?? 0xff4ad8;
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.32, 0.9, 6, 12), fur);
  body.rotation.x = Math.PI / 2; body.position.y = 0.85; g.add(body);
  const chest = new THREE.Mesh(new THREE.SphereGeometry(0.42, 14, 10), fur);
  chest.position.set(0, 0.95, 0.45); chest.scale.set(1, 1.05, 0.9); g.add(chest);
  const head = new THREE.Group(); head.position.set(0, 1.2, 0.85); g.add(head);
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.24, 14, 10), fur); skull.scale.set(1, 0.9, 1.1); head.add(skull);
  const snout = new THREE.Mesh(new THREE.ConeGeometry(0.15, 0.42, 8), fur);
  snout.rotation.x = Math.PI / 2; snout.position.set(0, -0.06, 0.32); head.add(snout);
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), dark); nose.position.set(0, -0.04, 0.52); head.add(nose);
  for (const sx of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.26, 4), fur);
    ear.position.set(sx * 0.13, 0.24, -0.04); ear.rotation.z = sx * -0.25; head.add(ear);
  }
  addEyes(head, eye, new THREE.Vector3(0, 0.06, 0.2), 0.035, 0.1, 0.25);
  const fangM = std(0xe8e0c8, { roughness: 0.4 });
  for (const sx of [-1, 1]) { const f = new THREE.Mesh(new THREE.ConeGeometry(0.02, 0.1, 5), fangM); f.position.set(sx * 0.06, -0.15, 0.42); f.rotation.x = Math.PI; head.add(f); }
  // 등 가시 (균열 수정)
  const crystal = new THREE.MeshStandardMaterial({ color: 0x8a3aff, emissive: 0xc94cff, emissiveIntensity: 1.1, roughness: 0.3 });
  for (let i = 0; i < 6; i++) {
    const s = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.3 + (i % 2) * 0.12, 4), crystal);
    s.position.set(0, 1.18 - i * 0.02, 0.45 - i * 0.2); s.rotation.x = -0.4; g.add(s);
  }
  // 다리
  const legs = [];
  for (const [x, z] of [[-0.2, 0.55], [0.2, 0.55], [-0.2, -0.45], [0.2, -0.45]]) {
    const hip = new THREE.Group(); hip.position.set(x, 0.85, z); g.add(hip);
    const up = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.06, 0.5, 6), fur); up.position.y = -0.25; hip.add(up);
    const paw = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 6), dark); paw.position.set(0, -0.82, 0.04); paw.scale.set(1, 0.6, 1.3); hip.add(paw);
    const low = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.045, 0.36, 6), fur); low.position.y = -0.64; hip.add(low);
    legs.push(hip);
  }
  const tail = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.7, 6), fur);
  tail.position.set(0, 1.0, -0.85); tail.rotation.x = -2.2; g.add(tail);
  root.add(shadowDisc(0.7));
  root.userData.walkAnim = (t) => {
    const s = Math.sin(t * 4);
    legs[0].rotation.x = s * 0.6; legs[3].rotation.x = s * 0.6; legs[1].rotation.x = -s * 0.6; legs[2].rotation.x = -s * 0.6;
    head.rotation.x = Math.sin(t * 8) * 0.05; tail.rotation.z = Math.sin(t * 5) * 0.3;
    g.position.y = Math.abs(Math.cos(t * 4)) * 0.05;
  };
  root.userData.pixelMat = flashMany([fur]);
  return root;
}

// ---------- 골렘 (흑요석 수호자 · 용암 골렘 · 지하 문지기) ----------
export function createDarkGolem(opts = {}) {
  const root = new THREE.Group(); const g = new THREE.Group(); root.add(g);
  const rock = crackMat(opts.color ?? 0x2a2230, opts.glow ?? 0xc94cff);
  const glowCol = opts.glow ?? 0xc94cff;
  const chunk = (r, x, y, z, sx = 1, sy = 1, sz = 1, parent = g) => {
    const m = new THREE.Mesh(new THREE.DodecahedronGeometry(r, 0), rock);
    m.position.set(x, y, z); m.scale.set(sx, sy, sz); m.rotation.set(x * 3, y * 2, z * 5); m.castShadow = true; parent.add(m); return m;
  };
  const torso = new THREE.Group(); torso.position.y = 1.45; g.add(torso);
  chunk(0.62, 0, 0, 0, 1.25, 1.0, 0.9, torso);
  chunk(0.4, 0, 0.55, -0.1, 1.5, 0.7, 1, torso);           // 어깨
  chunk(0.32, 0, -0.55, 0, 1.1, 0.8, 0.9, torso);          // 배
  const head = chunk(0.24, 0, 0.9, 0.18, 1, 0.85, 1, torso);
  addEyes(torso, glowCol, new THREE.Vector3(0, 0.92, 0.38), 0.045, 0.1, 0.35);
  // 가슴의 빛나는 핵
  const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.18, 0), glowM(glowCol));
  core.position.set(0, 0.05, 0.55); torso.add(core);
  const cg = eyeGlow(glowCol, 1.4); cg.position.copy(core.position); torso.add(cg);
  const arms = [];
  for (const sx of [-1, 1]) {
    const sh = new THREE.Group(); sh.position.set(sx * 0.95, 0.45, 0); torso.add(sh);
    chunk(0.3, 0, -0.25, 0, 1, 1.3, 1, sh);
    chunk(0.34, 0, -0.85, 0.05, 1, 1.2, 1, sh);
    chunk(0.38, 0, -1.35, 0.12, 1.2, 1, 1.2, sh);           // 주먹
    arms.push(sh);
  }
  const legs = [];
  for (const sx of [-1, 1]) {
    const hip = new THREE.Group(); hip.position.set(sx * 0.4, 0.8, 0); g.add(hip);
    chunk(0.3, 0, -0.3, 0, 1, 1.2, 1, hip);
    chunk(0.33, 0, -0.65, 0.05, 1.1, 0.9, 1.2, hip);
    legs.push(hip);
  }
  if (opts.spikes) {
    for (let i = 0; i < 5; i++) {
      const s = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.6, 5), new THREE.MeshStandardMaterial({ color: 0x150f18, emissive: glowCol, emissiveIntensity: 0.4, roughness: 0.3 }));
      s.position.set((i - 2) * 0.3, 0.85 + Math.abs(i - 2) * -0.1, -0.35); s.rotation.x = -0.5; s.rotation.z = (i - 2) * -0.25; torso.add(s);
    }
  }
  root.add(shadowDisc(1.0));
  root.userData.walkAnim = (t) => {
    const s = Math.sin(t * 2.2);
    legs[0].rotation.x = s * 0.35; legs[1].rotation.x = -s * 0.35;
    arms[0].rotation.x = -s * 0.3; arms[1].rotation.x = s * 0.3;
    torso.rotation.z = Math.sin(t * 2.2) * 0.04;
    core.rotation.y = t * 2; cg.material.opacity = 0.6 + Math.sin(t * 5) * 0.3;
  };
  root.userData.pixelMat = flashMany([rock]);
  root.userData.head = head;
  return root;
}

// ---------- 악마 (불꽃 악마 · 공허의 폭군 · 근원) ----------
export function createDarkDemon(opts = {}) {
  const root = new THREE.Group(); const g = new THREE.Group(); root.add(g);
  const skinCol = opts.color ?? 0x5a1810, glowCol = opts.glow ?? 0xff6a1a;
  const skin = crackMat(skinCol, glowCol, { roughness: 0.6 });
  const horn = std(opts.horn ?? 0x1a1210, { roughness: 0.4 });
  const membrane = std(opts.wing ?? 0x3a0a0a, { side: THREE.DoubleSide, transparent: true, opacity: 0.93, roughness: 0.6 });
  // 근육질 상체 (위가 넓은 역삼각형)
  const torsoG = new THREE.LatheGeometry([[0, 0], [0.3, 0.05], [0.36, 0.4], [0.55, 0.85], [0.62, 1.05], [0.4, 1.2], [0, 1.25]].map(([x, y]) => new THREE.Vector2(x, y)), 16);
  const torso = new THREE.Mesh(torsoG, skin); torso.position.y = 1.15; torso.scale.set(1.35, 1, 0.85); g.add(torso);
  const head = new THREE.Group(); head.position.y = 2.55; g.add(head);
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.32, 14, 10), skin); skull.scale.set(1, 1.05, 1); head.add(skull);
  const jaw = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.12, 0.25), skin); jaw.position.set(0, -0.2, 0.08); head.add(jaw);
  addEyes(head, opts.eye ?? 0xffd23a, new THREE.Vector3(0, 0.04, 0.22), 0.04, 0.1, 0.3);
  for (const sx of [-1, 1]) {
    const h = new THREE.Mesh(hornGeo(0.7, 0.08, 1.2), horn); h.position.set(sx * 0.18, 0.15, 0); h.rotation.z = sx * -0.6; if (sx < 0) h.scale.x = -1; head.add(h);
    const fang = new THREE.Mesh(new THREE.ConeGeometry(0.025, 0.1, 5), std(0xeadcc0)); fang.position.set(sx * 0.08, -0.27, 0.18); fang.rotation.x = Math.PI; head.add(fang);
  }
  // 팔 (발톱)
  const arms = [];
  for (const sx of [-1, 1]) {
    const sh = new THREE.Group(); sh.position.set(sx * 0.82, 2.1, 0); g.add(sh);
    const up = new THREE.Mesh(new THREE.CapsuleGeometry(0.17, 0.5, 4, 8), skin); up.position.y = -0.35; sh.add(up);
    const lo = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.45, 4, 8), skin); lo.position.set(0, -0.85, 0.12); lo.rotation.x = -0.4; sh.add(lo);
    for (let c = -1; c <= 1; c++) { const cl = new THREE.Mesh(new THREE.ConeGeometry(0.025, 0.18, 4), horn); cl.position.set(c * 0.05, -1.18, 0.28); cl.rotation.x = 2.4; sh.add(cl); }
    sh.rotation.z = sx * 0.25;
    arms.push(sh);
  }
  // 다리 (짐승 다리)
  const legs = [];
  for (const sx of [-1, 1]) {
    const hip = new THREE.Group(); hip.position.set(sx * 0.25, 1.15, 0); g.add(hip);
    const th = new THREE.Mesh(new THREE.CapsuleGeometry(0.15, 0.4, 4, 8), skin); th.position.set(0, -0.3, 0.1); th.rotation.x = 0.5; hip.add(th);
    const sh = new THREE.Mesh(new THREE.CapsuleGeometry(0.1, 0.45, 4, 8), skin); sh.position.set(0, -0.75, 0.05); sh.rotation.x = -0.45; hip.add(sh);
    const hoof = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 0.12, 6), horn); hoof.position.set(0, -1.08, 0.12); hip.add(hoof);
    legs.push(hip);
  }
  const tail = new THREE.Mesh(hornGeo(1.1, 0.06, 2.0), skin); tail.position.set(0, 1.2, -0.25); tail.rotation.x = -2.2; g.add(tail);
  const flaps = [];
  if (opts.wings !== false) wingPair(g, membrane, horn, 1.0, 2.15, flaps);
  const aura = eyeGlow(glowCol, 4.5); aura.position.y = 1.6; aura.material.opacity = 0.35; g.add(aura);
  if (opts.crown) {
    const cr = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.04, 6, 14), glowM(opts.crown)); cr.rotation.x = Math.PI / 2; cr.position.y = 0.24; head.add(cr);
  }
  root.add(shadowDisc(0.9));
  root.userData.walkAnim = (t) => {
    const s = Math.sin(t * 2.6);
    legs[0].rotation.x = s * 0.4; legs[1].rotation.x = -s * 0.4;
    arms[0].rotation.x = -s * 0.35; arms[1].rotation.x = s * 0.35;
    head.rotation.y = Math.sin(t * 0.9) * 0.2; tail.rotation.z = Math.sin(t * 2) * 0.3;
    flaps.forEach(f => f(t, 2.4));
    aura.material.opacity = 0.3 + Math.sin(t * 4) * 0.1;
  };
  root.userData.walkAnim(0);
  root.userData.pixelMat = flashMany([skin, membrane]);
  return root;
}

// ---------- 서리 트롤 ----------
export function createDarkTroll(opts = {}) {
  const root = new THREE.Group(); const g = new THREE.Group(); root.add(g);
  const skin = std(opts.color ?? 0x5a7a9a, { bumpMap: bumpTex(), bumpScale: 0.6, roughness: 0.75 });
  const ice = new THREE.MeshStandardMaterial({ color: 0xaee6ff, emissive: 0x3aa8ff, emissiveIntensity: 0.6, roughness: 0.15, transparent: true, opacity: 0.9 });
  const fur = std(0x6a5a4a, { bumpMap: furTex(), bumpScale: 3 });
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.75, 16, 12), skin); body.position.y = 1.55; body.scale.set(1.1, 1.05, 0.85); g.add(body);
  const belly = new THREE.Mesh(new THREE.SphereGeometry(0.6, 14, 10), skin); belly.position.set(0, 1.15, 0.2); g.add(belly);
  const loin = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.7, 0.4, 10, 1, true), fur); loin.position.y = 0.9; g.add(loin);
  const head = new THREE.Group(); head.position.set(0, 2.25, 0.45); g.add(head);
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.3, 14, 10), skin); skull.scale.set(1.1, 0.85, 1); head.add(skull);
  const brow = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.1, 0.2), skin); brow.position.set(0, 0.1, 0.2); head.add(brow);
  addEyes(head, 0x8ad8ff, new THREE.Vector3(0, 0.02, 0.28), 0.04, 0.11, 0.28);
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 6), skin); nose.position.set(0, -0.06, 0.32); head.add(nose);
  for (const sx of [-1, 1]) { const tusk = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.22, 6), std(0xf0e8d0)); tusk.position.set(sx * 0.13, -0.15, 0.27); tusk.rotation.x = -0.3; head.add(tusk); }
  // 등의 얼음 결정
  for (let i = 0; i < 6; i++) { const c = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.5, 5), ice); c.position.set((i - 2.5) * 0.22, 2.0 + Math.sin(i) * 0.1, -0.45); c.rotation.x = -0.6; c.rotation.z = (i - 2.5) * -0.2; g.add(c); }
  const arms = [];
  for (const sx of [-1, 1]) {
    const sh = new THREE.Group(); sh.position.set(sx * 0.85, 1.95, 0); g.add(sh);
    const up = new THREE.Mesh(new THREE.CapsuleGeometry(0.2, 0.55, 4, 8), skin); up.position.y = -0.4; sh.add(up);
    const lo = new THREE.Mesh(new THREE.CapsuleGeometry(0.22, 0.55, 4, 8), skin); lo.position.set(0, -1.05, 0.1); sh.add(lo);
    const fist = new THREE.Mesh(new THREE.SphereGeometry(0.25, 10, 8), skin); fist.position.set(0, -1.5, 0.15); sh.add(fist);
    arms.push(sh);
  }
  // 얼음 몽둥이
  const club = new THREE.Group(); club.position.set(0, -1.5, 0.15); arms[1].add(club);
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 1.0, 6), std(0x4a3626)); handle.position.y = -0.4; club.add(handle);
  const head2 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.32, 0), ice); head2.position.y = -0.95; club.add(head2);
  club.rotation.x = 1.0;
  const legs = [];
  for (const sx of [-1, 1]) {
    const hip = new THREE.Group(); hip.position.set(sx * 0.35, 0.85, 0); g.add(hip);
    const l = new THREE.Mesh(new THREE.CapsuleGeometry(0.22, 0.45, 4, 8), skin); l.position.y = -0.4; hip.add(l);
    const f = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 6), skin); f.position.set(0, -0.8, 0.12); f.scale.set(1, 0.5, 1.4); hip.add(f);
    legs.push(hip);
  }
  root.add(shadowDisc(1.0));
  root.userData.walkAnim = (t) => {
    const s = Math.sin(t * 2.4);
    legs[0].rotation.x = s * 0.4; legs[1].rotation.x = -s * 0.4;
    arms[0].rotation.x = -s * 0.4; arms[1].rotation.x = s * 0.25 - 0.2;
    g.rotation.z = Math.sin(t * 2.4) * 0.05; head.rotation.y = Math.sin(t) * 0.2;
  };
  root.userData.pixelMat = flashMany([skin]);
  return root;
}

// ---------- 빛의 정령 (불꽃이 도는 눈알 구체) ----------
export function createDarkWisp(opts = {}) {
  const root = new THREE.Group(); const g = new THREE.Group(); root.add(g);
  const col = opts.color ?? 0xffe36e, dark = opts.dark ?? 0x2a0a4a;
  const shell = new THREE.MeshStandardMaterial({ color: dark, emissive: col, emissiveMap: veinTex(), emissiveIntensity: 1.4, roughness: 0.35, metalness: 0.2 });
  const orb = new THREE.Mesh(new THREE.IcosahedronGeometry(0.7, 2), shell); orb.position.y = 2.0; g.add(orb);
  // 가운데 큰 눈
  const white = new THREE.Mesh(new THREE.SphereGeometry(0.32, 16, 12), std(0xf0e6d0, { roughness: 0.3 }));
  white.position.set(0, 2.0, 0.5); white.scale.z = 0.55; g.add(white);
  const iris = new THREE.Mesh(new THREE.SphereGeometry(0.17, 14, 10), glowM(col)); iris.position.set(0, 2.0, 0.64); iris.scale.z = 0.4; g.add(iris);
  const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.08, 10, 8), glowM(0x050005)); pupil.position.set(0, 2.0, 0.7); pupil.scale.set(0.45, 1.2, 0.4); g.add(pupil);
  const core = eyeGlow(col, 3.6); core.position.y = 2.0; g.add(core);
  // 돌고 있는 불꽃들
  const flames = [];
  for (let i = 0; i < 6; i++) {
    const f = new THREE.Group(); g.add(f);
    const m = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 6), glowM(i % 2 ? col : 0xff6a1a));
    const s = eyeGlow(i % 2 ? col : 0xff6a1a, 0.7);
    f.add(m, s); flames.push(f);
  }
  // 아래로 늘어진 촉수
  const tent = std(dark, { emissive: col, emissiveIntensity: 0.3 });
  const tents = [];
  for (let i = 0; i < 5; i++) {
    const t = new THREE.Mesh(hornGeo(1.1, 0.06, 1.5), tent);
    const a = (i / 5) * Math.PI * 2;
    t.position.set(Math.cos(a) * 0.35, 1.6, Math.sin(a) * 0.35); t.rotation.set(Math.PI, a, 0);
    g.add(t); tents.push(t);
  }
  root.add(shadowDisc(0.8));
  root.userData.walkAnim = (t) => {
    orb.rotation.y = t * 0.5; orb.rotation.x = Math.sin(t * 0.7) * 0.2;
    flames.forEach((f, i) => { const a = t * 1.6 + (i / 6) * Math.PI * 2; f.position.set(Math.cos(a) * 1.1, 2.0 + Math.sin(a * 2) * 0.35, Math.sin(a) * 1.1); });
    tents.forEach((tt, i) => { tt.rotation.z = Math.sin(t * 2 + i) * 0.25; });
    core.material.opacity = 0.7 + Math.sin(t * 6) * 0.2;
    g.position.y = Math.sin(t * 1.5) * 0.15;
  };
  root.userData.walkAnim(0);
  root.userData.pixelMat = flashMany([shell, tent]);
  return root;
}

// ---------- 용 (지하의 핵) ----------
export function createDarkDragon(opts = {}) {
  const root = new THREE.Group(); const g = new THREE.Group(); root.add(g);
  const col = opts.color ?? 0x2a1030, glowCol = opts.glow ?? 0xff3a6a;
  const scale = crackMat(col, glowCol, { roughness: 0.45, metalness: 0.15 });
  const horn = std(0x0e080e, { roughness: 0.35 });
  const membrane = std(opts.wing ?? 0x4a1040, { side: THREE.DoubleSide, transparent: true, opacity: 0.92 });
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.55, 1.4, 6, 14), scale); body.rotation.x = Math.PI / 2 - 0.25; body.position.y = 1.6; g.add(body);
  // 긴 목 + 머리
  const neckPts = [new THREE.Vector3(0, 1.85, 0.8), new THREE.Vector3(0, 2.5, 1.2), new THREE.Vector3(0, 3.1, 1.3), new THREE.Vector3(0, 3.35, 1.65)];
  const neck = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(neckPts), 12, 0.25, 8, false), scale); g.add(neck);
  const head = new THREE.Group(); head.position.set(0, 3.4, 1.75); g.add(head);
  const skull = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.35, 0.6), scale); head.add(skull);
  const snout = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.22, 0.5), scale); snout.position.set(0, -0.05, 0.5); head.add(snout);
  const jaw = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.1, 0.55), scale); jaw.position.set(0, -0.22, 0.45); jaw.rotation.x = 0.25; head.add(jaw);
  addEyes(head, opts.eye ?? 0xffd23a, new THREE.Vector3(0, 0.08, 0.3), 0.045, 0.17, 0.3);
  for (const sx of [-1, 1]) { const h = new THREE.Mesh(hornGeo(0.8, 0.07, 0.8), horn); h.position.set(sx * 0.17, 0.12, -0.2); h.rotation.set(-1.2, 0, sx * -0.3); head.add(h); }
  const mouthGlow = eyeGlow(glowCol, 0.8); mouthGlow.position.set(0, -0.15, 0.75); head.add(mouthGlow);
  // 등 가시
  for (let i = 0; i < 7; i++) { const s = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.35, 4), horn); s.position.set(0, 2.2 - i * 0.05, 0.6 - i * 0.3); s.rotation.x = -0.5; g.add(s); }
  // 꼬리
  const tailPts = [new THREE.Vector3(0, 1.4, -0.8), new THREE.Vector3(0, 1.0, -1.6), new THREE.Vector3(0.4, 0.6, -2.3), new THREE.Vector3(0.9, 0.4, -2.8)];
  const tail = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(tailPts), 14, 0.2, 8, false), scale); g.add(tail);
  const tip = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.5, 4), horn); tip.position.set(1.0, 0.38, -2.95); tip.rotation.set(-1.3, 0, -0.9); g.add(tip);
  // 다리
  const legs = [];
  for (const [x, z] of [[-0.45, 0.6], [0.45, 0.6], [-0.45, -0.6], [0.45, -0.6]]) {
    const hip = new THREE.Group(); hip.position.set(x, 1.4, z); g.add(hip);
    const l = new THREE.Mesh(new THREE.CapsuleGeometry(0.15, 0.7, 4, 8), scale); l.position.y = -0.6; hip.add(l);
    for (let c = -1; c <= 1; c++) { const cl = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.18, 4), horn); cl.position.set(c * 0.07, -1.15, 0.15); cl.rotation.x = Math.PI / 2; hip.add(cl); }
    legs.push(hip);
  }
  const flaps = [];
  wingPair(g, membrane, horn, 1.9, 2.3, flaps);
  root.add(shadowDisc(1.6));
  root.userData.walkAnim = (t) => {
    flaps.forEach(f => f(t, 2));
    head.rotation.x = Math.sin(t * 1.2) * 0.1; jaw.rotation.x = 0.25 + Math.max(0, Math.sin(t * 2)) * 0.25;
    const s = Math.sin(t * 2); legs[0].rotation.x = s * 0.3; legs[3].rotation.x = s * 0.3; legs[1].rotation.x = -s * 0.3; legs[2].rotation.x = -s * 0.3;
    mouthGlow.material.opacity = 0.5 + Math.max(0, Math.sin(t * 2)) * 0.5;
  };
  root.userData.walkAnim(0);
  root.userData.pixelMat = flashMany([scale, membrane]);
  return root;
}

// ---------- 해골 왕 (뼈의 수호자) ----------
export function createSkeletonKing() {
  const sk = createDarkSkeleton();
  // 왕관 + 붉은 기운
  const crown = new THREE.Group();
  const gold = new THREE.MeshStandardMaterial({ color: 0xb8902a, metalness: 0.8, roughness: 0.35 });
  const band = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.17, 0.07, 12, 1, true), gold); crown.add(band);
  for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; const sp = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.12, 4), gold); sp.position.set(Math.cos(a) * 0.16, 0.09, Math.sin(a) * 0.16); crown.add(sp); }
  const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.03), glowM(0xff2a2a)); gem.position.set(0, 0.02, 0.17); crown.add(gem);
  crown.position.y = 0.14;
  // 해골 머리를 찾아 왕관을 얹는다 (머리 그룹 = 두개골의 부모)
  sk.traverse(o => { if (!crown.parent && o.isMesh && o.geometry.type === 'SphereGeometry' && Math.abs(o.geometry.parameters.radius - 0.15) < 1e-3) o.parent.add(crown); });
  return sk;
}
