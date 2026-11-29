// Shared tuning, gear generation and theme data.
export const RARITY = [
  { n: '일반', c: '#c9c9d6', css: 'rar0', mult: 1.0 },
  { n: '고급', c: '#7ee787', css: 'rar1', mult: 1.55 },
  { n: '희귀', c: '#6fb6ff', css: 'rar2', mult: 2.15 },
  { n: '영웅', c: '#c79bff', css: 'rar3', mult: 2.95 },
  { n: '전설', c: '#ffc861', css: 'rar4', mult: 4.05 },
  { n: '신화', c: '#ff4a6a', css: 'rar5', mult: 7.26 },
];

// ---------------------------------------------------------------- 강화 (2D 원작과 같은 표)
export const MAX_UP = 15;
export const ENH_RATE = [1, .95, .9, .85, .8, .7, .6, .5, .42, .35, .28, .22, .16, .11, .07];
export const enhRate = (up) => ENH_RATE[up] || 0;
export const enhDrop = (up) => up >= 6;                 // +6부터 실패하면 한 단계 내려간다
export const destroyRate = (up) => up >= 10 ? Math.min(.6, .3 + (up - 10) * .06) : 0;
export const enhCost = (it) => Math.round(30 * Math.pow((it.up || 0) + 1, 1.7) * (1 + it.rarity * .6) * (1 + it.level / 20));
export const sellPrice = (it) => Math.round((6 + it.level * 3) * (it.rarity + 1) ** 2 * (1 + (it.up || 0) * .2));

// ---------------------------------------------------------------- 잠재능력 (윗잠·아랫잠)
export const POT_GRADES = ['레어', '에픽', '유니크', '레전드리'];
export const POT_COLORS = ['#75c9ff', '#b475ff', '#ffd45c', '#ff8f5e'];
export const POT_OPTIONS = [
  { k: 'pow', n: '마력', scale: 1, range: [.75, 1.25] },
  { k: 'crit', n: '치명타 확률', scale: .65, range: [.8, 1.2] },
  { k: 'critD', n: '치명타 피해', scale: .75, range: [.75, 1.25] },
  { k: 'pow', n: '마력', scale: 1, range: [.75, 1.25] },
  { k: 'basic', n: '기본 공격력', scale: .8, range: [.75, 1.25] },
  { k: 'hp', n: '최대 HP', scale: 1, range: [.75, 1.25] },
  { k: 'def', n: '방어력', scale: 1, range: [.65, 1.35] },
];
const POT_BASE = [2, 3.5, 5.5, 8], POT_LINE_SCALE = [1, .65, .4];
export const potGrade = (it) => Math.max(0, Math.min(3, (it.rarity | 0) - 2));
export function potBounds(op, grade, lower = false, line = 0) {
  const base = POT_BASE[Math.max(0, Math.min(3, grade | 0))] * (lower ? 1.03 : 1)
    * POT_LINE_SCALE[Math.max(0, Math.min(2, line | 0))] * (op.scale || 1);
  return op.range.map(f => Math.round(base * f * 10) / 10);
}
export function rollPotential(it, lower = false, grade = potGrade(it)) {
  const g = Math.max(0, Math.min(3, grade | 0));
  const lines = [];
  for (let i = 0; i < 3; i++) {
    const op = POT_OPTIONS[(Math.random() * POT_OPTIONS.length) | 0];
    const [min, max] = potBounds(op, g, lower, i);
    lines.push({ k: op.k, v: Math.round((min + Math.random() * (max - min)) * 10) / 10 });
  }
  return { g, lines };
}
export function ensurePotentials(it) {
  if (!it) return it;
  const ok = (p) => p && Number.isInteger(p.g) && p.g >= 0 && p.g < 4 && Array.isArray(p.lines)
    && p.lines.length === 3 && p.lines.every(l => l && POT_OPTIONS.some(o => o.k === l.k));
  if (!ok(it.pot)) it.pot = rollPotential(it, false);
  const g = potGrade(it);
  if (!ok(it.epot) || it.epot.g !== g) it.epot = rollPotential(it, true, g);
  return it;
}
// 잠재 옵션을 실제 스탯에 반영 — 마력은 공격력 %, HP는 최대 HP %, 나머지는 그대로
export const STAT_LABEL = { pow: '마력', crit: '치명타 확률', critD: '치명타 피해', basic: '기본 공격력', hp: '최대 HP', def: '방어력' };

