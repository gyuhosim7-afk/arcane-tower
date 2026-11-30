// Bestiary 나머지 몬스터 (해골 · 해골 기사 · 갑옷 거인 · 악마 전사 · 늑대인간) — 직접 만든 모델
// 무료판 임프의 사람형 뼈대 위에 몸 조각을 붙여 만든다. 그래서 범용 동작(UAL)으로 똑같이 걷고 공격한다.
import * as THREE from '../vendor/three/three.module.js';

const V = () => new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);
const mat = (color, o = {}) => {
  const m = new THREE.MeshStandardMaterial({ color, roughness: 0.8, ...o });
  if (o.glow != null) m.userData.glow = o.glow;
  return m;
};
const glowMat = (color) => { const m = new THREE.MeshStandardMaterial({ color }); m.userData.glow = color; return m; };

function kit(inner) {
  inner.updateMatrixWorld(true);
  const B = (n) => inner.getObjectByName(n);
  const P = (n) => B(n).getWorldPosition(V());
  const add = (bone, mesh) => { inner.add(mesh); mesh.updateMatrixWorld(true); B(bone).attach(mesh); return mesh; };
  // 두 점 사이를 잇는 원통 (뼈·팔다리)
  const seg = (bone, a, b, r0, r1, m, sides = 8) => {
    const A = typeof a === 'string' ? P(a) : a, Bv = typeof b === 'string' ? P(b) : b;
    const d = Bv.clone().sub(A), len = d.length();
    const g = new THREE.CylinderGeometry(r1, r0, len, sides, 1);
    const mesh = new THREE.Mesh(g, m);
    mesh.position.copy(A).addScaledVector(d, 0.5);
    mesh.quaternion.setFromUnitVectors(UP, d.normalize());
    return add(bone, mesh);
  };
  // 한 점에 모양 하나 (머리·관절·갑옷)
  const at = (bone, geo, m, off = [0, 0, 0], scale = [1, 1, 1], rot = [0, 0, 0], basePt) => {
    const mesh = new THREE.Mesh(geo, m);
    mesh.position.copy(basePt || P(bone)).add(new THREE.Vector3(...off));
    mesh.scale.set(...scale); mesh.rotation.set(...rot);
    return add(bone, mesh);
  };
  return { B, P, add, seg, at };
}

// 손에 쥔 무기: 날이 WDIR 방향으로 뻗는다 (뼈대 기본 자세 기준)
function sword(K, hand, len, w, m, edge) {
  const g = new THREE.Group();
  // 기본 자세에서 팔이 뻗은 방향 그대로 → 서 있을 땐 아래로 늘어지고, 공격할 땐 위로 휘둘러진다
  const d = hand.endsWith('_r') ? new THREE.Vector3(-1, 0, 0) : new THREE.Vector3(1, 0, 0);
  const blade = new THREE.Mesh(new THREE.BoxGeometry(w, 0.016, len), m); blade.position.z = len / 2 + 0.06; g.add(blade);
  if (edge) for (const sx of [-1, 1]) { const e = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.02, len * 0.97), edge); e.position.set(sx * w / 2, 0, len / 2 + 0.06); g.add(e); }
  const guard = new THREE.Mesh(new THREE.BoxGeometry(w * 2.6, 0.03, 0.035), edge && !edge.userData.glow ? edge : m); guard.position.z = 0.05; g.add(guard);
  g.position.copy(K.P(hand)).add(new THREE.Vector3(hand.endsWith('_r') ? -0.07 : 0.07, 0, 0));
  g.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), d);
  const parts = [...g.children];
  for (const p of parts) { g.updateMatrixWorld(true); const wm = p.matrixWorld.clone(); g.remove(p); p.matrix.copy(wm); p.matrix.decompose(p.position, p.quaternion, p.scale); K.add(hand, p); }
}
function hideBody(inner) { inner.traverse(o => { if (o.isSkinnedMesh) o.visible = false; }); }

