// 툰 셰이딩 3D 모델 (픽셀 대신 쓰는 만화풍 입체 몬스터)
// 장면 조명에 휘둘리지 않도록 카메라 기준 고정 빛 + 명암 3단 + 하이라이트 + 검은 외곽선.
import * as THREE from '../vendor/three/three.module.js';

const VS = `
  #include <common>
  #include <fog_pars_vertex>
  varying vec3 vN; varying vec3 vV;
  void main() {
    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
    vN = normalize(normalMatrix * normal);
    vV = normalize(-mvPosition.xyz);
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }`;
const FS = `
  #include <common>
  #include <fog_pars_fragment>
  uniform vec3 color; uniform vec3 shade; uniform vec3 deep; uniform float gloss; uniform float rimK;
  varying vec3 vN; varying vec3 vV;
  void main() {
    vec3 n = normalize(vN); vec3 v = normalize(vV);
    vec3 L = normalize(vec3(-0.45, 0.7, 0.75));
    float d = dot(n, L);
    vec3 c = d > 0.05 ? color : (d > -0.5 ? shade : deep);
    // 만화풍 반짝임 (딱 끊기는 흰 점)
    float sp = pow(max(dot(n, normalize(L + v)), 0.0), 60.0);
    c = mix(c, vec3(1.0), step(0.55, sp) * gloss);
    // 테두리 역광
    float rim = 1.0 - max(dot(n, v), 0.0);
    c += color * smoothstep(0.66, 0.74, rim) * rimK * step(-0.2, d);
    gl_FragColor = vec4(c, 1.0);
    #include <fog_fragment>
  }`;

export function toonMat(hex, o = {}) {
  const base = new THREE.Color(hex);
  const shade = o.shade != null ? new THREE.Color(o.shade) : base.clone().multiplyScalar(0.62);
  const deep = o.deep != null ? new THREE.Color(o.deep) : base.clone().multiplyScalar(0.38);
  const m = new THREE.ShaderMaterial({
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {
      color: { value: base }, shade: { value: shade }, deep: { value: deep },
      gloss: { value: o.gloss ?? 0 }, rimK: { value: o.rim ?? 0.35 },
    }]),
    vertexShader: VS, fragmentShader: FS, fog: true,
  });
  m.toneMapped = false;
  return m;
}

// 외곽선: 법선 방향으로 살짝 부풀린 뒷면을 검게 그린다 (inverted hull)
const OVS = `
  #include <common>
  #include <fog_pars_vertex>
  uniform float thick;
  void main() {
    vec4 mvPosition = modelViewMatrix * vec4(position + normal * thick, 1.0);
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }`;
const OFS = `
  #include <common>
  #include <fog_pars_fragment>
  uniform vec3 color;
  void main() { gl_FragColor = vec4(color, 1.0);
    #include <fog_fragment>
  }`;
export function outlineOf(mesh, thick = 0.035, hex = 0x120c1c) {
  const m = new THREE.ShaderMaterial({
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {
      thick: { value: thick }, color: { value: new THREE.Color(hex) },
    }]),
    vertexShader: OVS, fragmentShader: OFS, side: THREE.BackSide, fog: true,
  });
  const o = new THREE.Mesh(mesh.geometry, m);
  o.userData.outline = true;
  mesh.add(o);
  return o;
}

// 몸 전체 색을 같이 바꾸는 손잡이 (피격 번쩍임 코드가 material.color.setScalar(...)를 쓴다)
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
let slimeGeo = null;
function slimeBodyGeo() {
  if (slimeGeo) return slimeGeo;
  const g = new THREE.SphereGeometry(1, 56, 40);
  const p = g.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    // 아래는 바닥에 퍼지고 위는 둥글게 좁아지는 젤리 모양 (꺾임 없이 매끈하게)
    const y = v.y;
    const r = 1.1 - 0.2 * y - 0.06 * y * y;
    const low = Math.max(0, -y - 0.25);
    v.x *= r; v.z *= r;
    v.y = y * 0.8 - 0.9 * low * low + 0.1 * Math.max(0, y) ** 3;
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g.translate(0, 0.6, 0);
  g.computeVertexNormals();
  slimeGeo = g;
  return g;
}

