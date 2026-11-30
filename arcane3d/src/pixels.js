// 픽셀 아트 원본 — 2D 아케인 타워(index.html)의 도트를 그대로 옮겨 3D 텍스처로 쓴다.
import * as THREE from '../vendor/three/three.module.js';

export const PAL = { k:'#14121f',w:'#ffffff',W:'#d8dee9',g:'#8b93a7',G:'#565c73',d:'#33384d',s:'#f2c9a0',S:'#c98f6b',b:'#3b6cf0',B:'#24409e',c:'#6fd3ff',C:'#2a8fd0',p:'#a45cf0',P:'#63309e',r:'#e5484d',R:'#9b2335',o:'#ff9a3c',O:'#c75f1a',y:'#ffd84a',Y:'#c9972a',e:'#5ed36b',E:'#2f8f4a',n:'#8a5a34',N:'#573620',m:'#ff7ad9',l:'#b8f27a',t:'#3fd9c0',T:'#1f8f86',i:'#eaf6ff',x:'#000000',v:'#e9e2c8',V:'#a89f84' };

export const R = {};
R.slime = ["....eeeeee....","..eellleeeeE..",".eelwleeeeeeE.",".eelleeeeeeeE.","eeeekkeeekkeeE","eeeekweeekweeE","eeeeeeeeeeeeEE","eeeeeemmeeeeEE","eeeeeeeeeeeEEE",".EeeeeeeeeEEE.","..EEEEEEEEEE.."];
R.bat1 = ["P............P","PP...P..P...PP","PpP..pPPp..PpP","PppPPppppPPppP","PpppprpprppppP",".PppppppppppP.","..PpPppppPpP..","......pp......"];
R.bat2 = ["..............",".....P..P.....","..PP.pPPp.PP..",".PppPppppPppP.","PpppprpprppppP","PppPppppppPppP","PP..PppppP..PP","P.....pp.....P"];
R.skel = ["...vvvvvV...","..vvvvvvvV..","..vkkvvkkV..","..vkrvvkrV..","..vvvkkvvV..","...vkvkvV...","....vvvV....",".g...vV.....",".g.VvvvvV...",".g.v.vV.vV..",".gvVvvvV.v..",".g...vV..v..",".n..vvvV....","....v..V....","....v..V....","....v..V....","...vv..VV..."];
R.golem = ["....gggggggG....","...gggggggggG...","...gccgggccgG...","...ggggggggGG...",".ggg.GGGGGG.ggG.","gggggggggggggggG","ggGggggeggggGggG","ggGgggeegggGGggG","ggG.ggggggG.GggG","ggG.gggggGG.GggG","ggG.ggGGggG.GgGG",".GG.ggg.ggG..GG.","....ggg.ggG.....","....ggG.ggG.....","...gggG.gggG....","...GGGG.GGGG...."];
R.lich = ["........y.y.y.........","........yyyyy.........","........yryry.........",".......vvvvvvV........","......vvvvvvvvV.....l.","......vkkvvvkkV....lll","......vklvvvklV....lel","......vvvvkvvvV.....l.",".......vvkvkvV......n.",".......vkvkvkV......n.","....PP..vvvvV..PP...n.","...PPPPPPdddPPPPPP..n.","..PPPPPPPPdPPPPPPPP.n.","..PPpPPPPyyyPPPPpPPvn.",".PPPpPPPPPyPPPPPpPPvn.",".PPppPPPPPPPPPPPppP.n.",".PP.pPPPPPrPPPPPp...n.",".vv.pPPPPPrPPPPPp...n.",".vv.PPPPPPPPPPPPP...n.","....PPPPPPPPPPPPP...n.","...PPPPPPPPPPPPPPd..n.","...PPPPPPPPPPPPPPd....","..PPPPPPPPPPPPPPPPd...","..PPPdPPPPdPPPPdPPd...","..PP.dPPP.dPPP.dPP....","..P...PP...PP...P....."];
R.rat = ["..........GG..",".........GggG.","........Gggggg","G..GGGGGggkggm",".GGgggggggggG.","..GggggggggG..","..GgggggggG...","...gG..gG....."];
R.spider = ["..d..........d..","...d...GG...d...","d...d.GggG.d...d",".d...GggggG...d.","..ddGgmggmgGdd..","...GggggggggG...","ddGgrgggggrgGdd.","..GggggggggggG..",".d.GgggggggG.d..","d.d..GgggG..d.d.","..d.........d..."];
R.shroom = ["....rrrr....","..rrwrrrrr..",".rrrrrrwrrR.","rwrrrrrrrrrR","rrrrwwrrrrRR",".RRrrrrrRRR.","...vvvvvV...","...vkvvkV...","...vvvvvV...","...vvkkvV...","..vvvvvvVV..","..VVVVVVVV.."];
R.wolf = ["..........g.g...","..........gggg..","..........ggkgW.","g.........gggggg",".gg..gggggggggG.","..gggggggggggG..","..gggggggggggG..","...gGgggggGgG...","...g.g...g.g....","...g.g...g.g....","..gg.gg.gg.gg..."];
R.wisp = [".....w......","....wc......","...wccc..c..","..cccccc.c..",".ccwwwcccc..",".cwwwwwccC..","ccwkwwkwccC.","ccwwwwwwccC.",".cwwwwwwcC..",".ccwwwwccC..","..cccccCC...","...cCcCC....","....C.C....."];
R.troll = ["......GGGGG.......",".....GgggggG......","....GgkggkggG.....","....GgggggggG.....","....GgWgWggGG.....","..GGGgggggggGGG...",".GgggggggggggggG..","GgggGgggggggGgggG.","GggG.GgggggG.GggG.","GggG.GgggggG.GggG.","GgGG.GgggggG.GGgG.",".GG..GgnnngG..GG..",".....GgggggG......",".....Ggg.ggG......",".....Ggg.ggG......","....GGgg.ggGG.....","....GGGG.GGGG....."];
R.mummy = ["...vvvvv....","..vVvvvVv...","..vyVvyVv...","..vvvVvvv...","...vVvvV....",".vvVvvvVvv..","vVvvVvvVvVv.","vv.vvVvv.vv.","Vv.VvvvV.vV.","...vVvvVv...","...vvVvvV...","...Vvv.vV...","...vV..vv...","...vv..Vv...","..vvV..vvV.."];
R.scarab = ["..k....k..","...kTTk...",".kTyTTyTk.","kTTTTTTTTk",".TTtTTtTT.","kTTTTTTTTk",".k.TTTT.k.","k..k..k..k"];
R.harpy = ["......ss........",".....sNNs.......","....sNkNs.......","ee..sssss...ee..","eEe..sss...eEe..","eEEe.sss..eEEe..","eEEEesssseEEEe..",".eEEEssssEEEe...","..eEEesseEEe....","....eessee......",".....ssss.......",".....y..y.......","....yy..yy......"];
R.garg = [".G............G.",".gG..GGGG....Gg.","..gGGggggGG.Gg..","..ggGgrggrgGgg..","..gggGggggGggg..",".ggggGgGGgGgggg.","gggg.GggggG.gggg","gg...GggggG...gg","g...GggggggG...g","....GgggggggG...","....GggG.GggG...","....Ggg...ggG...","...GGgG...GgGG.."];
R.knight = ["....dddd......","...dGGGGd.....","...dGrrGd.....","...dddddd.....","..dGGddGGd..w.",".dGGGddGGGd.w.",".dGddRRddGd.w.",".dGdRRRRdGdgW.",".dG.dRRd.Gdg..","..d.dddd.dny..","....dGGd..n...","...dGddGd.....","...dG..Gd.....","...dG..Gd.....","..ddd..ddd...."];
R.demon = [".Y............Y.",".YY..........YY.","..YrrRRRRRRrrY..","...rRrrrrrrRr...","...rRyrrrryRr...","...rrrkkkkrrr...","PP..rRrrrrRr..PP","PPP.rrrrrrrr.PPP","PPPrrRrrrrRrrPPP","PP.rrrRRRRrrr.PP","P..rr.rrrr.rr..P","...rr.rrrr.rr...","......rRRr......",".....rr..rr.....",".....rR..Rr.....","....YY....YY...."];
R.imp = ["Y.......Y..",".Y.rrr.Y...","..rrrrrr...","..ryrryr...","P.rrkkrr.P.","PP.rrrr.PP.","PPPrRRrPPP.","...rrrr....","...r..r....","..rr..rr..."];
R.lizard = ["...........ooo..","..........oOkoo.","oo....oooooooooy",".ooOooooOoooOo..","..ooooooooooo...","...oO..oO..oO...","..o.o..o.o..o..."];
R.dragon = ["..........RR............",".........RrrR...........","........Rrrrr...........",".......RrykrrR..........","......RrrrrrrrR.........",".......wRrrrRw..........","PP......RrrrR.......PP..","PPP....RrrrrrR.....PPP..","PPPP..RrrRRrrrR...PPPP..","PPPPPRrrrRRrrrrRPPPPP...",".PPPPrrrrRRRrrrrPPPP....","..PPRrrrrRRRrrrrRPP.....","....RrrrRRRRRrrrR.......","....RrrRR..RRrrR........","...RrrR.....RrrR....RR..","...RRR.......RRR...RrR..","..................Rr...."];