export const SLOT_LABEL = { staff: '지팡이', robe: '로브', ring: '반지' };

export const GEAR_NAMES = {
  staff: ['수련생의 지팡이', '비전 지팡이', '서리결정 지팡이', '영혼불꽃 지팡이', '종말의 황금 지팡이', '별을 삼킨 지팡이'],
  robe: ['낡은 로브', '비단 로브', '마법사의 로브', '대마법사 로브', '별빛 로브', '심연의 로브'],
  ring: ['구리 반지', '은빛 반지', '수정 반지', '현자의 반지', '영원의 반지', '세계의 고리'],
};

export const THEMES = [
  // 마을과 같은 보라 계열을 기본으로, 층마다 강조색만 바꿔 같은 탑 안처럼 보이게 한다
  { name: '잊힌 지하묘지', bg: 0x0a0816, fog: 0x0a0816, floor: 0x2b2842, floor2: 0x242138, stone: 0x474173, accent: 0x9d7bff, flame: 0x9f7bff, hemi: 0x6a5aa8, dir: 0xcfc2ff },
  { name: '타오르는 심연', bg: 0x120a12, fog: 0x120a12, floor: 0x352a40, floor2: 0x2c2336, stone: 0x584074, accent: 0xd980ff, flame: 0xff8a5a, hemi: 0x8a5a90, dir: 0xffc9a0 },
  { name: '얼어붙은 성소', bg: 0x0a0d1c, fog: 0x0a0d1c, floor: 0x2a2f48, floor2: 0x23283d, stone: 0x435078, accent: 0x8fb0ff, flame: 0x9fd0ff, hemi: 0x6274b0, dir: 0xd6f4ff },
  { name: '폭풍의 첨탑', bg: 0x0b0a1c, fog: 0x0b0a1c, floor: 0x2d2d48, floor2: 0x25253d, stone: 0x4a4e80, accent: 0xc9a4ff, flame: 0xffe0a0, hemi: 0x6a72b8, dir: 0xe6ecff },
  { name: '대지의 성채', bg: 0x0c0b18, fog: 0x0c0b18, floor: 0x303048, floor2: 0x27273c, stone: 0x4d5470, accent: 0xa98cff, flame: 0xc8b0ff, hemi: 0x7078a8, dir: 0xeafad0 },
];

// 기본 5마법은 모든 마법사가 쓰는 공통 마법(core)이라 서클과 무관하게 쓸 수 있다
export const SKILLS = [
  { id: 'fire', name: '화염구', key: '1', cost: 16, cd: 3.2, color: '#ff8a3d', icon: 'fire', el: 'fire', core: true },
  { id: 'ice', name: '빙결 파동', key: '2', cost: 14, cd: 4.2, color: '#74d7ff', icon: 'ice', el: 'ice', core: true },
  { id: 'bolt', name: '연쇄 번개', key: '3', cost: 13, cd: 3.0, color: '#ffe36e', icon: 'bolt', el: 'thunder', core: true },
  { id: 'earth', name: '대지 가시', key: '4', cost: 18, cd: 5.0, color: '#a6d66a', icon: 'earth', el: 'earth', core: true },
  { id: 'heal', name: '생명의 빛', key: '5', cost: 24, cd: 11.0, color: '#8affc2', icon: 'heal', el: 'none', core: true },
];

