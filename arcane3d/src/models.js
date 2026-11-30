// 무료 공개 캐릭터 모델 (KayKit, CC0) — 불러오기·복제·애니메이션·다크 판타지 셰이더
import * as THREE from '../vendor/three/three.module.js';

const SRC = {};          // key → gltf
let cloneFn = null;
const LIVE = new Set();   // 애니메이션을 돌릴 모델들

export const MODEL_FILES = {
  // KayKit Adventurers (CC0) — 마을 NPC용 밝고 귀여운 모델
  kkMage: 'KK_Mage.glb', kkRogueHooded: 'KK_Rogue_Hooded.glb', kkBarbarian: 'KK_Barbarian.glb', kkRogue: 'KK_Rogue.glb', kkKnight: 'KK_Knight.glb',
  kkSkelWarrior: 'KK_Skeleton_Warrior.glb', kkSkelMage: 'KK_Skeleton_Mage.glb',
  // Quaternius Ultimate Monsters (CC0) — KayKit와 같은 귀여운 몬스터
  umBlob: 'UM_Blob_GreenBlob.glb', umImp: 'UM_Flying_Demon.glb',
  umSquidle: 'UM_Flying_Squidle.glb', umGhost: 'UM_Flying_Ghost.glb', umDino: 'UM_Big_Dino.glb', umGolem: 'UM_Flying_Goleling_Evolved.glb',
  umDemon: 'UM_Big_Demon.glb', umYeti: 'UM_Big_Yeti.glb', umOrcSkull: 'UM_Big_Orc_Skull.glb', umDragon: 'UM_Flying_Dragon_Evolved.glb', umTribal: 'UM_Big_Tribal.glb',
};

export async function loadModels(base) {
  try {
    const [{ GLTFLoader }, SU, { MeshoptDecoder }] = await Promise.all([
      import('../vendor/three/addons/GLTFLoader.js'),
      import('../vendor/three/addons/SkeletonUtils.js'),
      import('../vendor/three/addons/meshopt_decoder.module.js'),
    ]);
    cloneFn = SU.clone;
    const loader = new GLTFLoader();
    loader.setMeshoptDecoder(MeshoptDecoder);
    await Promise.all(Object.entries(MODEL_FILES).map(async ([k, f]) => {
      try { SRC[k] = await loader.loadAsync(base + 'assets/models/' + f); }
      catch (e) { console.warn('[models] 실패', f, e); }
    }));
  } catch (e) {
    console.warn('[models] 불러오기 실패 — 예전 모델로 진행', e);
  }
}
export function hasModel(k) { return !!(SRC[k] && cloneFn); }

// ---------- 다크 판타지 셰이더 (텍스처 + 스키닝) ----------
const VS = `
  #include <common>
  #include <uv_pars_vertex>
  #include <skinning_pars_vertex>
  #include <fog_pars_vertex>
  varying vec3 vN; varying vec3 vV; varying vec2 vUv2; varying vec3 vW;
  void main() {
    vUv2 = uv;
    #include <beginnormal_vertex>
    #include <skinbase_vertex>
    #include <skinnormal_vertex>
    #include <begin_vertex>
    #include <skinning_vertex>
    vec4 mvPosition = modelViewMatrix * vec4(transformed, 1.0);
    vN = normalize(normalMatrix * objectNormal);
    vV = normalize(-mvPosition.xyz);
    vW = transformed;
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }`;
const FS = `
  #include <common>
  #include <fog_pars_fragment>
  uniform sampler2D map; uniform float hasMap; uniform vec3 baseCol; uniform vec3 color; uniform vec3 tint; uniform float tintK;
  uniform vec3 rimColor; uniform float uDark; uniform vec3 glowCol; uniform float glowK; uniform float uBright; uniform float uSat;
  varying vec3 vN; varying vec3 vV; varying vec2 vUv2; varying vec3 vW;
  void main() {
    vec3 base = hasMap > 0.5 ? texture2D(map, vUv2).rgb : baseCol;
    float lum = dot(base, vec3(0.299, 0.587, 0.114));
    // 색을 빼고 어둡게, 원하는 색조(tint)를 입힌다
    vec3 grim = mix(vec3(lum), base, uSat);
    grim = mix(grim, lum * tint * 1.6, tintK);
    grim *= uDark * color;
    // 거친 얼룩
    float n = fract(sin(dot(floor(vW * 14.0), vec3(12.9898, 78.233, 37.719))) * 43758.5453);
    grim *= 0.88 + 0.22 * n;
    vec3 nn = normalize(vN);
    vec3 L = normalize(vec3(-0.45, 0.8, 0.45));
    float d = dot(nn, L);
    vec3 c = grim * mix(0.45, 1.15, smoothstep(-0.4, 0.65, d));
    float fr = 1.0 - max(dot(nn, normalize(vV)), 0.0);
    c += rimColor * smoothstep(0.55, 0.9, fr) * (1.0 - max(d, 0.0)) * 0.7;
    c += glowCol * glowK;
    // 우리 편(NPC)은 원래 색 그대로 밝게
    if (uBright > 0.5) c = base * color * mix(0.78, 1.12, smoothstep(-0.4, 0.65, d)) + vec3(1.0, 0.85, 0.6) * smoothstep(0.6, 0.95, fr) * 0.18;
    gl_FragColor = vec4(c, 1.0);
    #include <colorspace_fragment>
    #include <fog_fragment>
  }`;
