// 계정·서버 저장. 2D(루트 index.html)가 쓰는 것과 같은 Cloudflare Worker API를 그대로 재사용한다.
// 3D 상태(S)를 2D 저장 형식으로 변환해 올리고, 서버 검사(레벨·골드·아이템)를 통과하게 맞춘다.
import { ensurePotentials } from './data.js';
export const API_URL = 'https://arcane-tower-town.arcanetower.workers.dev/api/';
export const AUTH_KEY = 'arcane3d.auth';
const CHAR_KEY = 'arcane3d.charid';

// ---------------------------------------------------------------- 인증 상태
export const Session = { auth: null, hasChar: false, offline: false };

export function loadStoredAuth() {
  try {
    const a = JSON.parse(localStorage.getItem(AUTH_KEY) || 'null');
    if (a && a.token) Session.auth = a;
  } catch {}
  return Session.auth;
}

function storeAuth(a) {
  Session.auth = a;
  try { localStorage.setItem(AUTH_KEY, JSON.stringify(a)); } catch {}
}

export function clearAuth() {
  Session.auth = null;
  Session.hasChar = false;
  try { localStorage.removeItem(AUTH_KEY); } catch {}
}

export const loggedIn = () => !!(Session.auth && Session.auth.token);

// 2D와 같은 규칙: 닉네임 2~12자(한글·영문·숫자·_), 비밀번호 8자 이상 영문+숫자
export const NICK_RE = /^[가-힣a-zA-Z0-9_]{2,12}$/;
export const pwOk = (p) => p.length >= 8 && /[a-zA-Z]/.test(p) && /[0-9]/.test(p);

// ---------------------------------------------------------------- API
export function api(path, body = {}) {
  const payload = Object.assign({ token: Session.auth && Session.auth.token }, body);
  const body2 = JSON.stringify(payload);
  return fetch(API_URL + path, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: body2,
    // 창을 닫는 순간에도 저장 요청이 끝까지 가도록 (브라우저 한도 64KB 안일 때만)
    keepalive: (path === 'save' || path === 'save3d') && body2.length < 60000,
  })
    .then((r) => r.json())
    .catch(() => ({ err: 'net' }));
}

export async function login(nick, pw) {
  const u = String(nick || '').trim().normalize('NFC');
  if (!NICK_RE.test(u)) return { err: '닉네임은 한글·영문·숫자·_ 2~12글자예요' };
  if (!pw) return { err: '비밀번호를 입력해 주세요' };
  const r = await api('login', { u, p: pw });
  if (!r.ok) return r;
  storeAuth({ u: r.u, name: r.name || r.u, token: r.token, dev: !!r.dev });
  const r3 = await api('load3d', {});
  const s3 = (r3 && r3.save) || null;
  Session.hasChar = !!s3;
  Session.offline = false;
  return { ...r, save: s3 };
}

export async function register(nick, pw) {
  const u = String(nick || '').trim().normalize('NFC');
  if (!NICK_RE.test(u)) return { err: '닉네임은 한글·영문·숫자·_ 2~12글자예요' };
  if (!pwOk(pw)) return { err: '비밀번호는 8글자 이상, 영문과 숫자를 섞어 주세요' };
  const r = await api('register', { u, p: pw });
  if (!r.ok) return r;
  storeAuth({ u: r.u, name: r.name || r.u, token: r.token, dev: !!r.dev });
  const r3 = await api('load3d', {});
  const s3 = (r3 && r3.save) || null;
  Session.hasChar = !!s3;
  Session.offline = false;
  return { ...r, save: s3 };
}

export async function reload() {
  if (!loggedIn()) return { err: 'session' };
  const r = await api('load3d', {});
  if (r.err === 'session') clearAuth();
  else if (r.ok) {
    if (r.name && Session.auth) storeAuth({ ...Session.auth, name: r.name, dev: !!r.dev });
    Session.hasChar = !!r.save;
  }
  return r;
}

export async function logout() {
  if (loggedIn()) api('logout', {});
  clearAuth();
}

// ---------------------------------------------------------------- 캐릭터 id
// 한 계정에 캐릭터 1개. 서버가 같은 캐릭터를 두 계정에 복사하지 못하게 pid로 막는다.
export function charId() {
  const auth = Session.auth;
  if (!auth) return null;
  let base = '';
  try { base = localStorage.getItem(CHAR_KEY) || ''; } catch {}
  if (!base) {
    base = 'a3d_' + auth.u + '_' + Math.random().toString(36).slice(2, 8);
    try { localStorage.setItem(CHAR_KEY, base); } catch {}
  }
  return base;
}