// 2차 전직 — 각 직업의 전용 마법 3종 (원작의 10서클 마법 축약판)
export const JOB_SKILLS = {
  fire: [
    { id: 'jfNova', name: '플레임 노바', key: '6', cost: 42, cd: 9, color: '#ff7a2a', icon: 'fire', kind: 'nova', dmg: 3.4, radius: 5.5, pulses: 2 },
    { id: 'jfMeteor', name: '메테오 레인', key: '7', cost: 55, cd: 15, color: '#ff9a3c', icon: 'fire', kind: 'rain', dmg: 1.5, radius: 4.2, count: 9 },
    { id: 'jfPhoenix', name: '피닉스', key: '8', cost: 46, cd: 13, color: '#ffd24a', icon: 'fire', kind: 'beam', dmg: 5.2 },
  ],
  water: [
    { id: 'jwVortex', name: '소용돌이', key: '6', cost: 40, cd: 9, color: '#5aa6ff', icon: 'ice', kind: 'zone', dmg: 0.9, radius: 4.6, dur: 3 },
    { id: 'jwLance', name: '아쿠아 랜스', key: '7', cost: 36, cd: 7, color: '#8ee0ff', icon: 'ice', kind: 'fan', dmg: 2.4, count: 3 },
    { id: 'jwWrath', name: '대해의 분노', key: '8', cost: 52, cd: 14, color: '#2f92e8', icon: 'ice', kind: 'wave', dmg: 4.4 },
  ],
  ice: [
    { id: 'jiAge', name: '아이스 에이지', key: '6', cost: 48, cd: 13, color: '#c4f2ff', icon: 'ice', kind: 'nova', dmg: 3.8, radius: 6.4, freeze: 2.4 },
    { id: 'jiLance', name: '프로스트 랜스', key: '7', cost: 38, cd: 8, color: '#8ee0ff', icon: 'ice', kind: 'beam', dmg: 4.6, freeze: 1.5 },
    { id: 'jiStorm', name: '빙결 폭풍', key: '8', cost: 52, cd: 14, color: '#eef8ff', icon: 'ice', kind: 'rain', dmg: 1.3, radius: 5, count: 11, freeze: 1.2 },
  ],
  wind: [
    { id: 'jaCyclone', name: '하이퍼 사이클론', key: '6', cost: 42, cd: 10, color: '#7ee0a6', icon: 'bolt', kind: 'zone', dmg: 0.8, radius: 4.2, dur: 3.4 },
    { id: 'jaVacuum', name: '진공 참', key: '7', cost: 36, cd: 7, color: '#d8ffe6', icon: 'bolt', kind: 'fan', dmg: 2.2, count: 5, pierce: true },
    { id: 'jaSky', name: '천공의 칼날', key: '8', cost: 50, cd: 13, color: '#ffffff', icon: 'bolt', kind: 'wave', dmg: 4.6 },
  ],
  earth: [
    { id: 'jeGaia', name: '가이아의 분노', key: '6', cost: 46, cd: 12, color: '#d0a468', icon: 'earth', kind: 'nova', dmg: 4.0, radius: 6.0, stun: 1.6 },
    { id: 'jeWave', name: '대지 파동', key: '7', cost: 38, cd: 8, color: '#a6d66a', icon: 'earth', kind: 'fan', dmg: 2.6, count: 7, stun: 0.9 },
    { id: 'jeCollapse', name: '대지 붕괴', key: '8', cost: 54, cd: 15, color: '#8e6236', icon: 'earth', kind: 'nova', dmg: 5.2, radius: 8.4, stun: 1.2 },
  ],
  thunder: [
    { id: 'jtStorm', name: '썬더 스톰', key: '6', cost: 44, cd: 10, color: '#fff38a', icon: 'bolt', kind: 'rain', dmg: 1.4, radius: 4.8, count: 10 },
    { id: 'jtPlasma', name: '플라즈마 체인', key: '7', cost: 38, cd: 8, color: '#7fd2ff', icon: 'bolt', kind: 'chain', dmg: 3.0, jumps: 6 },
    { id: 'jtJudge', name: '천벌', key: '8', cost: 50, cd: 13, color: '#ffffff', icon: 'bolt', kind: 'strike', dmg: 7.5, radius: 3.4, stun: 1.4 },
  ],
  holy: [
    { id: 'jhCross', name: '세인트 크로스', key: '6', cost: 44, cd: 11, color: '#fff2b0', icon: 'heal', kind: 'nova', dmg: 3.2, radius: 5.8, heal: 0.12 },
    { id: 'jhLance', name: '홀리 랜스', key: '7', cost: 36, cd: 7, color: '#ffd04a', icon: 'heal', kind: 'fan', dmg: 2.8, count: 3, pierce: true },
    { id: 'jhHeaven', name: '천상의 빛', key: '8', cost: 52, cd: 14, color: '#ffffff', icon: 'heal', kind: 'rain', dmg: 1.6, radius: 5.2, count: 10, heal: 0.05 },
  ],
  dark: [
    { id: 'jdHole', name: '블랙홀', key: '6', cost: 48, cd: 13, color: '#c94cff', icon: 'earth', kind: 'zone', dmg: 1.1, radius: 4.8, dur: 2.6, pull: true },
    { id: 'jdSoul', name: '소울 이터', key: '7', cost: 38, cd: 8, color: '#7a26c8', icon: 'bolt', kind: 'fan', dmg: 2.3, count: 4, drain: 0.25 },
    { id: 'jdScythe', name: '종말의 낫', key: '8', cost: 52, cd: 14, color: '#f2c8ff', icon: 'bolt', kind: 'wave', dmg: 4.8, drain: 0.15 },
  ],
};

