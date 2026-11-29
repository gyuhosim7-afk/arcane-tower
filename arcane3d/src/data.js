// Shared tuning, gear generation and theme data.
export const RARITY = [
  { n: '일반', c: '#c9c9d6', css: 'rar0', mult: 1.0 },
  { n: '고급', c: '#7ee787', css: 'rar1', mult: 1.55 },
  { n: '희귀', c: '#6fb6ff', css: 'rar2', mult: 2.15 },
  { n: '영웅', c: '#c79bff', css: 'rar3', mult: 2.95 },
  { n: '전설', c: '#ffc861', css: 'rar4', mult: 4.05 },
];

export const SLOT_LABEL = { staff: '지팡이', robe: '로브', ring: '반지' };

export const GEAR_NAMES = {
  staff: ['수련생의 지팡이', '비전 지팡이', '서리결정 지팡이', '영혼불꽃 지팡이', '종말의 황금 지팡이'],
  robe: ['낡은 로브', '비단 로브', '마법사의 로브', '대마법사 로브', '별빛 로브'],
  ring: ['구리 반지', '은빛 반지', '수정 반지', '현자의 반지', '영원의 반지'],
};

export const THEMES = [
  // 마을과 같은 보라 계열을 기본으로, 층마다 강조색만 바꿔 같은 탑 안처럼 보이게 한다
  { name: '잊힌 지하묘지', bg: 0x0a0816, fog: 0x0a0816, floor: 0x2b2842, floor2: 0x242138, stone: 0x474173, accent: 0x9d7bff, flame: 0x9f7bff, hemi: 0x6a5aa8, dir: 0xcfc2ff },
  { name: '타오르는 심연', bg: 0x120a12, fog: 0x120a12, floor: 0x352a40, floor2: 0x2c2336, stone: 0x584074, accent: 0xd980ff, flame: 0xff8a5a, hemi: 0x8a5a90, dir: 0xffc9a0 },
  { name: '얼어붙은 성소', bg: 0x0a0d1c, fog: 0x0a0d1c, floor: 0x2a2f48, floor2: 0x23283d, stone: 0x435078, accent: 0x8fb0ff, flame: 0x9fd0ff, hemi: 0x6274b0, dir: 0xd6f4ff },
  { name: '폭풍의 첨탑', bg: 0x0b0a1c, fog: 0x0b0a1c, floor: 0x2d2d48, floor2: 0x25253d, stone: 0x4a4e80, accent: 0xc9a4ff, flame: 0xffe0a0, hemi: 0x6a72b8, dir: 0xe6ecff },
  { name: '대지의 성채', bg: 0x0c0b18, fog: 0x0c0b18, floor: 0x303048, floor2: 0x27273c, stone: 0x4d5470, accent: 0xa98cff, flame: 0xc8b0ff, hemi: 0x7078a8, dir: 0xeafad0 },
];

export const SKILLS = [
  { id: 'fire', name: '화염구', key: '1', cost: 16, cd: 3.2, color: '#ff8a3d', icon: 'fire' },
  { id: 'ice', name: '빙결 파동', key: '2', cost: 14, cd: 4.2, color: '#74d7ff', icon: 'ice' },
  { id: 'bolt', name: '연쇄 번개', key: '3', cost: 13, cd: 3.0, color: '#ffe36e', icon: 'bolt' },
  { id: 'earth', name: '대지 가시', key: '4', cost: 18, cd: 5.0, color: '#a6d66a', icon: 'earth' },
  { id: 'heal', name: '생명의 빛', key: '5', cost: 24, cd: 11.0, color: '#8affc2', icon: 'heal' },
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

export function xpToNext(level) {
  return Math.floor(28 * Math.pow(1.26, level - 1)) + level * 6;
}

let itemId = 1;
export function makeItem(floor, rarity, slot) {
  const mult = RARITY[rarity].mult;
  const power = (1 + (floor - 1) * 0.32) * mult;
  const item = { id: itemId++, slot, rarity, level: floor, key: 'r' + rarity };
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
  item.name = GEAR_NAMES[slot][rarity];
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

export function rollSlot() {
  const r = Math.random();
  return r < 0.4 ? 'staff' : r < 0.72 ? 'robe' : 'ring';
}

export const ICON_PATHS = {
  staff: '<path d="M9 21V9" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><path d="M9 10a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z" stroke="currentColor" stroke-width="1.5"/><path d="M6.5 5.5 9 3l2.5 2.5" stroke="currentColor" stroke-width="1.3" fill="none"/><circle cx="9" cy="7" r="1" fill="currentColor"/>',
  robe: '<path d="M8 3.5 5 6l1.5 3.2L5 21h8L11.5 9.2 13 6 10 3.5a2.2 2.2 0 0 1-2 0Z" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/><path d="M8 4.4V9" stroke="currentColor" stroke-width="1.2"/>',
  ring: '<circle cx="9" cy="12" r="4.6" stroke="currentColor" stroke-width="1.7"/><path d="m9 7.4 1.6-2.6h-3.2L9 7.4Z" fill="currentColor" opacity=".85"/>',
};