export function createToonSlime(opts = {}) {
  const hue = opts.color ?? 0x5fd77a;
  const root = new THREE.Group();
  const body = new THREE.Group(); // 이 안이 통통 튀는 몸
  const s = opts.size ?? 1.0;
  body.scale.setScalar(s);
  root.add(body);

  const bodyMat = toonMat(hue, { shade: new THREE.Color(hue).multiplyScalar(0.7).getHex(), deep: new THREE.Color(hue).multiplyScalar(0.45).getHex(), gloss: 0, rim: 0.45 });
  const blob = new THREE.Mesh(slimeBodyGeo(), bodyMat);
  outlineOf(blob, 0.04);
  body.add(blob);

  // 얼굴 부품을 몸 표면에 붙인다 (앞에서 쏜 광선이 몸에 닿는 곳)
  blob.updateMatrixWorld(true);
  const ray = new THREE.Raycaster();
  const onSurf = (x, y, push = 0.0) => {
    ray.set(new THREE.Vector3(x, y, 5), new THREE.Vector3(0, 0, -1));
    const h = ray.intersectObject(blob, false)[0];
    if (!h) return { p: new THREE.Vector3(x, y, 0.9), n: new THREE.Vector3(0, 0, 1) };
    const n = h.face.normal.clone();
    return { p: h.point.clone().addScaledVector(n, push), n };
  };
  const stick = (m, x, y, push) => {
    const { p, n } = onSurf(x, y, push);
    m.position.copy(p);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), n);
    body.add(m);
    return m;
  };
  // 눈: 세로로 긴 까만 타원 + 흰 반짝임 두 개
  const eyeMat = toonMat(0x1a1326, { shade: 0x120d1c, deep: 0x0a0710, rim: 0 });
  const white = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false, fog: true });
  const eyeGeo = new THREE.SphereGeometry(0.15, 20, 14);
  const hiGeo = new THREE.SphereGeometry(0.055, 10, 8);
  const hi2Geo = new THREE.SphereGeometry(0.028, 8, 6);
  for (const sx of [-1, 1]) {
    const eye = new THREE.Mesh(eyeGeo, eyeMat);
    stick(eye, sx * 0.3, 0.72, 0.0);
    eye.scale.set(0.8, 1.25, 0.35);
    stick(new THREE.Mesh(hiGeo, white), sx * 0.3 - 0.045, 0.8, 0.05);
    stick(new THREE.Mesh(hi2Geo, white), sx * 0.3 + 0.05, 0.65, 0.05);
  }
  // 볼 터치
  const cheekMat = new THREE.MeshBasicMaterial({ color: 0xff8fb0, transparent: true, opacity: 0.75, toneMapped: false, depthWrite: false, fog: true });
  const cheekGeo = new THREE.CircleGeometry(0.1, 16);
  for (const sx of [-1, 1]) {
    const ch = stick(new THREE.Mesh(cheekGeo, cheekMat), sx * 0.52, 0.55, 0.012);
    ch.scale.set(1.3, 0.75, 1);
  }
  // 입: 작은 웃는 곡선
  const mouth = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.018, 6, 16, Math.PI), eyeMat);
  stick(mouth, 0, 0.58, 0.0);
  mouth.rotateZ(Math.PI);
  // 정수리 큰 반짝임 (만화풍 젤리 광택)
  const shine = new THREE.Mesh(new THREE.SphereGeometry(0.16, 16, 10), white);
  shine.scale.set(1.25, 0.55, 0.5);
  stick(shine, -0.42, 1.0, -0.03);
  shine.rotateZ(0.6);
  const shine2 = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 8), white);
  stick(shine2, -0.16, 1.12, -0.01);

  // 바닥 그림자
  const sh = new THREE.Mesh(
    new THREE.CircleGeometry(1.05 * s, 24),
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.32, depthWrite: false }),
  );
  sh.rotation.x = -Math.PI / 2; sh.position.y = 0.02;
  root.add(sh);

  const fh = flashHandle([bodyMat]);
  root.userData.pixelMat = fh;
  root.userData.toon = true;
  root.userData.body = body;
  return root;
}