// 후드 쓴 마법사 실루엣 (주인공·교단·NPC 공용)
R.hood = ["......C.........",".....CBC........",".....CBBC.......","....CBABBC......","....CBAABBC.....","...CBAAADDBC....","...CBAADxxDBC...","...CBADxxxxDC...","...CBADxxExEDC..","...CBADxxxxxDC..","..CCBAADxxxDBC..",".CBBBAAADDDABBC.","CBAAAABAAAAABBBC","CBAAAABBAAAABBBC",".CCBAAABDABBCCC.","..CBAAABDABBBC..","..CBAAABDABBBC..","..CBAAABDABBBC..",".CBAAAABDAABBBC.",".CBAAAABDAABBBC.","CBAAAAABDAAABBBC","CBAACAABDABCABBC","CC.CBCC.DC.CBCC.",".....kk..kk....."];
R.hood2 = R.hood.slice(0, -2).concat(["C.CCBC.DDC.CBC.C","....kk....kk...."]);
export const hoodPal = (p, eye) => ({ A:p[0],B:p[1],C:p[2],D:p[3],x:'#05040a',E:eye,k:'#14121f' });

// 마을 NPC
R.eldrin = ["......pp......",".....pppP.....",".....pypP...m.","....pppyPP.mwm","...pppppPP..m.","..pppppppPP.n.","ppppppppppPPn.","..WssssssW..n.","..WskssksW..n.","..wwsssSww..n.","..wwwwwwww.sn.","..pwwwwwwPpsn.","..ppwwwwPP..n.","..pppwwpPP..n.",".ppppyypPPP.n.",".pppppppPPP...",".PPPPPPPPPP...","..NN....NN...."];
R.luna = ["..............","....eeeee.....","...eeeeeeE....","..eemmmmmeE...","..emmmmmmmE...","..emssssmmE...","..emskskmSE...","..emsssssSE...","...msssSSm....","...eellleE....","..eeelleeEE...","..eesleeeEE.c.","..eeelleeE..c.","..eeeyyeeEsttt",".eeeeeeeeEEtwt",".eeeeeeeeEEttt",".EEEEEEEEEE...","..NN....NN...."];
R.thorgan = ["..............","..............","....ssssS.....","...ssssssS....","...ssssssS..GG","...skssksS.GGG","...ssssssS.GGG","...oossooO..n.","..oooooooO..n.","..ooooooOO..n.",".ssnoooOnSs.n.",".ssnnooNnSssn.",".ss.nnnnN.S.n.","..s.nnnnN...n.","....nnnnN.....","....ddddd.....","....dd.dd.....","...NNN.NNN...."];
R.quest = ["..........y...","....nnnnnyy...","...nnnnnnNy...",".nnnnnnnnnNN..","..NNNNNNNNN...","...ssssssS....","...sksskxS....","...ssssssS....","....sNNsS.....","...rrrrrrR....","..rrryyrrRR...","..rrrrrrrRRvv.","..srrrrrrRsvv.","..rrrrrrrRRvv.",".rrrrrrrrRR...",".rrrrrrrrRR...",".RRRRRRRRRR...","..NN....NN...."];

