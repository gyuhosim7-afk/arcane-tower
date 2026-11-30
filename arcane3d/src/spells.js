// 2D 원작(index.html)의 SPELL_DATA를 그대로 옮긴 마법 목록.
// 이름·마나·쿨타임·피해배수·속성·서클은 원작과 같고, 여기서는 3D 단위·비용 계산만 붙인다.
import { SPELL_RAW } from './spellraw.js';
import { ELEMENTS } from './data.js';

export const KIND_N = {
  bolt: '투사체', orb: '폭발구', cone: '근거리', strike: '지점 타격', nova: '주변 폭발',
  spikes: '일직선', chain: '연쇄', zone: '지속 지역', rain: '광역 낙하', wave: '파동',
  heal: '회복', shield: '방어', summon: '소환', meteor: '궁극', ult: '궁극',
};

// 2D 좌표(px, 480 폭) → 3D 월드 단위. 3D 방 지름 48칸이 2D 화면 폭과 같은 비율이 되게 잡았다.
export const PXS = 10;
const u = (v) => (v || 0) / PXS;

export const SPELLS = SPELL_RAW.map(r => {
  const [id, n, el, c, k, mp, cd, m, o, d] = r;
  return { id, n, el, c, k, mp, cd, m, o: o || {}, d };
});
export const SPELL_BY_ID = Object.fromEntries(SPELLS.map(s => [s.id, s]));
export const SPELL_BY_EL = {};
for (const s of SPELLS) (SPELL_BY_EL[s.el] = SPELL_BY_EL[s.el] || []).push(s);

// 슬롯에 넣을 수 있는 최대 개수 (2D CIRC_SLOTS와 같은 8칸)
export const SLOT_MAX = 8;
export const SLOT_KEYS = '12345678';

// 2D START — 속성별 시작 마법 (각성하면 이 마법서를 받는다)
export const START_SPELL = {
  fire: 'fire', water: 'aqua', ice: 'ice', wind: 'wind',
  earth: 'rock', thunder: 'lightning', holy: 'light', dark: 'heavy',
};
export const startSpellFor = (el) => START_SPELL[el] || 'arrow';

// ---------------------------------------------------------------- 비용 (2D와 같은 식)
export const craftCost = (sp) => ({
  gold: Math.round(50 * Math.pow(sp.c, 2.4)),
  ess: Math.round(2 * Math.pow(sp.c, 1.8)),
});
// 2D enhCost는 현재 레벨 기준. 3D는 인자로 lv를 받는다.
export const enhCost = (sp, lv) => {
  const L = Math.max(1, lv || 1);
  return { gold: Math.round(40 * Math.pow(L, 1.6) * (1 + sp.c * 0.5)), ess: 2 * L + sp.c * 2 };
};
// 4서클부터 낮은 서클 마법의 마나가 15% 준다
export const spellMpOf = (sp, circle) =>
  Math.round(sp.mp * ((circle || 1) >= 4 && sp.c < (circle || 1) ? 0.85 : 1));

// 2D canUse: 전직 마법은 그 직업만, 없으면 주 속성·각성 속성·9서클 전체
export function spellCanUse(sp, S) {
  if (!sp) return false;
  if (sp.o && sp.o.job) return S.job === sp.o.job;
  if (sp.el === 'none') return true;
  if (S.job) return sp.el === S.job;
  if ((S.circle || 1) >= 9) return true;
  return (S.aff || []).includes(sp.el);
}

// 2D grimList: 마법서 목록에 나오는 속성
export function spellTabElements(S) {
  const all = ELEMENTS.map(e => e.id);
  if (S.job) return ['none', S.job];
  if ((S.circle || 1) >= 9) return ['none', ...all];
  return ['none', ...(S.aff || [])];
}

// 서클 조건 — 전직 마법은 서클 대신 직업으로 판정
export function spellCircleOk(sp, S) {
  if (sp.o && sp.o.job) return S.job === sp.o.job;
  return (S.circle || 1) >= sp.c;
}

// 2D spellDmg = D.pow * m * (1 + 0.12*(lv-1)) * (주 속성 1.2배)
// 3D의 S.atk가 2D D.pow와 같은 역할이라 그대로 쓴다.
export function spellDmg(sp, lv, pow, mainEl) {
  const l = Math.max(1, lv || 1);
  const elMul = (!sp.el || sp.el === 'none') ? 1 : (sp.el === mainEl ? 1.2 : 1);
  return pow * sp.m * (1 + 0.12 * (l - 1)) * elMul;
}

// 2D 아이콘 대신 3D 스킬바가 쓰는 아이콘 종류 (속성 기준)
const EL_ICON = {
  fire: 'fire', water: 'ice', ice: 'ice', wind: 'bolt', earth: 'earth',
  thunder: 'bolt', holy: 'heal', dark: 'earth', none: 'staff',
};
export const spellIcon = (sp) => EL_ICON[sp.el] || 'staff';
export const EL_COLOR = Object.fromEntries(ELEMENTS.map(e => [e.id, e.color]));
export const EL_COLOR2 = {
  fire: '#ff7a2a', water: '#3f8fe8', ice: '#8ee0ff', wind: '#7ee0a6',
  earth: '#c89c62', thunder: '#ffe45a', holy: '#fff2b0', dark: '#c94cff', none: '#c9a6ff',
};
export const spellColor = (sp) => EL_COLOR2[sp.el] || EL_COLOR2.none;

// 2D 범위 수치를 3D 단위로
export const spellUnits = (o) => ({
  R: u(o.R), range: u(o.range), wd: u(o.wd), dist: u(o.dist),
  gap: u(o.gap), spd: u(o.spd),
});