const LIMBS = [
  ['upperarm_l', 'upperarm_l', 'lowerarm_l'], ['lowerarm_l', 'lowerarm_l', 'hand_l'],
  ['upperarm_r', 'upperarm_r', 'lowerarm_r'], ['lowerarm_r', 'lowerarm_r', 'hand_r'],
  ['thigh_l', 'thigh_l', 'calf_l'], ['calf_l', 'calf_l', 'foot_l'],
  ['thigh_r', 'thigh_r', 'calf_r'], ['calf_r', 'calf_r', 'foot_r'],
];

// ---------------------------------------------------------------- 해골 (해골 기사 포함)
const SKEL_COLORS = [
  { bone: 0xd8cdb0, dark: 0x1a1410, glow: 0xffc85a, rib: null },        // 하얀 뼈
  { bone: 0x5a1e18, dark: 0x120604, glow: 0xff3a1a, rib: 0xff4a1a },    // 불타는 붉은 뼈
  { bone: 0x3a5a4a, dark: 0x06120c, glow: 0x5affb0, rib: 0x3affa0 },    // 초록 망령 뼈
];
function buildSkeleton(inner, variant = 1, knight = false) {
  hideBody(inner);
  const C = SKEL_COLORS[(variant - 1) % 3];
  const K = kit(inner);
  const bone = mat(C.bone, { roughness: 0.75 });
  const dark = mat(C.dark, { roughness: 1 });
  const glow = glowMat(C.glow);
  const rib = C.rib != null ? glowMat(C.rib) : bone;
  // 척추
  const sp = ['pelvis', 'spine_01', 'spine_02', 'spine_03', 'neck_01', 'Head'];
  for (let i = 0; i < sp.length - 1; i++) K.seg(sp[i], sp[i], sp[i + 1], 0.024, 0.022, bone, 6);
  for (const n of sp.slice(1, 5)) K.at(n, new THREE.SphereGeometry(0.03, 8, 6), bone);
  // 갈비뼈
  for (let i = 0; i < 4; i++) {
    const r = 0.11 - i * 0.008;
    K.at('spine_03', new THREE.TorusGeometry(r, 0.011, 5, 16, Math.PI * 1.45), i === 1 ? rib : bone,
      [0, -0.02 - i * 0.045, 0.03], [1.15, 1, 1], [Math.PI / 2, 0, Math.PI * 0.77]);
  }
  K.at('spine_03', new THREE.BoxGeometry(0.03, 0.17, 0.02), bone, [0, -0.08, 0.13]);
  // 골반
  K.at('pelvis', new THREE.TorusGeometry(0.1, 0.025, 6, 14, Math.PI), bone, [0, 0.01, 0], [1.1, 1, 0.8], [Math.PI / 2, 0, Math.PI]);
  // 쇄골·팔다리
  K.seg('clavicle_l', 'clavicle_l', 'upperarm_l', 0.016, 0.016, bone, 6);
  K.seg('clavicle_r', 'clavicle_r', 'upperarm_r', 0.016, 0.016, bone, 6);
  for (const [b, a, c] of LIMBS) {
    const leg = b.startsWith('thigh') || b.startsWith('calf');
    K.seg(b, a, c, leg ? 0.026 : 0.02, leg ? 0.02 : 0.016, bone, 6);
    K.at(b, new THREE.SphereGeometry(leg ? 0.034 : 0.028, 8, 6), bone);
  }
  for (const s of ['l', 'r']) {
    K.at('hand_' + s, new THREE.BoxGeometry(0.07, 0.025, 0.06), bone, [s === 'l' ? 0.04 : -0.04, 0, 0]);
    K.at('foot_' + s, new THREE.BoxGeometry(0.06, 0.035, 0.15), bone, [0, -0.04, 0.05]);
  }
  // 해골 머리 + 빛나는 눈
  const head = K.P('Head');
  K.at('Head', new THREE.SphereGeometry(0.105, 14, 10), bone, [0, 0.08, 0.01], [0.95, 1.05, 1.1]);
  K.at('Head', new THREE.BoxGeometry(0.12, 0.05, 0.1), bone, [0, -0.0, 0.05]);
  for (const sx of [-1, 1]) {
    K.at('Head', new THREE.SphereGeometry(0.03, 8, 6), dark, [sx * 0.04, 0.085, 0.09], [1, 1.1, 0.6]);
    K.at('Head', new THREE.SphereGeometry(0.014, 6, 5), glow, [sx * 0.04, 0.083, 0.105]);
  }
  K.at('Head', new THREE.ConeGeometry(0.014, 0.03, 3), dark, [0, 0.045, 0.115], [1, 1, 1], [Math.PI, 0, 0]);
  void head;
  if (!knight) {
    // 단검
    sword(K, 'hand_r', 0.3, 0.025, mat(0x8a8a90, { metalness: 0.7, roughness: 0.35 }), dark);
    return;
  }
  // ---- 해골 기사: 뿔 투구 · 어깨 갑옷 · 흉갑 · 장검 · 방패
  const iron = mat(variant === 1 ? 0x4a4a52 : variant === 2 ? 0x2a1210 : 0x1a2a24, { metalness: 0.6, roughness: 0.45 });
  const trim = variant === 1 ? mat(0x8a6a2a, { metalness: 0.7, roughness: 0.4 }) : glowMat(C.glow);
  K.at('Head', new THREE.SphereGeometry(0.125, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), iron, [0, 0.09, 0.0]);
  for (const sx of [-1, 1]) {
    K.at('Head', new THREE.ConeGeometry(0.03, 0.2, 6), trim, [sx * 0.13, 0.17, 0], [1, 1, 1], [0, 0, sx * -0.9]);
    K.at('upperarm_' + (sx > 0 ? 'l' : 'r'), new THREE.SphereGeometry(0.085, 10, 8, 0, Math.PI * 2, 0, Math.PI / 2), iron, [sx * 0.03, 0.02, 0], [1.1, 0.8, 1]);
    K.at('upperarm_' + (sx > 0 ? 'l' : 'r'), new THREE.ConeGeometry(0.02, 0.09, 5), trim, [sx * 0.05, 0.09, 0]);
    K.at('calf_' + (sx > 0 ? 'l' : 'r'), new THREE.CylinderGeometry(0.045, 0.04, 0.22, 8), iron, [0, -0.17, 0.01]);
  }
  K.at('spine_03', new THREE.BoxGeometry(0.26, 0.2, 0.18), iron, [0, -0.04, 0.03]);
  K.at('spine_03', new THREE.BoxGeometry(0.03, 0.18, 0.02), trim, [0, -0.04, 0.125]);
  K.at('pelvis', new THREE.CylinderGeometry(0.15, 0.17, 0.12, 10, 1, true), mat(0x3a1a14, { side: THREE.DoubleSide }), [0, -0.05, 0]);
  // 장검
  sword(K, 'hand_r', 0.6, 0.035, mat(0x9a9aa2, { metalness: 0.75, roughness: 0.3 }), trim);
  // 방패
  K.at('hand_l', new THREE.CylinderGeometry(0.17, 0.17, 0.03, 6), iron, [0.08, 0, 0.06], [1, 1, 1.2], [0, 0, Math.PI / 2]);
  K.at('hand_l', new THREE.SphereGeometry(0.04, 8, 6), trim, [0.1, 0, 0.06]);
}