export const JOB_INFO = {
  fire:    { name: '불꽃 대마법사', el: 'fire',    desc: '화상 폭발 · 광역 폭파' },
  water:   { name: '해일 대현자',   el: 'water',   desc: '물의 창 · 감속' },
  ice:     { name: '빙결 군주',     el: 'ice',     desc: '빙결 · 얼어붙은 적 추가 피해' },
  wind:    { name: '폭풍 검성',     el: 'wind',    desc: '관통 칼날 · 강한 넉백' },
  earth:   { name: '대지 수호자',   el: 'earth',   desc: '기절 · 방어 강화' },
  thunder: { name: '천벌 집행자',   el: 'thunder', desc: '감전 연쇄 · 3타 폭발' },
  holy:    { name: '성광 대사제',   el: 'holy',    desc: '회복 · 언데드 특효' },
  dark:    { name: '심연 지배자',   el: 'dark',    desc: '흡혈 · 약화' },
};
export const JOB_LEVEL = 10; // 2차 전직 해금 레벨

// 2D와 같은 8속성. 주 속성 피해 +20%, 4·7서클에서 하나씩 추가 해금
export const ELEMENTS = [
  { id: 'fire',    name: '불',   color: '#ff8a3d', desc: '불꽃 폭발과 화상' },
  { id: 'water',   name: '물',   color: '#5aa6ff', desc: '물의 창과 감속' },
  { id: 'ice',     name: '얼음', color: '#a2c6ff', desc: '빙결과 관통' },
  { id: 'wind',    name: '바람', color: '#6ccf98', desc: '관통 칼날과 넉백' },
  { id: 'earth',   name: '대지', color: '#c89c62', desc: '기절과 방어' },
  { id: 'thunder', name: '번개', color: '#ffe45a', desc: '연쇄 감전' },
  { id: 'holy',    name: '신성', color: '#f2ecdc', desc: '회복과 정화' },
  { id: 'dark',    name: '암흑', color: '#d070ff', desc: '흡혈과 약화' },
];
export const ELEMENT_BY_ID = Object.fromEntries(ELEMENTS.map(e => [e.id, e]));
// 서클별로 다룰 수 있는 속성 개수 (2D: 1서클 1개 → 4서클 2개 → 7서클 3개 → 9서클 전부)
export const elementSlots = (circle) => (circle >= 9 ? 8 : circle >= 7 ? 3 : circle >= 4 ? 2 : 1);

// ---------------------------------------------------------------- 9서클 (2D 원작과 같은 수치)
export const CIRC_LVL = [0, 0, 10, 20, 32, 45, 58, 70, 82, 95];
// 서클 승급에 필요한 수련치. 수련치는 마법에 쓴 마나만큼 쌓인다.
export const CIRC_MAST = [0, 0, 1200, 3500, 12000, 22000, 40000, 65000, 100000, 160000];
export const CIRC_TITLE = ['', '입문 마법사', '견습 마법사', '마법사', '상급 마법사', '마도사',
  '상급 마도사', '대마법사', '대마도사', '초월자'];
