// 툰 셰이딩 3D 몬스터 (직접 만든 모델)
// 슬라임: 반투명 젤리 몸 + 속 핵·기포 + 출렁임 + 애니 눈 데칼 + 몸 색 외곽선.
import * as THREE from '../vendor/three/three.module.js';
import { DecalGeometry } from '../vendor/three/addons/DecalGeometry.js';

// ---------- 공통: 출렁임 (몸·외곽선·얼굴이 똑같이 흔들리게 같은 식을 쓴다) ----------
const WOBBLE = `
  uniform float uTime; uniform float uPhase; uniform float uAmp;
  vec3 wobble(vec3 p) {
    float h = clamp(p.y / 1.6, 0.0, 1.0);
    float t = uTime * 3.4 + uPhase;
    p.x *= 1.0 + uAmp * sin(t + p.y * 2.6) * h;
    p.z *= 1.0 + uAmp * sin(t * 1.13 + 1.7 + p.y * 2.2) * h;
    p.y *= 1.0 + uAmp * 0.7 * sin(t * 0.9 + 0.6);
    p.x += uAmp * 0.9 * sin(t * 0.7) * h * h;
    return p;
  }`;

function wobbleUniforms() {
  return { uTime: { value: 0 }, uPhase: { value: Math.random() * 6.28 }, uAmp: { value: 0.045 } };
}

// ---------- 젤리 몸 셰이더 ----------
const BODY_VS = `
  #include <common>
  #include <fog_pars_vertex>
  ${WOBBLE}
  varying vec3 vN; varying vec3 vV; varying float vY;
  void main() {
    vec3 p = wobble(position);
    vec4 mvPosition = modelViewMatrix * vec4(p, 1.0);
    vN = normalize(normalMatrix * normal);
    vV = normalize(-mvPosition.xyz);
    vY = position.y;
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }`;
const BODY_FS = `
  #include <common>
  #include <fog_pars_fragment>
  uniform vec3 color; uniform vec3 shade; uniform vec3 deep; uniform vec3 edge; uniform float alphaMin;
  varying vec3 vN; varying vec3 vV; varying float vY;
  void main() {
    vec3 n = normalize(vN); vec3 v = normalize(vV);
    vec3 L = normalize(vec3(-0.5, 0.75, 0.6));
    float d = dot(n, L);
    // 메이플 느낌: 에어브러시처럼 부드럽게 번지는 명암
    vec3 c = mix(deep, shade, smoothstep(-0.85, -0.25, d));
    c = mix(c, color, smoothstep(-0.3, 0.45, d));
    // 위는 노르스름하게 밝고, 아래 밑단은 진하게
    vec3 top = mix(color, vec3(1.0, 1.0, 0.82), 0.38);
    c = mix(c, top, smoothstep(0.75, 1.45, vY) * smoothstep(-0.2, 0.5, d));
    c = mix(c, deep, smoothstep(0.32, 0.0, vY) * 0.55);
    // 가장자리 살짝 진하게
    float f = pow(1.0 - max(dot(n, v), 0.0), 2.5);
    c = mix(c, edge, f * 0.35);
    float a = 1.0;
    gl_FragColor = vec4(c, a);
    #include <fog_fragment>
  }`;

function bodyMat(hex) {
  const base = new THREE.Color(hex);
  const hsl = {}; base.getHSL(hsl);
  // 그늘은 색상을 살짝 돌려서 칙칙하지 않게
  const shade = new THREE.Color().setHSL((hsl.h + 0.05) % 1, Math.min(1, hsl.s * 1.0), hsl.l * 0.78);
  const deep = new THREE.Color().setHSL((hsl.h + 0.1) % 1, Math.min(1, hsl.s * 1.05), hsl.l * 0.52);
  const edge = new THREE.Color().setHSL((hsl.h + 0.03) % 1, Math.min(1, hsl.s * 1.15), hsl.l * 0.6);
  const m = new THREE.ShaderMaterial({
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, wobbleUniforms(), {
      color: { value: base }, shade: { value: shade }, deep: { value: deep }, edge: { value: edge },
      alphaMin: { value: 1.0 },
    }]),
    vertexShader: BODY_VS, fragmentShader: BODY_FS, fog: true,
  });
  m.toneMapped = false;
  return m;
}

// ---------- 외곽선 (몸 색을 진하게 한 얇은 선) ----------
const OUT_VS = `
  #include <common>
  #include <fog_pars_vertex>
  ${WOBBLE}
  uniform float thick;
  void main() {
    vec4 mvPosition = modelViewMatrix * vec4(wobble(position), 1.0);
    mvPosition.xyz += normalize(normalMatrix * normal) * thick;
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }`;
const OUT_FS = `
  #include <common>
  #include <fog_pars_fragment>
  uniform vec3 color;
  void main() { gl_FragColor = vec4(color, 1.0);
    #include <fog_fragment>
  }`;
