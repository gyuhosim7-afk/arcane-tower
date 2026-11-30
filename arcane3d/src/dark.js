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