export const CIRC_SLOTS = [0, 2, 3, 4, 5, 6, 6, 7, 8, 8];
// 승급마다 고정으로 붙는 패시브
export const CIRC_PASS = {
  4: ['심플 매직스펠', '낮은 서클 마법의 마나 -15%'],
  7: ['트랜센던스 바디', '최대 생명력 +30%'],
  8: ['하모니 오브 마나', '마나 재생 2배'],
  9: ['언령', '모든 속성 사용 · 쿨타임 -15%'],
};
// 새 속성을 깨우는 서클
export const CIRC_AWAKE = new Set([4, 7]);
// 서클당 마법 피해 +12%, 최대 마나 +25
export const circleDmgMul = (c) => 1 + (Math.max(1, c) - 1) * 0.12;
export const circleMpBonus = (c) => (Math.max(1, c) - 1) * 25;

export const POTIONS = [
  { id: 'hp',  name: '생명 물약', heal: 45, cost: 40, color: '#ff7b7b' },
  { id: 'mp',  name: '마나 물약', mana: 40, cost: 35, color: '#7cc4ff' },
  { id: 'full',name: '대형 물약', heal: 999, mana: 999, cost: 160, color: '#ffd36e' },
];

export const ENEMY_DEFS = {
  slime: { name: '점액 슬라임', hp: 30, dmg: 8, speed: 2.1, xp: 7, gold: 4, color: 0x63d68a, contact: true, radius: 0.8 },
  skeleton: { name: '해골 궁수', hp: 44, dmg: 9, speed: 2.4, xp: 11, gold: 7, color: 0xd8d2bd, ranged: true, radius: 0.7 },
  bat: { name: '동굴 박쥐', hp: 22, dmg: 6, speed: 4.0, xp: 6, gold: 3, color: 0x9b6bd6, contact: true, radius: 0.55 },
  wraith: { name: '망령', hp: 62, dmg: 12, speed: 2.8, xp: 16, gold: 10, color: 0x6fe6d8, contact: true, radius: 0.75 },
};

export const BOSS_NAMES = ['뼈의 수호자', '불꽃 군주', '서리의 대공', '폭풍의 군주', '대지의 거신'];

// ---------------------------------------------------------------- 지하 던전 (2D UNDERDEEP_ROOMS 그대로)
export const DEEP_MAX = 20;
export const DEEP_REWARD = { goldBase: 15000, goldPer: 6500, essBase: 20, essPer: 5, oreBase: 12, orePer: 3 };
export const DEEP_TRADE_ROOM = 10; // 제10실 정복 시 교역 마을 개방
export const UNIQUE_RATE = 0.02;   // 레이드 보스 유니크 확률

// 지하 전용 적 — 2D MON 수치를 3D 속도·반경 단위로 옮겼다 (hp·dmg·xp는 2D 그대로)
export const DEEP_ENEMY_DEFS = {
  riftfang: {
    name: '균열 사냥개', hp: 260, dmg: 34, speed: 5.6, xp: 120, gold: 22,
    color: 0xff7ad9, radius: 0.85, rush: true,
  },
  abyssalArcanist: {
    name: '심연술사', hp: 210, dmg: 38, speed: 2.2, xp: 130, gold: 24,
    color: 0xa45cf0, radius: 0.8, ranged: true, volley: 3,
  },
  obsidianGuard: {
    name: '흑요석 파수꾼', hp: 520, dmg: 46, speed: 1.7, xp: 190, gold: 34,
    color: 0xff5a7a, radius: 1.1, slam: true,
  },
};