function outlineMat(col, thick, phase) {
  const u = wobbleUniforms(); u.uPhase.value = phase;
  return new THREE.ShaderMaterial({
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, u, {
      thick: { value: thick }, color: { value: col },
    }]),
    vertexShader: OUT_VS, fragmentShader: OUT_FS, side: THREE.BackSide, fog: true,
  });
}

// ---------- 얼굴·광택 데칼 (몸 표면에 딱 붙는 그림) ----------
const DECAL_VS = `
  #include <common>
  #include <fog_pars_vertex>
  ${WOBBLE}
  varying vec2 vUv;
  void main() {
    vUv = uv;
    vec4 mvPosition = modelViewMatrix * vec4(wobble(position), 1.0);
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }`;
const DECAL_FS = `
  #include <common>
  #include <fog_pars_fragment>
  uniform sampler2D map; uniform float opacity;
  varying vec2 vUv;
  void main() {
    vec4 t = texture2D(map, vUv);
    if (t.a < 0.02) discard;
    gl_FragColor = vec4(t.rgb, t.a * opacity);
    #include <fog_fragment>
  }`;
function decalMat(tex, phase) {
  const u = wobbleUniforms(); u.uPhase.value = phase;
  const m = new THREE.ShaderMaterial({
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, u, {
      map: { value: tex }, opacity: { value: 1 },
    }]),
    vertexShader: DECAL_VS, fragmentShader: DECAL_FS, fog: true, transparent: true,
    depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
  });
  m.toneMapped = false;
  return m;
}

const texCache = new Map();
function canvasTex(key, w, h, draw) {
  if (texCache.has(key)) return texCache.get(key);
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  texCache.set(key, t);
  return t;
}