// ---------------------------------------------------------------- 갑옷 거인 (게 껍질 어깨)
const BRUTE_COLORS = [
  { skin: 0xc8d8ff, shell: 0x2a5ab8, glow: 0x8ad8ff },  // 파랑
  { skin: 0xf0d8a8, shell: 0xc88a1a, glow: 0xffe36a },  // 금색
  { skin: 0xe89a3a, shell: 0x5a1a5a, glow: 0xffd23a },  // 보라
];
function buildBrute(inner, variant = 1) {
  hideBody(inner);
  const C = BRUTE_COLORS[(variant - 1) % 3];
  const K = kit(inner);
  const skin = mat(C.skin, { roughness: 0.7 });
  const shell = mat(C.shell, { roughness: 0.45, metalness: 0.15 });
  const glow = glowMat(C.glow);
  // 큰 가슴 · 배 · 골반
  K.at('spine_03', new THREE.SphereGeometry(0.24, 16, 12), skin, [0, -0.02, 0.03], [1.35, 1.05, 0.95]);
  K.at('spine_01', new THREE.SphereGeometry(0.2, 14, 10), skin, [0, 0.02, 0.04], [1.1, 1, 0.95]);
  K.at('pelvis', new THREE.SphereGeometry(0.19, 12, 10), shell, [0, -0.04, 0], [1.15, 0.8, 0.95]);
  // 가슴 근육 줄
  for (const sx of [-1, 1]) K.at('spine_03', new THREE.SphereGeometry(0.11, 10, 8), skin, [sx * 0.1, 0.02, 0.18], [1, 0.85, 0.6]);
  for (let i = 0; i < 3; i++) for (const sx of [-1, 1]) K.at('spine_01', new THREE.SphereGeometry(0.05, 8, 6), skin, [sx * 0.05, 0.1 - i * 0.07, 0.19], [1, 0.8, 0.5]);
  // 작은 머리 + 투구
  K.at('Head', new THREE.SphereGeometry(0.1, 12, 10), skin, [0, 0.03, 0.05]);
  K.at('Head', new THREE.SphereGeometry(0.12, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), shell, [0, 0.05, 0.03], [1.1, 1, 1.15]);
  for (const sx of [-1, 1]) K.at('Head', new THREE.SphereGeometry(0.018, 6, 5), glow, [sx * 0.035, 0.03, 0.14]);
  // 거대한 어깨 껍질 + 가시 + 빛나는 점
  for (const s of ['l', 'r']) {
    const sx = s === 'l' ? 1 : -1;
    K.at('upperarm_' + s, new THREE.SphereGeometry(0.22, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.6), shell, [sx * 0.02, 0.05, -0.02], [1.15, 0.95, 1.1], [0, 0, sx * -0.35]);
    for (let i = 0; i < 4; i++) {
      K.at('upperarm_' + s, new THREE.ConeGeometry(0.035, 0.12, 5), shell, [sx * (0.05 + i * 0.05), 0.2 - i * 0.03, -0.08], [1, 1, 1], [-0.5, 0, sx * -0.5]);
      K.at('upperarm_' + s, new THREE.SphereGeometry(0.014, 6, 5), glow, [sx * (0.04 + i * 0.05), 0.12 - i * 0.025, 0.14]);
    }
  }
  // 굵은 팔다리 · 큰 주먹
  for (const [b, a, c] of LIMBS) {
    const leg = b.startsWith('thigh') || b.startsWith('calf');
    const fore = b.startsWith('lowerarm');
    K.seg(b, a, c, leg ? 0.09 : fore ? 0.075 : 0.08, leg ? 0.075 : fore ? 0.11 : 0.07, fore || b.startsWith('calf') ? shell : skin, 10);
  }
  for (const s of ['l', 'r']) {
    K.at('hand_' + s, new THREE.SphereGeometry(0.11, 10, 8), shell, [s === 'l' ? 0.06 : -0.06, 0, 0], [1.1, 1, 1.1]);
    for (let i = 0; i < 3; i++) K.at('lowerarm_' + s, new THREE.ConeGeometry(0.025, 0.08, 5), shell, [(s === 'l' ? 1 : -1) * (0.06 + i * 0.06), 0.08, -0.04], [1, 1, 1], [-0.6, 0, 0]);
    K.at('foot_' + s, new THREE.BoxGeometry(0.15, 0.07, 0.24), shell, [0, -0.04, 0.06]);
  }
}