// ---------------------------------------------------------------- 변환: 3D ↔ 서버(2D) 형식
// 서버는 아이템을 {slot, r(등급), il(아이템 레벨), up(강화), v, id, a{수치}} 모양으로 받는다.
const SLOT_OK = new Set(['staff', 'robe', 'ring', 'shoes']);

export function itemToServer(it) {
  if (!it || !SLOT_OK.has(it.slot)) return null;
  const r = Math.max(0, Math.min(6, it.rarity | 0));
  // 서버는 일반 아이템을 최대 전설(4)까지만 허용한다. 파괴 방지용으로 5는 내보내지 않고,
  // 신화 아이템은 신화 전용 필드(my)가 있을 때만 5로 넘긴다.
  const out = {
    slot: it.slot,
    r: it.my ? r : Math.min(4, r),
    il: Math.max(1, Math.min(200, it.level | 0)),
    up: it.my ? 0 : Math.max(0, Math.min(15, it.up || 0)), // 서버 규칙: 신화·유니크는 강화 0
    v: 0,
    id: it.id,
    a: {
      atk: Math.round(it.atk || 0),
      hp: Math.round(it.hp || 0),
      mp: Math.round(it.mp || 0),
      crit: Math.round((it.crit || 0) * 10) / 10,
    },
    n: it.name || '',
    lv: Math.max(1, Math.min(200, (it.level || 1) | 0)),
  };
  if (it.my) out.my = it.my;                       // 신화 전용 아이템 표식
  if (it.pot) out.pot = it.pot;                    // 윗잠
  if (it.epot) out.epot = it.epot;                 // 아랫잠
  return out;
}

export function itemFromServer(it) {
  if (!it || !SLOT_OK.has(it.slot)) return null;
  const a = it.a || {};
  const item = {
    id: it.id,
    slot: it.slot,
    rarity: Math.max(0, Math.min(5, it.r | 0)),
    level: Math.max(1, Math.min(200, it.il | 0)),
    up: it.up || 0,
    atk: a.atk || 0,
    hp: a.hp || 0,
    mp: a.mp || 0,
    crit: a.crit || 0,
    name: it.n || '',
    pot: it.pot || null,
    epot: it.epot || null,
  };
  if (it.my) item.my = it.my;
  return item;
}

// 3D 상태 → 서버 저장. 2D와 같은 필드 이름을 써야 서버 검사(checkSave)를 통과한다.
// 3D가 모르는 2D 전용 필드(퀘스트·도감 등)는 지우지 않고 그대로 넘긴다.
let lastSave = null;

export function buildSave(S) {
  const eq = {};
  for (const k of ['staff', 'robe', 'ring', 'shoes']) {
    eq[k] = S.equip && S.equip[k] ? itemToServer(S.equip[k]) : null;
  }
  const inv = (S.inventory || []).map(itemToServer).filter(Boolean).slice(0, 32);
  const base = lastSave ? JSON.parse(JSON.stringify(lastSave)) : {};
  return Object.assign(base, {
    pid: charId(),
    nick: (Session.auth && Session.auth.name) || '마법사',
    title: base.title || '',
    lvl: Math.max(1, Math.min(200, Math.floor(S.level || 1))),
    xp: Math.max(0, Math.floor(S.xp || 0)),
    gold: Math.max(0, Math.floor(S.gold || 0)),
    ess: Math.max(0, Math.floor(S.ess || 0)),
    ore: Math.max(0, Math.floor(S.ore || 0)),
    circle: Math.max(1, Math.min(9, S.circle || 1)),
    mast: Math.max(0, Math.floor(S.mast || 0)),
    pts: Math.max(0, S.statPoints || 0),
    st: {
      int: Math.max(0, (S.spent && S.spent.atk) || 0),
      vit: Math.max(0, (S.spent && S.spent.hp) || 0),
      crit: Math.max(0, (S.spent && S.spent.crit) || 0),
      wis: 0,
    },
    aff: (S.aff && S.aff.length ? S.aff : ['ice']).slice(0, 8),
    affPend: 0,
    grim: S.grim || { arrow: 1 },
    slots: (S.slots && S.slots.length ? S.slots : []).slice(0, 8),
    eq,
    inv,
    hpPot: Math.max(0, (S.potions && S.potions.hp) || 0),
    mpPot: Math.max(0, (S.potions && S.potions.mp) || 0),
    prot: Math.max(0, Math.floor(S.prot || 0)),
    potScroll: Math.max(0, Math.floor(S.potScroll || 0)),
    epotScroll: Math.max(0, Math.floor(S.epotScroll || 0)),
    statReset: Math.max(0, Math.floor(S.statReset || 0)),
    maxFloor: Math.max(base.maxFloor || 0, Math.min(100, Math.floor(S.deepest || 0))),
    underdeepBestRoom: Math.max(base.underdeepBestRoom || 0, Math.min(20, Math.floor(S.underdeepBestRoom || 0))),
    rebirth: base.rebirth || 0,
    shoesUnlocked: !!base.shoesUnlocked,
    quests: base.quests || [],
    codex: base.codex || {},
    scan: base.scan !== false,
    mute: base.mute === true,
    uid: Math.max(1, (base.uid || 1) | 0),
    adv2Offer: base.adv2Offer || [],
    adv2Entered: !!base.adv2Entered,
    adv2Pick: base.adv2Pick || null,
    game: base.game || 'arcane3d',
  });
}