function grimMat(src, o) {
  const m = new THREE.ShaderMaterial({
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {
      map: { value: null }, hasMap: { value: 0 }, baseCol: { value: new THREE.Color(1, 1, 1) }, color: { value: new THREE.Color(1, 1, 1) },
      tint: { value: new THREE.Color(o.tint ?? 0xffffff) }, tintK: { value: o.tint != null ? (o.tintK ?? 0.55) : 0 },
      rimColor: { value: new THREE.Color(o.rim ?? 0xff3a1a) }, uDark: { value: o.dark ?? 0.85 },
      glowCol: { value: new THREE.Color(o.glow ?? 0x000000) }, glowK: { value: o.glow != null ? (o.glowK ?? 1) : 0 },
      uBright: { value: o.bright ? 1 : 0 }, uSat: { value: o.sat ?? 0.45 },
    }]),
    vertexShader: VS, fragmentShader: FS, fog: true,
  });
  m.uniforms.map.value = src.map || null;
  m.uniforms.hasMap.value = src.map ? 1 : 0;
  if (src.color) m.uniforms.baseCol.value.copy(src.color);
  return m;
}

// 피격 번쩍임 (main.js가 pixelMat.color.setScalar(...)를 부른다)
function flashHandle(mats) {
  let cur = 1;
  return {
    color: {
      setScalar(v) { if (v === cur) return; cur = v; for (const m of mats) m.uniforms.color.value.setScalar(v > 1 ? 2.2 : 1); },
      set(c) { const col = new THREE.Color(c); for (const m of mats) m.uniforms.tint.value.copy(col), m.uniforms.tintK.value = 0.5; },
    },
  };
}

// 애니메이션 이름 → KayKit 이름
const ANIM = {
  idle: ['Idle', 'Flying_Idle'], walk: ['Walking_A', 'Walk', 'Fast_Flying', 'Flying_Idle'], run: ['Running_A', 'Run', 'Fast_Flying', 'Walk'],
  attack: ['1H_Melee_Attack_Chop', 'SwordSlash', 'Bite_Front', 'Punch', 'Headbutt'],
  hit: ['Hit_A', 'RecieveHit', 'HitRecieve', 'HitReact'], death: ['Death_A', 'Death'], cast: ['Spellcast_Shoot', 'Shoot_OneHanded', 'Punch'],
};

/**
 * opts: height, show:[메시 이름 일부], hide:[...], tint, tintK, dark, rim, glow(눈 등), eyeGlow
 */
export function makeModel(key, opts = {}) {
  const src = SRC[key];
  const root = new THREE.Group();
  const inner = cloneFn(src.scene);
  // 소품 숨기기/보이기
  inner.traverse(o => {
    if (!o.isMesh) return;
    const nm = o.name || '';
    if (opts.hide && opts.hide.some(h => nm.includes(h))) o.visible = false;
    if (opts.only && !opts.only.some(h => nm.includes(h))) o.visible = false;
  });
  // 키 맞추기 (스키닝까지 반영한 실제 정점으로 잰다)
  inner.updateMatrixWorld(true);
  const box = new THREE.Box3(), v = new THREE.Vector3();
  inner.traverse(o => {
    if (!o.isMesh || !o.visible) return;
    if (o.isSkinnedMesh) o.skeleton.update();
    const n = o.geometry.attributes.position.count, step = Math.max(1, (n / 400) | 0);
    for (let i = 0; i < n; i += step) { o.getVertexPosition(i, v); v.applyMatrix4(o.matrixWorld); box.expandByPoint(v); }
  });
  const h = (box.max.y - Math.max(0, box.min.y)) || 2;
  const k = (opts.height ?? 2) / h;
  inner.scale.multiplyScalar(k);
  root.add(inner);

  const mats = [];
  inner.traverse(o => {
    if (!o.isMesh) return;
    o.frustumCulled = false;
    o.castShadow = true;
    const nm = o.name || '';
    const conv = (sm) => {
      const isEye = /Eyes/.test(nm); // KayKit 해골의 눈만 빛나게
      const m = grimMat(sm, isEye ? { ...opts, glow: opts.eyeGlow ?? 0xff4a1a, glowK: 1.6, dark: 1 } : opts);
      mats.push(m);
      return m;
    };
    o.material = Array.isArray(o.material) ? o.material.map(conv) : conv(o.material);
  });

  const mixer = new THREE.AnimationMixer(inner);
  const acts = {};
  for (const clip of src.animations) acts[clip.name.split('|').pop()] = mixer.clipAction(clip);
  let cur = null, lock = 0;
  const play = (name, once = false) => {
    const a = (ANIM[name] || [name]).map(n => acts[n]).find(Boolean);
    if (!a) return;
    if (!once && (a === cur || lock > 0)) return;
    if (once) {
      a.reset(); a.setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = name === 'death';
      lock = a.getClip().duration * 0.85;
    } else a.setLoop(THREE.LoopRepeat, Infinity);
    a.enabled = true;
    if (cur && cur !== a) a.crossFadeFrom(cur, 0.18, false);
    a.play();
    cur = a;
  };
  play(opts.anim || 'idle');
  root.userData.mixer = mixer;
  root.userData.play = play;
  root.userData.tickLock = (dt) => { if (lock > 0) lock -= dt; };
  root.userData.model = true;
  root.userData.pixelMat = flashHandle(mats);
  root.userData.grimMats = mats;
  LIVE.add(root);

  if (opts.shadow !== false) {
    const sh = new THREE.Mesh(new THREE.CircleGeometry((opts.height ?? 2) * 0.24, 20),
      new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.32, depthWrite: false }));
    sh.rotation.x = -Math.PI / 2; sh.position.y = 0.02;
    root.add(sh);
  }
  return root;
}

export function updateModelAnims(dt) {
  for (const r of LIVE) {
    if (!r.parent) continue;
    let vis = r.visible;
    for (let p = r.parent; vis && p; p = p.parent) if (!p.visible) vis = false;
    if (!vis) continue;
    r.userData.tickLock(dt);
    r.userData.mixer.update(dt);
  }
}