// ---------------------------------------------------------------- 악마 전사 (불꽃 대검)
const DEMON_COLORS = [
  { armor: 0x1a1214, skin: 0x8a2a1a, glow: 0xff5a1a },   // 검정+빨강
  { armor: 0xe8e0e0, skin: 0x6a1a3a, glow: 0xff4a8a },   // 하양+분홍
  { armor: 0x141016, skin: 0x2a2a2a, glow: 0xffc84a },   // 검정+금
];
function buildDemon(inner, variant = 1) {
  hideBody(inner);
  const C = DEMON_COLORS[(variant - 1) % 3];
  const K = kit(inner);
  const armor = mat(C.armor, { roughness: 0.35, metalness: 0.55 });
  const skin = mat(C.skin, { roughness: 0.7 });
  const glow = glowMat(C.glow);
  // 상체 (위가 넓은 갑옷)
  K.at('spine_03', new THREE.CylinderGeometry(0.17, 0.11, 0.3, 8), armor, [0, -0.06, 0.02], [1.1, 1, 0.75]);
  K.at('spine_01', new THREE.CylinderGeometry(0.1, 0.12, 0.2, 8), skin, [0, 0.03, 0.01], [1, 1, 0.8]);
  K.at('pelvis', new THREE.CylinderGeometry(0.13, 0.17, 0.2, 8, 1, true), mat(C.armor, { side: THREE.DoubleSide, roughness: 0.5 }), [0, -0.08, 0]);
  // 가슴의 빛나는 V 무늬
  for (const sx of [-1, 1]) K.at('spine_03', new THREE.BoxGeometry(0.018, 0.16, 0.01), glow, [sx * 0.04, -0.06, 0.135], [1, 1, 1], [0, 0, sx * 0.4]);
  // 뿔 달린 투구 머리
  K.at('Head', new THREE.SphereGeometry(0.09, 12, 10), armor, [0, 0.05, 0.02], [0.9, 1.15, 1.05]);
  K.at('Head', new THREE.ConeGeometry(0.06, 0.12, 6), armor, [0, -0.02, 0.07], [1, 1, 0.7], [Math.PI, 0, 0]);
  for (const sx of [-1, 1]) {
    K.at('Head', new THREE.SphereGeometry(0.015, 6, 5), glow, [sx * 0.035, 0.05, 0.1], [1.6, 0.6, 0.6]);
    K.at('Head', new THREE.ConeGeometry(0.025, 0.28, 6), armor, [sx * 0.08, 0.2, -0.04], [1, 1, 1], [-0.5, 0, sx * -0.45]);
  }
  // 어깨 가시 갑옷
  for (const s of ['l', 'r']) {
    const sx = s === 'l' ? 1 : -1;
    K.at('upperarm_' + s, new THREE.SphereGeometry(0.075, 10, 8, 0, Math.PI * 2, 0, Math.PI / 2), armor, [sx * 0.02, 0.02, 0], [1.2, 0.9, 1.1]);
    K.at('upperarm_' + s, new THREE.ConeGeometry(0.02, 0.16, 5), armor, [sx * 0.05, 0.11, -0.02], [1, 1, 1], [0, 0, sx * -0.6]);
  }
  // 가는 팔다리 (갑옷)
  for (const [b, a, c] of LIMBS) {
    const leg = b.startsWith('thigh') || b.startsWith('calf');
    K.seg(b, a, c, leg ? 0.05 : 0.04, leg ? 0.04 : 0.032, armor, 8);
    K.at(b, new THREE.SphereGeometry(leg ? 0.05 : 0.04, 8, 6), skin);
  }
  for (const s of ['l', 'r']) {
    K.at('hand_' + s, new THREE.BoxGeometry(0.07, 0.03, 0.06), skin, [s === 'l' ? 0.04 : -0.04, 0, 0]);
    K.at('foot_' + s, new THREE.ConeGeometry(0.05, 0.2, 4), armor, [0, -0.04, 0.07], [1, 0.5, 1], [Math.PI / 2, 0, 0]);
  }
  // 불꽃 대검 (빛나는 날)
  sword(K, 'hand_r', 0.7, 0.07, armor, glow);
}

