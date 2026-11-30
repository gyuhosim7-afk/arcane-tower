// 툰 셰이딩 3D 모델 (픽셀 대신 쓰는 만화풍 입체 몬스터)
// 장면 조명에 휘둘리지 않도록 카메라 기준 고정 빛 + 명암 3단 + 하이라이트 + 검은 외곽선.
import * as THREE from '../vendor/three/three.module.js';

const VS = `
  #include <common>
  #include <skinning_pars_vertex>
  #include <fog_pars_vertex>
  varying vec3 vN; varying vec3 vV;
  void main() {
    #include <beginnormal_vertex>
    #include <skinbase_vertex>
    #include <skinnormal_vertex>
    #include <begin_vertex>
    #include <skinning_vertex>
    vec4 mvPosition = modelViewMatrix * vec4(transformed, 1.0);
    vN = normalize(normalMatrix * objectNormal);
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
  #include <skinning_pars_vertex>
  #include <fog_pars_vertex>
  uniform float thick;
  void main() {
    #include <beginnormal_vertex>
    #include <skinbase_vertex>
    #include <skinnormal_vertex>
    #include <begin_vertex>
    #include <skinning_vertex>
    vec4 mvPosition = modelViewMatrix * vec4(transformed, 1.0);
    // 화면(카메라) 공간에서 일정한 두께로 부풀린다 — 모델 크기 단위와 상관없이 같은 굵기
    mvPosition.xyz += normalize(normalMatrix * objectNormal) * thick;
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
function outlineMat(thick, hex) {
  return new THREE.ShaderMaterial({
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {
      thick: { value: thick }, color: { value: new THREE.Color(hex) },
    }]),
    vertexShader: OVS, fragmentShader: OFS, side: THREE.BackSide, fog: true,
  });
}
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


// ---------- 무료 공개 모델(glb) 불러오기 ----------
// Quaternius "Ultimate Monsters" (CC0) 슬라임. 원래 재질 색을 그대로 툰 재질로 바꾸고 외곽선을 입힌다.
const MODELS = {};
const MIXERS = new Set();
export async function preloadModels(base) {
  try {
    const [{ GLTFLoader }, SU] = await Promise.all([
      import('../vendor/three/addons/GLTFLoader.js'),
      import('../vendor/three/addons/SkeletonUtils.js'),
    ]);
    MODELS.clone = SU.clone;
    const gl = await new GLTFLoader().loadAsync(base + 'assets/models/slime.glb');
    MODELS.slime = gl;
  } catch (err) {
    console.warn('[models] glb 불러오기 실패 — 직접 만든 모델로 대체', err);
  }
}
export function hasModel(key) { return !!MODELS[key]; }

// 슬라임 색 (원본은 분홍) — 2D 원작처럼 초록으로 칠한다
const SLIME_RECOLOR = { Pink_Main: 0x6ad66f, Pink_Secondary: 0x3f9f4e, Eye_White: 0xffffff, Eye_Black: 0x1a1326 };

export function createModelSlime(opts = {}) {
  const src = MODELS.slime;
  const root = new THREE.Group();
  const inner = MODELS.clone(src.scene);
  // 높이 맞추기 (기존 슬라임과 비슷한 크기)
  inner.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(inner);
  const h = box.max.y - box.min.y || 1;
  const k = (opts.height ?? 1.8) / h;
  inner.scale.multiplyScalar(k);
  inner.position.y -= box.min.y * k;
  root.add(inner);

  const mats = [];
  const meshes = [];
  inner.traverse(o => { if (o.isMesh) meshes.push(o); });
  for (const o of meshes) {
    const list = Array.isArray(o.material) ? o.material : [o.material];
    const repl = list.map(m => {
      const hex = SLIME_RECOLOR[m.name] ?? (m.color ? m.color.getHex() : 0xffffff);
      const dark = m.name === 'Eye_Black';
      const tm = toonMat(hex, dark ? { rim: 0 } : { rim: 0.4, shade: new THREE.Color(hex).multiplyScalar(0.7).getHex(), deep: new THREE.Color(hex).multiplyScalar(0.45).getHex() });
      if (!m.name.startsWith('Eye')) mats.push(tm);
      return tm;
    });
    o.material = Array.isArray(o.material) ? repl : repl[0];
    o.frustumCulled = false;
    // 외곽선 (눈 같은 작은 부품은 빼고 몸통만)
    if (!list.every(m => m.name.startsWith('Eye'))) {
      const th = 0.035;
      const om = outlineMat(th, 0x120c1c);
      const ol = o.isSkinnedMesh ? new THREE.SkinnedMesh(o.geometry, om) : new THREE.Mesh(o.geometry, om);
      if (o.isSkinnedMesh) ol.bind(o.skeleton, o.bindMatrix);
      ol.frustumCulled = false;
      ol.position.copy(o.position); ol.quaternion.copy(o.quaternion); ol.scale.copy(o.scale);
      o.parent.add(ol);
    }
  }

  // 애니메이션 (걷기·물기·피격·죽음)
  const mixer = new THREE.AnimationMixer(inner);
  const acts = {};
  for (const clip of src.animations) {
    const name = clip.name.split('|').pop();
    acts[name] = mixer.clipAction(clip);
  }
  let cur = null;
  const play = (name, once = false) => {
    const a = acts[name];
    if (!a || a === cur && !once) return;
    if (once) { a.reset(); a.setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = true; }
    a.enabled = true;
    if (cur && cur !== a) a.crossFadeFrom(cur, 0.15, false);
    a.play();
    cur = a;
  };
  play('Walk');
  root.userData.mixer = mixer;
  root.userData.play = play;
  root.userData.acts = acts;
  MIXERS.add(root);

  const sh = new THREE.Mesh(
    new THREE.CircleGeometry(0.95, 24),
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.32, depthWrite: false }),
  );
  sh.rotation.x = -Math.PI / 2; sh.position.y = 0.02;
  root.add(sh);

  root.userData.pixelMat = flashHandle(mats);
  root.userData.toon = true;
  root.userData.model = true;
  return root;
}

// 매 프레임: 화면에 보이는 모델만 애니메이션을 돌린다
export function updateModels(dt) {
  for (const r of MIXERS) {
    let vis = r.visible && !!r.parent;
    for (let p = r.parent; vis && p; p = p.parent) if (!p.visible) vis = false;
    if (vis) r.userData.mixer.update(dt);
  }
}