// ---- 캔버스 생성 ----
const cache = new Map();
function canvasFor(rows, map, outline = true) {
  const key = rows.join('|') + JSON.stringify(map) + outline;
  if (cache.has(key)) return cache.get(key);
  const h = rows.length, w = Math.max(...rows.map(r => r.length));
  const ol = outline ? 1 : 0;
  const c = document.createElement('canvas');
  c.width = w + ol * 2; c.height = h + ol * 2;
  const g = c.getContext('2d');
  const solid = (x, y) => y >= 0 && y < h && x >= 0 && x < rows[y].length && rows[y][x] !== '.';
  if (ol) {
    g.fillStyle = PAL.k;
    for (let y = -1; y <= h; y++) for (let x = -1; x <= w; x++) {
      if (!solid(x, y) && (solid(x - 1, y) || solid(x + 1, y) || solid(x, y - 1) || solid(x, y + 1))) g.fillRect(x + 1, y + 1, 1, 1);
    }
  }
  for (let y = 0; y < h; y++) for (let x = 0; x < rows[y].length; x++) {
    const ch = rows[y][x];
    if (ch === '.') continue;
    const col = (map && map[ch]) || PAL[ch];
    if (!col) continue;
    g.fillStyle = col; g.fillRect(x + ol, y + ol, 1, 1);
  }
  cache.set(key, c);
  return c;
}