// ---------------------------------------------------------------- 늑대인간
const WOLF_COLORS = [
  { fur: 0x3a3438, belly: 0x8a7a6a, eye: 0xffd23a },
  { fur: 0x6a4a2a, belly: 0xc8a878, eye: 0xff8a2a },
  { fur: 0x8ab8e8, belly: 0xe8eef8, eye: 0xff3a6a },
];
function buildWerewolf(inner, variant = 1) {
  hideBody(inner);
  const C = WOLF_COLORS[(variant - 1) % 3];
  const K = kit(inner);
  const fur = mat(C.fur, { roughness: 0.95 });
  const belly = mat(C.belly, { roughness: 0.95 });
  const claw = mat(0x1a1410, { roughness: 0.5 });
  const glow = glowMat(C.eye);
  // 털 많은 상체 (등이 굽은 느낌)
  K.at('spine_03', new THREE.SphereGeometry(0.2, 14, 10), fur, [0, 0.0, -0.02], [1.25, 1.1, 1.0]);
  K.at('spine_03', new THREE.SphereGeometry(0.15, 12, 10), belly, [0, -0.04, 0.09], [1.1, 1, 0.7]);
  K.at('spine_01', new THREE.SphereGeometry(0.15, 12, 10), fur, [0, 0.02, 0], [1.05, 1.1, 0.9]);
  K.at('pelvis', new THREE.SphereGeometry(0.14, 12, 10), fur, [0, -0.02, -0.01], [1.15, 0.9, 1]);
  // 갈기
  for (let i = 0; i < 6; i++) K.at('spine_03', new THREE.ConeGeometry(0.05, 0.16, 5), fur, [(i % 3 - 1) * 0.08, 0.15 - Math.floor(i / 3) * 0.08, -0.14], [1, 1, 1], [-0.9, 0, (i % 3 - 1) * 0.4]);
  // 늑대 머리
  K.at('Head', new THREE.SphereGeometry(0.1, 12, 10), fur, [0, 0.05, 0.03], [1.05, 1, 1.1]);
  K.at('Head', new THREE.ConeGeometry(0.06, 0.16, 8), fur, [0, 0.02, 0.16], [1, 1, 0.8], [Math.PI / 2, 0, 0]);
  K.at('Head', new THREE.SphereGeometry(0.022, 6, 5), claw, [0, 0.03, 0.24]);
  K.at('Head', new THREE.BoxGeometry(0.08, 0.025, 0.1), belly, [0, -0.025, 0.14]);
  for (const sx of [-1, 1]) {
    K.at('Head', new THREE.ConeGeometry(0.035, 0.12, 4), fur, [sx * 0.06, 0.16, 0], [1, 1, 0.5], [0, 0, sx * -0.3]);
    K.at('Head', new THREE.SphereGeometry(0.016, 6, 5), glow, [sx * 0.04, 0.08, 0.11], [1.4, 0.7, 0.7]);
    K.at('Head', new THREE.ConeGeometry(0.008, 0.035, 4), mat(0xf0e8d0), [sx * 0.025, -0.01, 0.2], [1, 1, 1], [Math.PI, 0, 0]);
  }
  // 굵은 털 팔다리 + 발톱
  for (const [b, a, c] of LIMBS) {
    const leg = b.startsWith('thigh') || b.startsWith('calf');
    K.seg(b, a, c, leg ? 0.07 : 0.06, leg ? 0.05 : 0.045, fur, 8);
  }
  for (const s of ['l', 'r']) {
    const sx = s === 'l' ? 1 : -1;
    K.at('hand_' + s, new THREE.SphereGeometry(0.06, 8, 6), fur, [sx * 0.04, 0, 0], [1.2, 0.8, 1]);
    for (let i = -1; i <= 1; i++) K.at('hand_' + s, new THREE.ConeGeometry(0.012, 0.08, 4), claw, [sx * 0.1, 0, i * 0.03], [1, 1, 1], [0, 0, sx * -Math.PI / 2]);
    K.at('foot_' + s, new THREE.BoxGeometry(0.09, 0.05, 0.18), fur, [0, -0.04, 0.06]);
    for (let i = -1; i <= 1; i++) K.at('foot_' + s, new THREE.ConeGeometry(0.01, 0.05, 4), claw, [i * 0.03, -0.05, 0.16], [1, 1, 1], [Math.PI / 2, 0, 0]);
  }
  // 꼬리
  K.seg('pelvis', K.P('pelvis').add(new THREE.Vector3(0, -0.02, -0.12)), K.P('pelvis').add(new THREE.Vector3(0, -0.25, -0.4)), 0.06, 0.02, fur, 8);
}

export const BESTIARY = {
  skeleton: (inner, v) => buildSkeleton(inner, v, false),
  skeletonKnight: (inner, v) => buildSkeleton(inner, v, true),
  brute: buildBrute,
  demon: buildDemon,
  werewolf: buildWerewolf,
};
