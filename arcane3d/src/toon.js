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
    // 부드러운 2단 명암 (경계가 살짝 번지는 셀 셰이딩)
    vec3 c = mix(shade, color, smoothstep(-0.12, 0.05, d));
    c = mix(deep, c, smoothstep(-0.72, -0.5, d));
    // 위쪽은 살짝 밝게 (빛을 머금은 젤리)
    c += color * 0.12 * smoothstep(0.6, 1.4, vY);
    // 가장자리는 진하고 불투명하게, 가운데는 비쳐 보이게
    float f = pow(1.0 - max(dot(n, v), 0.0), 2.2);
    c = mix(c, edge, f * 0.55);
    // 반대편 테두리 역광 (얇은 밝은 선)
    float rim = smoothstep(0.72, 0.8, 1.0 - max(dot(n, v), 0.0)) * smoothstep(-0.3, 0.2, -d);
    c += vec3(0.75, 1.0, 0.85) * rim * 0.35;
    float a = mix(alphaMin, 1.0, f);
    gl_FragColor = vec4(c, a);
    #include <fog_fragment>
  }`;

function bodyMat(hex) {
  const base = new THREE.Color(hex);
  const hsl = {}; base.getHSL(hsl);
  // 그늘은 색상을 살짝 돌려서 칙칙하지 않게
  const shade = new THREE.Color().setHSL((hsl.h + 0.04) % 1, Math.min(1, hsl.s * 1.05), hsl.l * 0.72);
  const deep = new THREE.Color().setHSL((hsl.h + 0.08) % 1, Math.min(1, hsl.s * 1.1), hsl.l * 0.5);
  const edge = new THREE.Color().setHSL((hsl.h + 0.03) % 1, Math.min(1, hsl.s * 1.15), hsl.l * 0.6);
  const m = new THREE.ShaderMaterial({
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, wobbleUniforms(), {
      color: { value: base }, shade: { value: shade }, deep: { value: deep }, edge: { value: edge },
      alphaMin: { value: 0.8 },
    }]),
    vertexShader: BODY_VS, fragmentShader: BODY_FS, fog: true, transparent: true,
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

// 애니풍 큰 눈 + 볼터치 + 작은 입
function faceTexture(irisHex) {
  return canvasTex('face' + irisHex, 512, 256, (g) => {
    const iris = '#' + new THREE.Color(irisHex).getHexString();
    for (const ex of [168, 344]) {
      const ey = 112, rx = 44, ry = 58;
      g.save();
      g.beginPath(); g.ellipse(ex, ey, rx, ry, 0, 0, Math.PI * 2); g.closePath();
      g.fillStyle = '#1a1030'; g.fill();
      g.clip();
      // 아래쪽에 몸 색 홍채 그라데이션
      const gr = g.createRadialGradient(ex, ey + ry * 0.75, 4, ex, ey + ry * 0.55, ry * 0.95);
      gr.addColorStop(0, iris); gr.addColorStop(0.55, iris + 'aa'); gr.addColorStop(1, 'rgba(26,16,48,0)');
      g.fillStyle = gr; g.fillRect(ex - rx, ey - ry, rx * 2, ry * 2);
      g.restore();
      // 윗눈꺼풀 선
      g.beginPath(); g.ellipse(ex, ey + 2, rx + 3, ry + 3, 0, Math.PI * 1.08, Math.PI * 1.92);
      g.lineWidth = 9; g.lineCap = 'round'; g.strokeStyle = '#140b24'; g.stroke();
      // 반짝임: 큰 것 하나 + 작은 것 둘
      g.fillStyle = '#ffffff';
      g.beginPath(); g.ellipse(ex - 15, ey - 22, 17, 21, -0.35, 0, Math.PI * 2); g.fill();
      g.beginPath(); g.arc(ex + 17, ey + 26, 8, 0, Math.PI * 2); g.fill();
      g.globalAlpha = 0.85;
      g.beginPath(); g.arc(ex + 22, ey - 18, 4.5, 0, Math.PI * 2); g.fill();
      g.globalAlpha = 1;
    }
    // 볼터치
    for (const bx of [92, 420]) {
      const bg = g.createRadialGradient(bx, 178, 2, bx, 178, 44);
      bg.addColorStop(0, 'rgba(255,120,160,0.75)'); bg.addColorStop(1, 'rgba(255,120,160,0)');
      g.fillStyle = bg; g.beginPath(); g.ellipse(bx, 178, 46, 30, 0, 0, Math.PI * 2); g.fill();
      g.strokeStyle = 'rgba(255,255,255,0.7)'; g.lineWidth = 3;
      for (let i = 0; i < 3; i++) { g.beginPath(); g.moveTo(bx - 16 + i * 12, 186); g.lineTo(bx - 10 + i * 12, 172); g.stroke(); }
    }
    // 입: 살짝 벌린 웃는 입 + 혀
    const mouth = () => {
      g.beginPath();
      g.moveTo(232, 168); g.quadraticCurveTo(256, 164, 280, 168);
      g.quadraticCurveTo(276, 204, 256, 206); g.quadraticCurveTo(236, 204, 232, 168); g.closePath();
    };
    g.save(); mouth(); g.fillStyle = '#5a1630'; g.fill(); g.clip();
    g.fillStyle = '#ff7f9c'; g.beginPath(); g.ellipse(256, 206, 18, 13, 0, 0, Math.PI * 2); g.fill();
    g.restore();
    g.lineWidth = 5; g.strokeStyle = '#140b24'; g.lineJoin = 'round'; mouth(); g.stroke();
  });
}

// 젤리 광택: 초승달 모양 큰 하이라이트 + 작은 점들
function shineTexture() {
  return canvasTex('shine', 256, 256, (g) => {
    g.fillStyle = '#ffffff';
    g.beginPath();
    g.moveTo(52, 170);
    g.bezierCurveTo(40, 90, 110, 38, 196, 44);
    g.bezierCurveTo(130, 62, 86, 104, 78, 172);
    g.quadraticCurveTo(64, 186, 52, 170); g.closePath(); g.fill();
    g.beginPath(); g.ellipse(204, 72, 15, 13, 0, 0, Math.PI * 2); g.fill();
    g.globalAlpha = 0.8;
    g.beginPath(); g.arc(186, 104, 7, 0, Math.PI * 2); g.fill();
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
  for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) * 0.9);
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
  const hue = opts.color ?? 0x72ec8c;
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
  const om = outlineMat(new THREE.Color(hue).multiplyScalar(0.28), 0.03, phase);
  const ol = new THREE.Mesh(geo, om);
  body.add(ol);

  // 속: 진한 핵 + 작은 기포들 (반투명 몸 너머로 비친다)
  const core = new THREE.Mesh(new THREE.SphereGeometry(0.3, 20, 14),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(hue).multiplyScalar(0.55), toneMapped: false, fog: true }));
  core.position.set(0.12, 0.5, -0.15);
  core.scale.set(1, 0.85, 1);
  core.renderOrder = 1;
  body.add(core);
  const bubMat = new THREE.MeshBasicMaterial({ color: 0xeafff0, transparent: true, opacity: 0.7, toneMapped: false, fog: true });
  const bubGeo = new THREE.SphereGeometry(1, 10, 8);
  for (const [x, y, z, r] of [[-0.42, 0.42, 0.25, 0.07], [0.45, 0.78, 0.1, 0.05], [-0.15, 0.98, -0.2, 0.04], [0.55, 0.32, -0.3, 0.06]]) {
    const b = new THREE.Mesh(bubGeo, bubMat);
    b.position.set(x, y, z); b.scale.setScalar(r); b.renderOrder = 1;
    body.add(b);
  }

  // 데칼은 몸이 원점에 있을 때 만든다 (몸 로컬 좌표 = 월드 좌표)
  blob.updateMatrixWorld(true);
  const ray = new THREE.Raycaster();
  const wobMats = [bm, om];
  const addDecal = (dir, w, h, tex) => {
    const d = dir.clone().normalize();
    ray.set(new THREE.Vector3(0, 0.62, 0).addScaledVector(d, 5), d.clone().negate());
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
  addDecal(new THREE.Vector3(0, -0.02, 1), 1.45, 0.72, faceTexture(new THREE.Color(hue).offsetHSL(0, 0, 0.08).getHex()));
  addDecal(new THREE.Vector3(-0.55, 0.55, 0.62), 0.62, 0.62, shineTexture());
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