export function spriteTexture(rows, map, opts = {}) {
  const c = canvasFor(rows, map, opts.outline !== false);
  const t = new THREE.CanvasTexture(c);
  t.magFilter = THREE.NearestFilter;
  t.minFilter = THREE.NearestFilter;
  t.generateMipmaps = false;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
export function spriteCanvas(rows, map, opts) { return canvasFor(rows, map, opts?.outline !== false); }

// ---- 몬스터별 픽셀 원본 (2D 아케인 타워와 같은 도트) ----
const wolfIce = { g:'#e2ecff', G:'#8aa2cc', k:'#2a6cb0', W:'#ffffff' };
export const ENEMY_SPRITES = {
  slime: { rows: () => R.slime, h: 1.5 },
  bat: { rows: () => R.bat1, h: 1.15, fly: true },
  skeleton: { rows: () => R.skel, h: 2.0 },
  wraith: { rows: () => R.hood2, map: hoodPal(['#9ad8d0','#5a9a96','#2a5a5a','#d8fff8'], '#ffffff'), h: 2.2, fly: true },
  // 지하 전용 (2D 색 매핑 그대로)
  riftfang: { rows: () => R.wolf, map: { g:'#4a2948', G:'#211428', k:'#ff7ad9', W:'#c94cff' }, h: 1.9 },
  abyssalArcanist: { rows: () => R.hood2, map: hoodPal(['#382844','#21162f','#100b18','#a45cf0'], '#ff7ad9'), h: 2.3, fly: true },
  obsidianGuard: { rows: () => R.golem, map: { g:'#3a3045', G:'#17121f', c:'#ff5a7a', e:'#c94cff' }, h: 2.6 },
};

// 지하 정예·레이드 보스 스프라이트 (2D spr 매핑)
export const DEEP_BOSS_SPRITES = {
  dreadMarshal: { rows: () => R.knight, map: { d:'#1a1022', G:'#362044', R:'#ff7ad9', r:'#c94cff', w:'#e0a8ff', W:'#ffffff' }, h: 4.4 },
  voidTyrant: { rows: () => R.demon, map: { r:'#301426', R:'#160a20', P:'#582060', Y:'#ff7ad9', y:'#c94cff', k:'#ffffff' }, h: 4.8, fly: true },
  underdeepGatekeeper: { rows: () => R.golem, map: { g:'#302437', G:'#17101d', c:'#c94cff', e:'#ff3a6a' }, h: 5.4 },
  underdeepCore: { rows: () => R.dragon, map: { r:'#24102c', R:'#120819', P:'#5a1a72', y:'#ff3a6a', k:'#ff7ad9', w:'#c94cff' }, h: 5.6, fly: true },
  underdeepLord: { rows: () => R.hood, map: hoodPal(['#3a2a4a','#22162e','#0e0814','#c94cff'], '#ff3a3a'), h: 5.6, fly: true },
  underdeepOrigin: { rows: () => R.demon, map: { r:'#5a1a2a', R:'#2a0a14', P:'#3a1258', Y:'#ffd84a', y:'#ff3a3a', k:'#ff3a3a' }, h: 6.0, fly: true },
};
export const BOSS_SPRITES = [
  { rows: () => R.skel, map: { v:'#cfd6ff', V:'#8a92b8', k:'#ffcf6e', r:'#ff5a3a' }, h: 4.2 },
  { rows: () => R.demon, map: { r:'#ff7a2a', R:'#c0392b', P:'#ffd24a', Y:'#fff6c0', y:'#ffffff' }, h: 4.6 },
  { rows: () => R.troll, map: { g:'#c4e4ff', G:'#6a9ad0', k:'#2a8fd0', W:'#ffffff', n:'#1a3a78' }, h: 4.8 },
  { rows: () => R.wisp, map: { c:'#fff38a', C:'#6a3ad8', w:'#ffffff', k:'#3a1a8a' }, h: 4.4, fly: true },
  { rows: () => R.golem, map: { g:'#6a4252', G:'#3a2430', c:'#ffb23c', e:'#ff5a2a' }, h: 5.0 },
];

// ---- 마을 NPC (원작 2D 그림 그대로) ----
export const NPC_DEFS = {
  eldrin: { name: '마법사 엘드린', rows: () => R.eldrin, h: 2.2, hint: '[F] 서클 승급' },
  luna:   { name: '연금술사 루나', rows: () => R.luna, h: 2.2, hint: '[F] 마법서 · 물약' },
  thorgan:{ name: '대장장이 토르간', rows: () => R.thorgan, h: 2.2, hint: '[F] 장비 강화' },
  quest:  { name: '현상금 카일라', rows: () => R.quest, h: 2.2, hint: '[F] 현상금' },
  raon:   { name: '보급상 라온', rows: () => R.quest, h: 2.2, hint: '[F] 물자 거래',
            map: { r:'#3fa9c0', R:'#1f6f8a', y:'#ffe6a0', n:'#5a7a44', N:'#2f4a24', s:'#f2c9a0', S:'#c98f6b' } },
};
export const HERO_PAL = {
  fire:    ['#e65a4a','#a82c30','#5e1620','#ffcf7a'],
  water:   ['#5aa6ff','#2c68cc','#173478','#bfe6ff'],
  ice:     ['#a2c6ff','#6888e6','#3648a2','#eef8ff'],
  wind:    ['#6ccf98','#2c9a68','#165438','#e2ffea'],
  earth:   ['#c89c62','#8a5c32','#462c16','#f4e2b0'],
  thunder: ['#4e5ea2','#2c3672','#151a3e','#ffe45a'],
  holy:    ['#f2ecdc','#c9bf9f','#847a60','#ffd04a'],
  dark:    ['#6c4c8e','#44306c','#22163a','#d070ff'],
};
export const JOB_DEFS = [
  { id: 'fire',    name: '불꽃 대마법사', el: 'fire',    desc: '화상 폭발, 광역 연쇄 폭파' },
  { id: 'water',   name: '해일 대현자',   el: 'water',   desc: '물의 창, 밀어내기와 감속' },
  { id: 'ice',     name: '빙결 군주',     el: 'ice',     desc: '빙결 강타, 얼어붙은 적에 추가 피해' },
  { id: 'wind',    name: '폭풍 검성',     el: 'wind',    desc: '관통 칼날, 강한 넉백' },
  { id: 'earth',   name: '대지 수호자',   el: 'earth',   desc: '기절과 방어 강화' },
  { id: 'thunder', name: '천벌 집행자',   el: 'thunder', desc: '감전 연쇄, 세 번째 타격 폭발' },
  { id: 'holy',    name: '성광 대사제',   el: 'holy',    desc: '회복과 언데드 특효' },
  { id: 'dark',    name: '심연 지배자',   el: 'dark',    desc: '흡혈, 약화, 소환' },
];

// ---- 도트를 둥글게 말아 올린 3D 조형 ----
// 납작한 판(병풍)이 아니라, 픽셀 하나를 작은 입방체로 보고
// 가로 위치에 따라 두께가 달라지게 말아 올린다. 가운데는 두껍고
// 실루엣 가장자리는 얇아져서 원통처럼 휘어진 조각이 된다.
// 뒷면도 같은 실루엣을 이어 붙여 어두운 그늘로 마감하므로
// 캐릭터가 돌아서면 등이 보인다.
const geoCache = new Map();
const _col = new THREE.Color();

function rowExtent(rows) {
  const ext = [];
  for (let y = 0; y < rows.length; y++) {
    let a = Infinity, b = -Infinity;
    for (let x = 0; x < rows[y].length; x++) if (rows[y][x] !== '.') { if (x < a) a = x; if (x > b) b = x; }
    ext.push(a === Infinity ? null : [a, b]);
  }
  return ext;
}

export function voxelGeometry(rows, map, opts = {}) {
  const h0 = rows.length;
  const w0 = Math.max(...rows.map(r => r.length));
  // 두께는 폭에 비례 — 좁은 몬스터는 얇게, 넓은 몸통은 두툼하게 말린다
  const thick = opts.thickness ?? Math.min(12, Math.max(3, w0 * 0.62));
  const cacheKey = rows.join('|') + JSON.stringify(map) + thick.toFixed(2);
  if (geoCache.has(cacheKey)) return geoCache.get(cacheKey);

  const h = rows.length;
  const w = w0;
  const ext = rowExtent(rows);
  const solid = (x, y) => {
    const r = rows[y];
    return !!r && x >= 0 && x < r.length && r[x] !== '.';
  };
  // 가로 위치별 두께 — sin 곡선이라 단면이 둥글게 휜다
  const depthOf = (x, y) => {
    const e = ext[y];
    if (!e) return thick * 0.4;
    const t = e[1] > e[0] ? (x - e[0]) / (e[1] - e[0]) : 0.5;
    return thick * (0.32 + 0.68 * Math.sin(Math.PI * t));
  };

  const pos = [], col = [], idx = [];
  const quad = (a, b, c, d, color) => {
    const base = pos.length / 3;
    pos.push(...a, ...b, ...c, ...d);
    for (let i = 0; i < 4; i++) col.push(color.r, color.g, color.b);
    idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  };
  const shade = (hex, k) => {
    _col.set(hex);
    if (k !== 1) _col.multiplyScalar(k);
    return { r: _col.r, g: _col.g, b: _col.b };
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < rows[y].length; x++) {
      const ch = rows[y][x];
      if (ch === '.') continue;
      const hex = (map && map[ch]) || PAL[ch] || '#ffffff';
      const d = depthOf(x, y);
      const X0 = x, X1 = x + 1, Y0 = h - 1 - y, Y1 = Y0 + 1, Z0 = -d / 2, Z1 = d / 2;
      const cf = shade(hex, 1), cb = shade(hex, 0.8), cs = shade(hex, 0.88);
      // 앞면 — 원작 도트 색 그대로
      quad([X0, Y0, Z1], [X1, Y0, Z1], [X1, Y1, Z1], [X0, Y1, Z1], cf);
      // 뒷면 — 어두운 그늘 (뒷모습)
      quad([X1, Y0, Z0], [X0, Y0, Z0], [X0, Y1, Z0], [X1, Y1, Z0], cb);
      // 옆면 — 실루엣 경계에만
      if (!solid(x + 1, y)) quad([X1, Y0, Z1], [X1, Y0, Z0], [X1, Y1, Z0], [X1, Y1, Z1], cs);
      if (!solid(x - 1, y)) quad([X0, Y0, Z0], [X0, Y0, Z1], [X0, Y1, Z1], [X0, Y1, Z0], cs);
      if (!solid(x, y - 1)) quad([X0, Y1, Z1], [X1, Y1, Z1], [X1, Y1, Z0], [X0, Y1, Z0], cs);
      if (!solid(x, y + 1)) quad([X0, Y0, Z0], [X1, Y0, Z0], [X1, Y0, Z1], [X0, Y0, Z1], cs);
    }
  }

  // 원작 2D의 검은 외곽선을 얇은 테로 재현
  const rim = shade(PAL.k, 1);
  const rd = Math.max(0.16, thick * 0.3);
  for (let y = -1; y <= h; y++) {
    for (let x = -1; x <= w; x++) {
      if (solid(x, y)) continue;
      if (!(solid(x - 1, y) || solid(x + 1, y) || solid(x, y - 1) || solid(x, y + 1))) continue;
      const X0 = x, X1 = x + 1, Y0 = h - 1 - y, Y1 = Y0 + 1, Z0 = -rd / 2, Z1 = rd / 2;
      quad([X0, Y0, Z1], [X1, Y0, Z1], [X1, Y1, Z1], [X0, Y1, Z1], rim);
      quad([X1, Y0, Z0], [X0, Y0, Z0], [X0, Y1, Z0], [X1, Y1, Z0], rim);
      quad([X1, Y0, Z1], [X1, Y0, Z0], [X1, Y1, Z0], [X1, Y1, Z1], rim);
      quad([X0, Y0, Z0], [X0, Y0, Z1], [X0, Y1, Z1], [X0, Y1, Z0], rim);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.setIndex(idx);
  geo.translate(-w / 2, 0, 0);
  geo.computeBoundingSphere();
  geoCache.set(cacheKey, geo);
  return geo;
}

// ---------- 툰 셰이딩 (만화풍 명암 3단 + 가장자리 빛) ----------
// 장면 조명과 상관없이 카메라 기준 고정 빛을 써서 어두운 던전에서도 또렷하게 보인다.
// ---------- 다크 판타지 재질 (디아블로 느낌) ----------
// 어둡고 칙칙한 바탕 + 칸마다 거친 얼룩 + 밝은 색(눈·불꽃)만 이글거리게 + 뒤에서 비치는 붉은 테두리 빛
export function toonMaterial(opts = {}) {
  const m = new THREE.ShaderMaterial({
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {
      color: { value: new THREE.Color(1, 1, 1) },
      rimColor: { value: new THREE.Color(opts.rim ?? 0xff3a1a) },
      uDark: { value: opts.dark ?? 0.9 },
    }]),
    vertexColors: true,
    side: THREE.DoubleSide,
    fog: true,
    toneMapped: false,
    vertexShader: `
      #include <common>
      #include <fog_pars_vertex>
      varying vec3 vCol; varying vec3 vN; varying vec3 vV; varying vec3 vP;
      void main() {
        vCol = color; vP = position;
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        vN = normalize(normalMatrix * normal);
        vV = normalize(-mvPosition.xyz);
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `
      #include <common>
      #include <fog_pars_fragment>
      uniform vec3 color; uniform vec3 rimColor; uniform float uDark;
      varying vec3 vCol; varying vec3 vN; varying vec3 vV; varying vec3 vP;
      void main() {
        vec3 n = normalize(vN);
        if (!gl_FrontFacing) n = -n;
        vec3 base = vCol * color;
        float mx = max(base.r, max(base.g, base.b)), mn = min(base.r, min(base.g, base.b));
        float lum = dot(base, vec3(0.299, 0.587, 0.114));
        float sat = mx > 0.001 ? (mx - mn) / mx : 0.0;
        // 밝고 진한 색(눈·불꽃·마력)은 스스로 빛난다
        float glow = step(0.78, mx) * step(0.42, sat);
        float grit = fract(sin(dot(floor(vP + 0.001), vec3(12.9898, 78.233, 37.719))) * 43758.5453);
        vec3 grim = mix(vec3(lum), base, 0.6) * uDark * (0.85 + 0.28 * grit) + base * 0.18;
        grim *= vec3(1.0, 0.95, 0.9); // 살짝 따뜻하고 탁하게
        vec3 L = normalize(vec3(-0.45, 0.8, 0.45));
        float d = dot(n, L);
        float light = mix(0.6, 1.1, smoothstep(-0.35, 0.6, d));
        vec3 c = grim * light;
        c = mix(c, base * 1.45, glow);
        // 뒤에서 비치는 붉은 테두리 빛
        float fr = 1.0 - max(dot(n, normalize(vV)), 0.0);
        c += rimColor * smoothstep(0.5, 0.85, fr) * (1.0 - max(d, 0.0)) * 0.6;
        gl_FragColor = vec4(c, 1.0);
        #include <fog_fragment>
      }`,
  });
  m.color = m.uniforms.color.value; // 피격 번쩍임·장비 색 코드가 그대로 쓰도록
  return m;
}

// 픽셀 그림을 입체 조각으로 만들어 씬에 세운다 (앞·옆·뒤 모두 보임)
export function makeSpriteObject(rows, map, height = 2, opts = {}) {
  const geo = voxelGeometry(rows, map, opts);
  const dark = opts.flat !== true;
  if (dark && !geo.attributes.normal) geo.computeVertexNormals();
  const w = Math.max(...rows.map(r => r.length));
  const s = height / rows.length;
  const material = dark ? toonMaterial(opts) : new THREE.MeshBasicMaterial({
    vertexColors: true, side: THREE.DoubleSide, toneMapped: false, ...(opts.mat || {}),
  });
  const mesh = new THREE.Mesh(geo, material);
  const holder = new THREE.Group();
  holder.scale.setScalar(s);
  holder.add(mesh);

  const g = new THREE.Group();
  g.add(holder);
  g.userData.pixelMat = material;
  g.userData.mesh = mesh;
  g.userData.voxel = true;
  if (opts.shadow !== false) {
    const radius = height * (w / rows.length) * 0.34;
    const sh = new THREE.Mesh(
      new THREE.CircleGeometry(radius, 10),
      new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.34, depthWrite: false }),
    );
    sh.rotation.x = -Math.PI / 2; sh.position.y = 0.02; sh.scale.set(1, 1, 0.7);
    g.add(sh);
  }
  return g;
}

// 몸을 카메라 쪽으로 돌린다 (이제 납작한 판이 아니라 통째로 회전)
export function faceCamera(obj, camera) {
  const p = obj.getWorldPosition(new THREE.Vector3());
  obj.rotation.y = Math.atan2(camera.position.x - p.x, camera.position.z - p.z);
}