// 바알급 정예 · 레이드 보스 (2D raidElite / raidBoss)
// 2D RAID_DB — 지하 레이드 보스·정예에게 맞으면 보스마다 다른 디버프가 걸린다
export const RAID_DB = {
  dreadMarshal: [['bleed', 4, .4]],
  voidTyrant: [['blind', 2, .25], ['curse', 4, .3]],
  underdeepGatekeeper: [['bleed', 3, .3]],
  underdeepCore: [['burn', 4, .4], ['curse', 5, .3]],
  underdeepLord: [['silence', 1.5, .2], ['poison', 5, .4], ['blind', 2, .15]],
  underdeepOrigin: [['curse', 5, .35], ['bleed', 4, .35], ['silence', 1.2, .15], ['blind', 2, .15]],
};

// 2D DB — 디버프 이름·색·지속 피해 비율
export const DEBUFFS = {
  poison: { n: '중독', c: '#7ae05a', dot: .03 },
  burn: { n: '화상', c: '#ff7a2a', dot: .04 },
  bleed: { n: '출혈', c: '#e5484d', dot: .025 },
  silence: { n: '침묵', c: '#c8a0ff' },
  curse: { n: '저주', c: '#a03ac8' },
  blind: { n: '실명', c: '#5a5a6a' },
  freeze: { n: '빙결', c: '#9ae0ff' },
};

export const DEEP_BOSS_DEFS = {
  dreadMarshal:    { name: '심연의 집행자', hp: 1300,   dmg: 104, xp: 1800,  raidElite: true, tier: 0 },
  voidTyrant:      { name: '공허의 폭군',   hp: 1300,   dmg: 104, xp: 2200,  raidElite: true, tier: 1 },
  underdeepGatekeeper: { name: '지하 봉인 수문장', hp: 1450, dmg: 88,  xp: 4200,  raidBoss: true, tier: 2 },
  underdeepCore:   { name: '무저갱의 심장', hp: 1900,   dmg: 105, xp: 12000, raidBoss: true, tier: 3 },
  underdeepLord:   { name: '망각의 군주',   hp: 2100,   dmg: 112, xp: 20000, raidBoss: true, tier: 4 },
  underdeepOrigin: { name: '심연의 근원',   hp: 2600,   dmg: 122, xp: 40000, raidBoss: true, tier: 0 },
};

// 2D UNDERDEEP_ROOMS 20개 — 이름·pool·elite·boss 그대로
export const UNDERDEEP_ROOMS = [
  { n: '무광의 회랑', pool: ['riftfang', 'riftfang', 'abyssalArcanist', 'obsidianGuard'] },
  { n: '부식된 정수관', pool: ['abyssalArcanist', 'obsidianGuard', 'riftfang', 'abyssalArcanist'] },
  { n: '망각의 감옥', pool: ['riftfang', 'abyssalArcanist', 'obsidianGuard'], elite: 'dreadMarshal' },
  { n: '검은 장례길', pool: ['obsidianGuard', 'riftfang', 'abyssalArcanist', 'obsidianGuard'] },
  { n: '첫 번째 봉인실', pool: [], boss: 'underdeepGatekeeper' },
  { n: '침식된 회랑', pool: ['abyssalArcanist', 'riftfang', 'obsidianGuard', 'riftfang'] },
  { n: '공허의 사냥터', pool: ['riftfang', 'obsidianGuard', 'abyssalArcanist'], elite: 'voidTyrant' },
  { n: '마력 저장고', pool: ['abyssalArcanist', 'obsidianGuard', 'riftfang', 'abyssalArcanist'] },
  { n: '균열의 심연', pool: ['obsidianGuard', 'riftfang', 'abyssalArcanist', 'obsidianGuard'] },
  { n: '무저갱 핵심부', pool: [], boss: 'underdeepCore' },
  { n: '뒤틀린 심층', pool: ['riftfang', 'abyssalArcanist', 'obsidianGuard', 'riftfang'] },
  { n: '메아리 동굴', pool: ['abyssalArcanist', 'obsidianGuard', 'abyssalArcanist', 'riftfang'] },
  { n: '집행자의 처소', pool: ['obsidianGuard', 'riftfang', 'abyssalArcanist'], elite: 'dreadMarshal' },
  { n: '잊힌 제단', pool: ['riftfang', 'obsidianGuard', 'abyssalArcanist', 'obsidianGuard'] },
  { n: '망각의 왕좌', pool: [], boss: 'underdeepLord' },
  { n: '부서진 차원', pool: ['abyssalArcanist', 'riftfang', 'obsidianGuard', 'abyssalArcanist'] },
  { n: '폭군의 영역', pool: ['riftfang', 'obsidianGuard', 'abyssalArcanist'], elite: 'voidTyrant' },
  { n: '근원의 통로', pool: ['obsidianGuard', 'abyssalArcanist', 'riftfang', 'obsidianGuard'] },
  { n: '끝없는 낙하', pool: ['riftfang', 'abyssalArcanist', 'obsidianGuard', 'riftfang'] },
  { n: '심연의 근원', pool: [], boss: 'underdeepOrigin' },
];