// 서버 저장 → 3D 상태에 반영
export function applySave(save, S) {
  if (!save) return false;
  lastSave = JSON.parse(JSON.stringify(save));
  // 2D에서 만든 캐릭터라면 그 pid를 그대로 이어받아 같은 캐릭터로 취급한다
  // (서버는 pid가 바뀌면 "캐릭터" 오류로 저장을 거부한다)
  if (save.pid) { try { localStorage.setItem(CHAR_KEY, String(save.pid)); } catch {} }
  S.level = Math.max(1, Math.min(200, save.lvl | 0 || 1));
  S.xp = Math.max(0, save.xp || 0);
  S.gold = Math.max(0, save.gold || 0);
  S.circle = Math.max(1, Math.min(9, save.circle || 1));
  S.mast = Math.max(0, save.mast || 0);
  S.aff = Array.isArray(save.aff) && save.aff.length ? save.aff.slice() : ['ice'];
  const st = save.st || {};
  S.statPoints = Math.max(0, save.pts || 0);
  S.spent = { atk: st.int || 0, hp: st.vit || 0, crit: st.crit || 0 };
  S.grim = save.grim || { arrow: 1 };
  S.slots = Array.isArray(save.slots) ? save.slots.slice() : [];
  S.potions = { hp: save.hpPot || 0, mp: save.mpPot || 0, full: 0 };
  S.ess = Math.max(0, save.ess || 0);
  S.ore = Math.max(0, save.ore || 0);
  S.potScroll = Math.max(0, save.potScroll || 0);
  S.epotScroll = Math.max(0, save.epotScroll || 0);
  S.statReset = Math.max(0, save.statReset || 0);
  S.prot = Math.max(0, save.prot || 0);
  S.deepest = Math.max(1, save.maxFloor || 1);
  S.underdeepBestRoom = Math.max(0, Math.min(20, save.underdeepBestRoom || 0));
  S.equip = { staff: null, robe: null, ring: null };
  const eq = save.eq || {};
  for (const k of ['staff', 'robe', 'ring']) S.equip[k] = itemFromServer(eq[k]);
  S.inventory = (save.inv || []).map(itemFromServer).filter(Boolean);
  // 예전 저장에 잠재가 없으면 새로 굴려 준다
  for (const it of S.inventory.concat(Object.values(S.equip).filter(Boolean))) ensurePotentials(it);
  S.xpNext = Math.max(1, S.xpNext || 1);
  return true;
}

// ---------------------------------------------------------------- 저장 올리기
const CLOUD = { dirty: false, busy: false, dead: false, fail: 0 };
export const cloud = CLOUD;

export function markDirty() { CLOUD.dirty = true; }
export const isDead = () => CLOUD.dead;
export function revive() { CLOUD.dead = false; CLOUD.fail = 0; }

export async function pushSave(S, force = false) {
  if (!loggedIn() || CLOUD.dead || CLOUD.busy) return null;
  if (!Session.hasChar && !force) return null;
  if (!CLOUD.dirty && !force) return null;
  CLOUD.busy = true;
  CLOUD.dirty = false;
  const r = await api('save3d', { save: buildSave(S) });
  CLOUD.busy = false;
  if (r.ok) { CLOUD.fail = 0; Session.hasChar = true; return r; }
  CLOUD.dirty = true;
  if (r.err === 'session') { CLOUD.dead = true; clearAuth(); }
  else if (r.err === 'bad') { CLOUD.lastWhy = r.why || '비정상 데이터'; CLOUD.badAt = Date.now(); }
  else CLOUD.fail++;
  return r;
}