// 얼굴 (여러 버전) — opts.face로 고른다
const INK = '#141018';
function blush(g, xs, y, a = 0.65) {
  for (const bx of xs) {
    const bg = g.createRadialGradient(bx, y, 2, bx, y, 30);
    bg.addColorStop(0, `rgba(255,170,200,${Math.min(1, a + 0.25)})`); bg.addColorStop(0.6, `rgba(255,150,185,${a * 0.6})`); bg.addColorStop(1, 'rgba(255,150,185,0)');
    g.fillStyle = bg; g.beginPath(); g.ellipse(bx, y, 32, 20, 0, 0, Math.PI * 2); g.fill();
  }
}
function openMouth(g, cx, top, w, h, tongue = true) {
  const path = () => { g.beginPath(); g.moveTo(cx - w, top); g.quadraticCurveTo(cx, top - 4, cx + w, top); g.quadraticCurveTo(cx + w * 0.9, top + h, cx, top + h); g.quadraticCurveTo(cx - w * 0.9, top + h, cx - w, top); g.closePath(); };
  g.save(); path(); g.fillStyle = '#6a1e22'; g.fill(); g.clip();
  if (tongue) { g.fillStyle = '#f0706e'; g.beginPath(); g.ellipse(cx, top + h, w * 0.65, h * 0.45, 0, 0, Math.PI * 2); g.fill(); }
  g.restore();
  g.lineWidth = 4.5; g.strokeStyle = INK; g.lineJoin = 'round'; path(); g.stroke();
}
const FACES = {
  // 1. 메이플 클래식: 작은 까만 콩눈 + 크게 웃는 입
  classic(g) {
    for (const ex of [200, 312]) {
      g.fillStyle = INK; g.beginPath(); g.ellipse(ex, 100, 14, 22, 0, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#fff'; g.beginPath(); g.arc(ex - 4, 92, 5, 0, Math.PI * 2); g.fill();
    }
    blush(g, [148, 364], 140, 0.5);
    openMouth(g, 256, 136, 30, 40);
  },
  // 2. 웃는 눈 ^^ + 벌린 입
  happy(g) {
    g.lineWidth = 9; g.lineCap = 'round'; g.strokeStyle = INK;
    for (const ex of [192, 320]) { g.beginPath(); g.arc(ex, 112, 22, Math.PI * 1.12, Math.PI * 1.88); g.stroke(); }
    blush(g, [136, 376], 136, 0.7);
    openMouth(g, 256, 132, 24, 30);
  },
  // 3. 동글 큰 눈 + 고양이 입 ω
  cute(g) {
    for (const ex of [190, 322]) {
      g.fillStyle = INK; g.beginPath(); g.arc(ex, 104, 30, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#fff'; g.beginPath(); g.arc(ex - 10, 92, 11, 0, Math.PI * 2); g.fill();
      g.beginPath(); g.arc(ex + 10, 118, 5, 0, Math.PI * 2); g.fill();
    }
    blush(g, [130, 382], 146, 0.6);
    g.lineWidth = 5; g.strokeStyle = INK; g.lineCap = 'round';
    g.beginPath(); g.arc(244, 140, 12, 0.1 * Math.PI, 0.95 * Math.PI); g.stroke();
    g.beginPath(); g.arc(268, 140, 12, 0.05 * Math.PI, 0.9 * Math.PI); g.stroke();
  },
  // 4. 시큰둥: 반쯤 감은 눈 + 작은 입
  bored(g) {
    for (const ex of [194, 318]) {
      g.save(); g.beginPath(); g.rect(ex - 30, 104, 60, 50); g.clip();
      g.fillStyle = INK; g.beginPath(); g.ellipse(ex, 110, 22, 30, 0, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#fff'; g.beginPath(); g.arc(ex - 6, 114, 5, 0, Math.PI * 2); g.fill();
      g.restore();
      g.lineWidth = 7; g.lineCap = 'round'; g.strokeStyle = INK;
      g.beginPath(); g.moveTo(ex - 26, 104); g.lineTo(ex + 26, 104); g.stroke();
    }
    g.lineWidth = 5; g.strokeStyle = INK; g.lineCap = 'round';
    g.beginPath(); g.moveTo(244, 152); g.quadraticCurveTo(256, 146, 268, 152); g.stroke();
  },
};
FACES.anime = (g) => {
  // 셀 셰이딩용 애니 눈: 그라데이션 없이 2톤 + 하이라이트
  for (const ex of [184, 328]) {
    const ey = 104;
    g.fillStyle = '#1a1230'; g.beginPath(); g.ellipse(ex, ey, 30, 42, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#2f9a52'; g.beginPath(); g.ellipse(ex, ey + 12, 22, 26, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#7fe08a'; g.beginPath(); g.ellipse(ex, ey + 22, 14, 12, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#1a1230'; g.beginPath(); g.ellipse(ex, ey + 6, 10, 14, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#fff'; g.beginPath(); g.ellipse(ex - 11, ey - 16, 10, 13, -0.3, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.arc(ex + 12, ey + 20, 5, 0, Math.PI * 2); g.fill();
    g.lineWidth = 8; g.lineCap = 'round'; g.strokeStyle = '#1a1230';
    g.beginPath(); g.ellipse(ex, ey + 2, 33, 45, 0, Math.PI * 1.15, Math.PI * 1.85); g.stroke();
  }
  g.fillStyle = 'rgba(255,150,180,0.85)';
  for (const bx of [122, 390]) { g.beginPath(); g.ellipse(bx, 150, 26, 12, 0, 0, Math.PI * 2); g.fill(); }
  openMouth(g, 256, 146, 18, 24);
};
FACES.mouthOnly = (g) => {
  blush(g, [124, 388], 150, 0.75);
  openMouth(g, 256, 146, 22, 28);
};
export function faceTexture(kind = 'classic') {
  return canvasTex('face_' + kind, 512, 256, (g) => (FACES[kind] || FACES.classic)(g));
}

// 젤리 광택: 초승달 모양 큰 하이라이트 + 작은 점들
function shineTexture() {
  return canvasTex('shineMaple', 256, 256, (g) => {
    g.save(); g.translate(118, 112); g.rotate(-0.6);
    const gr = g.createRadialGradient(0, 0, 4, 0, 0, 70);
    gr.addColorStop(0, 'rgba(255,255,255,0.95)'); gr.addColorStop(0.55, 'rgba(255,255,255,0.75)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.scale(1, 0.5); g.fillStyle = gr; g.beginPath(); g.arc(0, 0, 70, 0, Math.PI * 2); g.fill();
    g.restore();
    g.fillStyle = 'rgba(255,255,255,0.95)'; g.beginPath(); g.arc(186, 66, 10, 0, Math.PI * 2); g.fill();
  });
}

// ---------- 몸 모양: 아래가 퍼지고 위가 살짝 말려 올라간 물방울 ----------
let slimeGeo = null;
export function slimeBodyGeo() {
  if (slimeGeo) return slimeGeo;
  // 옆모습 곡선을 그려서 돌려 만든다 (바닥은 넓게 퍼지고, 위는 둥글다가 작은 꼭지)
  const prof = [
    [0.0, 0.0], [0.7, 0.0], [1.02, 0.04], [1.16, 0.16], [1.18, 0.34], [1.1, 0.6],
    [0.92, 0.88], [0.66, 1.12], [0.38, 1.3], [0.17, 1.42], [0.07, 1.52], [0.02, 1.6], [0.0, 1.62],
  ].map(([x, y]) => new THREE.Vector2(x, y));
  const curve = new THREE.SplineCurve(prof);
  const pts = curve.getSpacedPoints(64);
  pts[0].x = 0; pts[pts.length - 1].x = 0;
  const g = new THREE.LatheGeometry(pts, 80);
  // 앞뒤로 살짝 납작하게 (귀여운 찐빵 느낌)
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    p.setZ(i, p.getZ(i) * 0.9);
    p.setY(i, p.getY(i) * 1.12);
    // 꼭지를 한쪽으로 살짝 휘게 (메이플 슬라임처럼)
    const y = p.getY(i);
    if (y > 1.32) p.setX(i, p.getX(i) + (y - 1.32) ** 2 * 1.3);
  }
  g.computeVertexNormals();
  g.computeBoundingBox();
  slimeGeo = g;
  return g;
}

// 매 프레임 시간 값을 넘겨준다
const LIVE = new Set();
export function updateModels(dt) {
  for (const r of LIVE) {
    if (!r.parent || !r.visible) continue;
    r.userData.t += dt;
    for (const m of r.userData.wobMats) m.uniforms.uTime.value = r.userData.t;
  }
}

// 피격 번쩍임 코드가 material.color.setScalar(...)를 쓰므로 그 손잡이를 만든다
function flashHandle(mats) {
  const bases = mats.map(m => ({ m, c: m.uniforms.color.value.clone(), s: m.uniforms.shade.value.clone(), d: m.uniforms.deep.value.clone() }));
  const k = new THREE.Color(1, 1, 1);
  const apply = () => {
    for (const b of bases) {
      b.m.uniforms.color.value.copy(b.c).multiply(k);
      b.m.uniforms.shade.value.copy(b.s).multiply(k);
      b.m.uniforms.deep.value.copy(b.d).multiply(k);
    }
  };
  return {
    color: {
      setScalar(v) { if (k.r === v && k.g === v && k.b === v) return k; k.setScalar(v); apply(); return k; },
      set(c) { k.set(c); apply(); return k; },
    },
  };
}

// ---------- 슬라임 ----------
export function createToonSlime(opts = {}) {
  const hue = opts.color ?? 0x8fe05a;
  const size = opts.size ?? 1.0;
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const geo = slimeBodyGeo();
  const bm = bodyMat(hue);
  const phase = bm.uniforms.uPhase.value;
  const blob = new THREE.Mesh(geo, bm);
  blob.renderOrder = 2;
  body.add(blob);

  // 외곽선 (몸 색을 아주 진하게)
  const om = outlineMat(new THREE.Color(0x1c2414), 0.026, phase);
  const ol = new THREE.Mesh(geo, om);
  body.add(ol);

  // 데칼은 몸이 원점에 있을 때 만든다 (몸 로컬 좌표 = 월드 좌표)
  blob.updateMatrixWorld(true);
  const ray = new THREE.Raycaster();
  const wobMats = [bm, om];
  const addDecal = (dir, w, h, tex) => {
    const d = dir.clone().normalize();
    ray.set(new THREE.Vector3(0, 0.7, 0).addScaledVector(d, 5), d.clone().negate());
    const hit = ray.intersectObject(blob, false)[0];
    if (!hit) return;
    const o = new THREE.Object3D();
    o.position.copy(hit.point);
    o.lookAt(hit.point.clone().add(d));
    const dg = new DecalGeometry(blob, hit.point, o.rotation, new THREE.Vector3(w, h, 1.0));
    const dm = decalMat(tex, phase);
    const dmesh = new THREE.Mesh(dg, dm);
    dmesh.renderOrder = 3;
    body.add(dmesh);
    wobMats.push(dm);
  };
  addDecal(new THREE.Vector3(0, 0.0, 1), 2.0, 1.0, faceTexture(opts.face));
  addDecal(new THREE.Vector3(-0.5, 0.7, 0.55), 0.95, 0.95, shineTexture());
  body.scale.setScalar(size);

  // 바닥 그림자
  const sh = new THREE.Mesh(
    new THREE.CircleGeometry(1.1 * size, 28),
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.3, depthWrite: false }),
  );
  sh.rotation.x = -Math.PI / 2; sh.position.y = 0.02;
  root.add(sh);

  root.userData.pixelMat = flashHandle([bm]);
  root.userData.toon = true;
  root.userData.t = Math.random() * 10;
  root.userData.wobMats = wobMats;
  LIVE.add(root);
  return root;
}