// 2D에서 방별 웨이브 수 = min(14, 4 + ceil(room*0.7))
export const deepWaveCount = (room) => Math.min(14, 4 + Math.ceil(room * 0.7));
// 2D deepMul: 11실부터 방마다 강해진다
export const deepMul = (room, k) => 1 + Math.max(0, (room || 1) - 10) * k;

export function xpToNext(level) {
  return Math.floor(28 * Math.pow(1.26, level - 1)) + level * 6;
}

let itemId = 1;
export function makeItem(floor, rarity, slot) {
  const mult = RARITY[rarity].mult;
  const power = (1 + (floor - 1) * 0.32) * mult;
  const item = { id: itemId++, slot, rarity, level: floor, up: 0, key: 'r' + rarity };
  if (slot === 'staff') {
    item.atk = Math.round(3 * power + 1);
    item.crit = Math.round(rarity * 1.4 * 10) / 10;
    item.mp = Math.round(power);
  } else if (slot === 'robe') {
    item.hp = Math.round(14 * power + 6);
    item.mp = Math.round(6 * power + 2);
    item.atk = Math.floor(rarity * 0.8);
  } else {
    item.atk = Math.round(1.6 * power);
    item.crit = Math.round((1.2 + rarity * 1.1) * 10) / 10;
    item.mp = Math.round(3 * power + 2);
    item.hp = Math.round(4 * power);
  }
  item.name = GEAR_NAMES[slot][rarity] || GEAR_NAMES[slot][4];
  ensurePotentials(item);
  return item;
}

export function rollRarity(floor, luck = 0) {
  const r = Math.random() * 100 - luck - floor * 0.45;
  if (r < 1.6) return 4;
  if (r < 7) return 3;
  if (r < 20) return 2;
  if (r < 46) return 1;
  return 0;
}

// 보스 상자에서만 나오는 신화 등급 (2D: 보스 보물상자 1%)
export const MYTH_RATE = 0.01;

export function rollSlot() {
  const r = Math.random();
  return r < 0.4 ? 'staff' : r < 0.72 ? 'robe' : 'ring';
}

// 속성별 시작 마법 이름 (2D 원작의 START 표와 같은 대응)
export const START_SKILL = {
  fire: '화염구', water: '물의 창', ice: '빙결 파동', wind: '바람 칼날',
  earth: '대지 가시', thunder: '연쇄 번개', holy: '성광', dark: '암흑구',
};

export const ICON_PATHS = {
  staff: '<path d="M9 21V9" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><path d="M9 10a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z" stroke="currentColor" stroke-width="1.5"/><path d="M6.5 5.5 9 3l2.5 2.5" stroke="currentColor" stroke-width="1.3" fill="none"/><circle cx="9" cy="7" r="1" fill="currentColor"/>',
  robe: '<path d="M8 3.5 5 6l1.5 3.2L5 21h8L11.5 9.2 13 6 10 3.5a2.2 2.2 0 0 1-2 0Z" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/><path d="M8 4.4V9" stroke="currentColor" stroke-width="1.2"/>',
  ring: '<circle cx="9" cy="12" r="4.6" stroke="currentColor" stroke-width="1.7"/><path d="m9 7.4 1.6-2.6h-3.2L9 7.4Z" fill="currentColor" opacity=".85"/>',
};
