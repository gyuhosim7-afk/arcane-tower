// 멀티 — 2D 아케인 타워가 쓰는 /town WebSocket을 그대로 쓴다.
// 마을 접속자·채팅·파티·거래·결투를 3D 마을과 연결한다.
import * as THREE from '../vendor/three/three.module.js';
import { makeSpriteObject, R, hoodPal, HERO_PAL } from './pixels.js';
import { hasModel, makeModel } from './models.js';
import { Session, itemToServer, itemFromServer } from './account.js';
import { ELEMENT_BY_ID } from './data.js';

export const MP_URL = 'https://arcane-tower-town.arcanetower.workers.dev';

// 2D 마을 좌표계(640x480)로 보낸다. 3D 마을 반경 13 → 104px.
const SCALE = 8, CX = 320, CY = 240;
const toNet = (x, z) => ({ x: Math.round(CX + x * SCALE), y: Math.round(CY + z * SCALE) });
const fromNet = (x, y) => ({ x: (x - CX) / SCALE, z: (y - CY) / SCALE });

export const NET = {
  ws: null, on: false, me: null, pl: {}, party: [], lead: null,
  req: [], tr: null, log: [], retry: 0, last: 0, lst: 0, lk: '',
  lastHp: 0, ping: 0, joined: false,
};

let H = {};              // main.js가 넘겨주는 연결 고리
let scene = null;
let group = null;        // 다른 모험가 스프라이트를 담는 그룹
let elRoot = null;       // 채팅·파티 HUD 루트

export function setHooks(h) { H = h; }
export function attach(sc) {
  scene = sc;
  group = new THREE.Group();
  group.name = 'otherPlayers';
  scene.add(group);
  buildDom();
}

// ---------------------------------------------------------------- DOM (채팅·파티)
function buildDom() {
  if (elRoot) return;
  const css = document.createElement('style');
  css.textContent = `
  #mpChat{position:absolute;left:10px;top:150px;width:min(300px,42vw);font-size:11px;pointer-events:none;
    display:none;flex-direction:column;gap:3px;z-index:5}
  #mpChat.show{display:flex}
  #mpLog{display:flex;flex-direction:column;gap:2px;max-height:132px;overflow:hidden;justify-content:flex-end}
  #mpLog div{background:rgba(6,8,26,.62);padding:1px 6px;color:#e8e4ff;border-left:2px solid #4a5aa8;
    word-break:break-all;text-shadow:1px 1px 0 #000}
  #mpLog b{color:var(--gold)}
  #mpIn{pointer-events:auto;width:100%;display:none;font:inherit;font-size:12px;background:#0c0a18f2;color:#fff;
    border:2px solid #8d9be0;border-radius:4px;padding:4px 7px;outline:none;box-shadow:0 0 0 2px #04050c}
  #mpIn.show{display:block}
  #mpParty{position:absolute;right:10px;top:236px;width:150px;display:none;flex-direction:column;gap:3px;
    font-size:10px;pointer-events:none;z-index:5}
  #mpParty.show{display:flex}
  #mpParty .pm{background:rgba(6,8,26,.78);border:1px solid #4a5aa8;padding:3px 5px}
  #mpParty b{display:block;color:#bfe9ff;font-weight:400;font-size:10px}
  #mpParty span{color:#9aa6d8;font-size:9px}
  #mpParty i{display:block;height:4px;background:#3a1020;margin-top:2px;border:1px solid #000}
  #mpParty u{display:block;height:100%;background:linear-gradient(180deg,#ff8a8a,#c22d4a)}
  #mpLive{position:absolute;left:50%;transform:translateX(-50%);top:74px;display:none;gap:6px;
    font-size:10px;color:#bfe9ff;z-index:5;pointer-events:none}
  #mpLive.show{display:flex}
  #mpLive i{width:6px;height:6px;border-radius:50%;background:#5ac880;display:inline-block;margin-right:4px}
  #mpReq{position:absolute;left:50%;transform:translateX(-50%);top:98px;display:flex;flex-direction:column;
    gap:5px;z-index:6;pointer-events:auto;width:min(340px,86vw)}
  .mpr{background:linear-gradient(180deg,#2b3a8c,#0c1240);border:2px solid #ffe27a;border-radius:5px;
    padding:5px 8px;display:flex;align-items:center;gap:6px;font-size:11px;
    box-shadow:0 0 0 2px #04050c,0 8px 20px rgba(0,0,0,.6)}
  .mpr .g{flex:1;min-width:0}.mpr .g b{color:#ffe27a;display:block;font-weight:400}
  .mpr .g span{color:#a3acdc;font-size:9px}
  .mpr button{font:inherit;font-size:10px;padding:3px 8px;border:1px solid #8d9be0;background:#18205a;
    color:#e6e9ff;border-radius:3px;cursor:pointer}
  .mpr button.go{background:linear-gradient(180deg,#e8b84a,#b8862a);color:#1a1206;border-color:#ffe27a}
  .mpTag{position:absolute;transform:translate(-50%,-100%);font-size:10px;color:#fff;white-space:nowrap;
    text-shadow:1px 1px 0 #000,0 0 6px #000;pointer-events:none;background:rgba(6,8,26,.6);
    padding:0 4px;border-radius:3px;z-index:4}
  .mpTag s{color:#ffe27a;text-decoration:none}
  .mpBub{position:absolute;transform:translate(-50%,-100%);font-size:10px;color:#fff;white-space:normal;
    word-break:break-all;max-width:150px;text-align:center;background:#0c0a18ee;border:1px solid #6a5aa0;
    border-radius:4px;padding:2px 5px;z-index:4;pointer-events:none}
  .mpTag,.mpBub{display:none}
  body.touch #mpChat{font-size:10px;width:52vw;top:126px}
  `;
  document.head.appendChild(css);

  const wrap = document.createElement('div');
  wrap.innerHTML = `
    <div id="mpChat"><div id="mpLog"></div><input id="mpIn" maxlength="80" placeholder="채팅 후 Enter" autocomplete="off"></div>
    <div id="mpParty"></div>
    <div id="mpLive"><span><i></i><b id="mpCount">0</b>명 접속</span></div>
    <div id="mpReq"></div>`;
  document.getElementById('hud').appendChild(wrap);

  const inp = document.getElementById('mpIn');
  inp.addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.key === 'Enter') chatSubmit();
    else if (e.key === 'Escape') { chatClose(); inp.blur(); }
  });
  inp.addEventListener('blur', () => setTimeout(() => { if (document.activeElement !== inp) chatClose(); }, 90));
  elRoot = wrap;
}

// ---------------------------------------------------------------- 연결
export function connect() {
  if (NET.ws || Date.now() < NET.retry) return;
  if (!Session.auth || !Session.auth.token) return;
  let ws;
  try { ws = new WebSocket(MP_URL.replace(/^http/, 'ws') + '/town'); }
  catch { NET.retry = Date.now() + 10000; return; }
  NET.ws = ws;
  ws.onopen = () => {
    if (NET.ws !== ws) return;
    NET.on = true;
    send(Object.assign({ t: 'hi', token: Session.auth.token }, netInfo()));
    NET.ping = setInterval(() => send({ t: 'ping' }), 25000);
    chatLine('알림', '마을 서버에 접속했습니다', '#9fe8b0');
  };
  ws.onmessage = (ev) => {
    if (NET.ws !== ws) return;
    let m; try { m = JSON.parse(ev.data); } catch { return; }
    try { handle(m); } catch (e) { console.warn('[net]', e); }
  };
  ws.onclose = (ev) => {
    if (NET.ws !== ws) return;
    drop();
    NET.retry = Date.now() + (ev.code === 4001 || ev.code === 4002 ? 60000 : 6000);
  };
  ws.onerror = () => {};
}

export function drop() {
  clearInterval(NET.ping);
  if (NET.ws) { const w = NET.ws; NET.ws = null; try { w.close(); } catch {} }
  NET.on = false;
  for (const id of Object.keys(NET.pl)) removePlayer(id);
  NET.party = []; NET.lead = null; NET.req = []; NET.tr = null; NET.lk = '';
  renderParty(); renderReq(); renderLive();
}

export function disconnect() { drop(); NET.retry = Date.now() + 60000; }

export function send(o) {
  if (!NET.ws || !NET.on) return false;
  try { NET.ws.send(JSON.stringify(o)); return true; } catch { return false; }
}

export function netInfo() {
  const S = H.state ? H.state() : {};
  return {
    nick: S.nick, pid: S.pid, title: S.title || '', el: S.el || 'ice', job: S.job || '',
    lv: S.level || 1, rb: S.circle ? S.circle - 1 : 0,
    zone: netZone(), fl: netFl(), hp: Math.round(S.hp || 0), mhp: Math.round(S.maxHp || 1),
    x: 0, y: 0, f: 1,
  };
}
function netZone() {
  const S = H.state ? H.state() : {};
  return S.zone === 'town' ? 'town' : S.zone === 'underdeep' ? 'underdeep' : S.zone === 'duel' ? 'arena' : 'tower';
}
function netFl() {
  const S = H.state ? H.state() : {};
  return S.zone === 'underdeep' ? (S.room || 1) : S.zone === 'dungeon' ? (S.floor || 1) : 0;
}
const where = (o) => o.zone === 'arena' ? '결투 중' : o.zone === 'town' ? '마을'
  : o.zone === 'tower' ? `탑 ${o.fl}층` : o.zone === 'underdeep' ? `지하 ${o.fl}번 방` : '이동 중';

// ---------------------------------------------------------------- 이동·상태 중계
export function update(dt) {
  if (!H.state) return;
  const S = H.state();
  const want = S.mode === 'playing' || S.mode === 'paused' || S.mode === 'duel';
  if (!want) { if (NET.ws) disconnect(); return; }
  if (S.zone === 'duel') { animateAvatars(dt); return; } // 결투 중에는 전용 중계
  connect();
  if (NET.on) {
    const now = performance.now();
    if (S.zone === 'town' || S.zone === 'dungeon' || S.zone === 'underdeep') {
      const p = toNet(S.pos.x, S.pos.z);
      const moved = Math.abs(p.x - (NET.lx || 0)) + Math.abs(p.y - (NET.ly || 0)) > 4;
      if (now - NET.last > (moved ? 110 : 2500)) {
        NET.last = now; NET.lx = p.x; NET.ly = p.y;
        send({ t: 'mv', x: p.x, y: p.y, f: S.facing > Math.PI / 2 || S.facing < -Math.PI / 2 ? -1 : 1, w: S.walkT > 0 ? 1 : 0 });
      }
      const k = netZone() + netFl() + '|' + S.level + '|' + (S.circle || 1);
      if (k !== NET.lk || now - NET.lst > 2000 || Math.abs(S.hp - (NET.lastHp || 0)) > 2) {
        NET.lk = k; NET.lst = now; NET.lastHp = S.hp;
        send(Object.assign({ t: 'st' }, netInfo()));
      }
    }
  }
  animateAvatars(dt);
}

// ---------------------------------------------------------------- 다른 모험가
function makeAvatar(o) {
  const g = new THREE.Group();
  const pal = HERO_PAL[o.el] || HERO_PAL.dark;
  const sp = hasModel('wizard')
    ? makeModel('wizard', { height: 2.15, tint: new THREE.Color(pal[0]).getHex(), tintK: 0.4, dark: 1.15, rim: 0xb98cff, anim: 'idle' })
    : makeSpriteObject(R.hood, hoodPal(pal, '#c9a6ff'), 2.3, { glow: 0.16, shadow: true, dark: 1.15 });
  g.add(sp);
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.46, 0.62, 16),
    new THREE.MeshBasicMaterial({ color: 0x9d7bff, transparent: true, opacity: 0.7, side: THREE.DoubleSide, depthWrite: false }),
  );
  ring.rotation.x = -Math.PI / 2; ring.position.y = 0.04;
  g.add(ring);
  g.userData = { sp, ring, el: o.el, t: 0 };
  group.add(g);
  return g;
}

function addPlayer(q) {
  if (!q || !q.id || q.id === NET.me) return;
  let o = NET.pl[q.id];
  if (!o) {
    o = NET.pl[q.id] = { id: q.id, x: 0, z: 0, tx: 0, tz: 0, f: 1, walk: 0, w: 0 };
    o.obj = makeAvatar(q);
    o.tag = document.createElement('div'); o.tag.className = 'mpTag';
    o.bub = document.createElement('div'); o.bub.className = 'mpBub';
    document.getElementById('hud').appendChild(o.tag);
    document.getElementById('hud').appendChild(o.bub);
  }
  Object.assign(o, {
    nick: String(q.nick || '마법사'), pid: String(q.pid || ''), title: String(q.title || ''),
    el: ELEMENT_BY_ID[q.el] ? q.el : 'dark', job: q.job || '', lv: q.lv | 0,
    rb: q.rb >= 0 && q.rb <= 8 ? q.rb : 0, zone: q.zone || 'other', fl: q.fl | 0,
    hp: +q.hp || 0, mhp: +q.mhp || 1,
  });
  if (q.x !== undefined) {
    const p = fromNet(q.x, q.y);
    o.tx = p.x; o.tz = p.z;
    if (!o.seen) { o.x = p.x; o.z = p.z; o.seen = true; }
  }
  const col = HERO_PAL[o.el] ? new THREE.Color(HERO_PAL[o.el][0]) : new THREE.Color(0x9d7bff);
  o.obj.userData.ring.material.color.copy(col);
  o.tag.innerHTML = `${o.title ? `<s>「${o.title}」</s> ` : ''}${o.nick} · Lv.${o.lv}`;
  renderParty();
}

function removePlayer(id) {
  const o = NET.pl[id];
  if (!o) return;
  if (o.obj) { group.remove(o.obj); }
  o.tag?.remove(); o.bub?.remove();
  delete NET.pl[id];
  NET.req = NET.req.filter(r => r.from !== id);
  renderReq();
}

function animateAvatars(dt) {
  if (!group) return;
  for (const id in NET.pl) {
    const o = NET.pl[id];
    const vis = o.zone === 'town';
    if (o.obj) {
      o.obj.visible = vis;
      const k = 1 - Math.pow(0.0015, dt);
      const dx = o.tx - o.x, dz = o.tz - o.z;
      if (Math.hypot(dx, dz) > 14) { o.x = o.tx; o.z = o.tz; }
      else { o.x += dx * k; o.z += dz * k; }
      o.obj.position.set(o.x, 0, o.z);
      const moving = Math.hypot(dx, dz) > 0.06;
      o.walk += dt * (moving ? 9 : 0);
      o.obj.position.y = Math.abs(Math.sin(o.walk * 0.55)) * 0.05;
      if (moving) o.obj.rotation.y = Math.atan2(dx, dz);
      const s = o.obj.userData.sp;
      s?.userData?.play?.(moving ? 'run' : 'idle');
      if (s) s.position.y = Math.sin(performance.now() / 700 + (o.x + o.z)) * 0.02;
      o.obj.userData.ring.material.opacity = 0.45 + Math.sin(performance.now() / 420) * 0.2;
      faceTags(o, vis);
    }
    if (o.bubT && performance.now() > o.bubT) { o.bub.style.display = 'none'; o.bubT = 0; }
  }
  if (NET.party.length) renderPartyThrottled();
}

let pT = 0;
function renderPartyThrottled() {
  const now = performance.now();
  if (now - pT < 400) return;
  pT = now; renderParty();
}

const _v = new THREE.Vector3();
function faceTags(o, vis) {
  if (!o.tag) return;
  if (!vis || !H.camera || !H.mode || H.mode() === 'title') { o.tag.style.display = 'none'; if (o.bub) o.bub.style.display = 'none'; return; }
  _v.set(o.x, 2.7, o.z).project(H.camera());
  if (_v.z > 1) { o.tag.style.display = 'none'; return; }
  const x = (_v.x * 0.5 + 0.5) * innerWidth, y = (-_v.y * 0.5 + 0.5) * innerHeight;
  if (x < -60 || x > innerWidth + 60 || y < -20 || y > innerHeight + 20) { o.tag.style.display = 'none'; return; }
  o.tag.style.display = 'block';
  o.tag.style.left = x + 'px'; o.tag.style.top = y + 'px';
  if (o.bub && o.bubT) {
    _v.set(o.x, 3.3, o.z).project(H.camera());
    o.bub.style.display = 'block';
    o.bub.style.left = ((_v.x * 0.5 + 0.5) * innerWidth) + 'px';
    o.bub.style.top = ((-_v.y * 0.5 + 0.5) * innerHeight) + 'px';
  }
}

// ---------------------------------------------------------------- 메시지 처리
function handle(m) {
  if (m.t === 'all') {
    NET.me = m.me;
    for (const q of m.list || []) addPlayer(q);
    NET.joined = true;
    renderLive();
  } else if (m.t === 'join') {
    const isNew = !NET.pl[m.p && m.p.id];
    addPlayer(m.p);
    if (isNew && m.p) chatLine('알림', m.p.nick + ' 님이 마을에 들어왔습니다', '#9fe8b0');
    renderLive();
  } else if (m.t === 'st') {
    addPlayer(m.p); renderLive();
  } else if (m.t === 'mv') {
    const o = NET.pl[m.id];
    if (o) { const p = fromNet(m.x, m.y); o.tx = p.x; o.tz = p.z; o.f = m.f; o.w = m.w; }
  } else if (m.t === 'bye') {
    const o = NET.pl[m.id];
    if (o) chatLine('알림', o.nick + ' 님이 마을을 떠났습니다', '#9fe8b0');
    removePlayer(m.id); renderLive();
  } else if (m.t === 'chat') {
    const party = m.ch === 'p';
    chatLine((party ? '[파티] ' : '') + m.nick, m.m, party ? '#8fd0ff' : '');
    if (!party) bubble(m.id === NET.me ? null : NET.pl[m.id], m.m);
    if (party) H.sfx?.ui?.();
  } else if (m.t === 'w') {
    chatLine(m.me ? `[귓속말 → ${m.nick}]` : `[귓속말] ${m.nick}`, m.m, '#ff9ae0');
    if (!m.me) H.sfx?.ui?.();
  } else if (m.t === 'sys') {
    H.toast?.(m.m, 2600); chatLine('알림', m.m, '#9fe8b0');
  } else if (m.t === 'pinv') {
    pushReq({ k: 'p', from: m.from, nick: m.nick });
  } else if (m.t === 'party') {
    const had = NET.party.length;
    NET.party = m.members || []; NET.lead = m.lead || null;
    if (!had && NET.party.length) H.toast?.('파티가 결성되었습니다', 2200);
    else if (had && !NET.party.length) H.toast?.('파티가 해산되었습니다', 2000);
    renderParty();
  } else if (m.t === 'dreq') {
    pushReq({ k: 'd', from: m.from, nick: m.nick });
  } else if (m.t === 'dstart') {
    NET.req = NET.req.filter(r => r.k !== 'd'); renderReq();
    H.startDuel?.(m);
  } else if (m.t === 'drel') {
    H.duelRecv?.(m.d);
  } else if (m.t === 'dend') {
    H.endDuel?.(m.res === 'time' ? 'time' : 'win');
  } else if (m.t === 'treq') {
    pushReq({ k: 't', from: m.from, nick: m.nick });
  } else if (m.t === 'topen') {
    NET.req = NET.req.filter(r => r.k !== 't'); renderReq();
    NET.tr = { with: m.with, nick: m.nick, mine: [], gold: 0, their: { items: [], gold: 0 }, okMe: false, okThem: false, sel: null };
    openTrade(); H.sfx?.ui?.();
  } else if (m.t === 'toff') {
    if (NET.tr) { NET.tr.their = { items: (m.items || []).slice(0, 8), gold: Math.max(0, m.gold | 0) }; if (H.modalOpen?.('trade')) openTrade(); }
  } else if (m.t === 'tst') {
    if (NET.tr) { NET.tr.okMe = !!m.me; NET.tr.okThem = !!m.them; if (H.modalOpen?.('trade')) openTrade(); }
  } else if (m.t === 'tclose') {
    if (NET.tr) { NET.tr = null; H.toast?.(m.why || '거래가 취소되었습니다', 2600); H.closeModal?.(); }
  } else if (m.t === 'tdone') {
    tradeDone(m);
  }
}

function pushReq(r) {
  NET.req = NET.req.filter(x => !(x.k === r.k && x.from === r.from));
  NET.req.push(r);
  const label = r.k === 'p' ? '파티 초대' : r.k === 'd' ? '결투 신청' : '거래 신청';
  H.toast?.(`${r.nick} 님의 ${label}`, 2800);
  chatLine('알림', `${r.nick} 님이 ${label}을 보냈습니다`, '#ffe27a');
  H.sfx?.ui?.();
  renderReq();
}

// ---------------------------------------------------------------- 요청 카드
function renderReq() {
  const box = document.getElementById('mpReq');
  if (!box) return;
  box.replaceChildren(...NET.req.map(r => {
    const d = document.createElement('div');
    d.className = 'mpr';
    const g = document.createElement('div'); g.className = 'g';
    const b = document.createElement('b'); b.textContent = r.nick;
    const s = document.createElement('span');
    s.textContent = r.k === 'p' ? '파티 초대' : r.k === 'd' ? '결투 신청 · 같은 스펙' : '거래 신청';
    g.append(b, s);
    const yes = document.createElement('button'); yes.className = 'go'; yes.textContent = '수락';
    yes.onclick = () => act(r.k + 'Acc', r.from);
    const no = document.createElement('button'); no.textContent = '거절';
    no.onclick = () => act(r.k + 'No', r.from);
    d.append(g, yes, no);
    return d;
  }));
}

function act(kind, from) {
  if (kind === 'pAcc') { send({ t: 'pacc' }); }
  else if (kind === 'pNo') { send({ t: 'pno' }); }
  else if (kind === 'dAcc') { send({ t: 'dacc' }); }
  else if (kind === 'dNo') { send({ t: 'dno' }); }
  else if (kind === 'tAcc') { send({ t: 'tacc' }); }
  else if (kind === 'tNo') { send({ t: 'tno' }); }
  NET.req = NET.req.filter(r => r.from !== from);
  renderReq();
}

// ---------------------------------------------------------------- 채팅
export function chatLine(nick, msg, color) {
  NET.log.push([nick, msg, color || '']);
  if (NET.log.length > 8) NET.log.shift();
  const L = document.getElementById('mpLog');
  if (!L) return;
  const box = document.getElementById('mpChat');
  L.replaceChildren(...NET.log.map(([n, m, c]) => {
    const d = document.createElement('div');
    const b = document.createElement('b'); b.textContent = n + ': ';
    if (c) d.style.color = c;
    d.append(b, document.createTextNode(m));
    return d;
  }));
  if (box && (NET.logMode !== false)) box.classList.add('show');
  clearTimeout(chatLine._t);
  chatLine._t = setTimeout(() => { if (document.getElementById('mpIn')?.classList.contains('show')) return; document.getElementById('mpChat')?.classList.remove('show'); }, 9000);
}

export function bubble(o, msg) {
  if (!o || !o.bub) return;
  o.bub.textContent = msg;
  o.bubT = performance.now() + 5000;
}

export function chatOpen(prefill) {
  const inp = document.getElementById('mpIn');
  if (!inp) return;
  IN.typing = true;
  inp.value = prefill || '';
  inp.classList.add('show');
  document.getElementById('mpChat').classList.add('show');
  if (!NET.on) {
    inp.classList.remove('show');            // 연결 전에는 입력 대신 안내만
    chatLine('시스템', '마을 서버에 연결 중입니다. 접속되면 채팅을 쓸 수 있습니다.', '#ffb46e');
    IN.typing = false;
    return;
  }
  inp.focus();
  H.clearKeys?.();
}

const IN = { typing: false };
export const isTyping = () => IN.typing;

export function chatClose() {
  const inp = document.getElementById('mpIn');
  if (inp) { inp.blur(); inp.classList.remove('show'); }
  document.getElementById('mpChat')?.classList.remove('show');
  IN.typing = false;
}

export function chatSubmit() {
  const inp = document.getElementById('mpIn');
  if (!inp) return;
  let v = inp.value.trim();
  const closeOnly = !v;
  chatClose();
  if (closeOnly) return;
  const S = H.state ? H.state() : {};
  let ch = S.zone !== 'town' && NET.party.length ? 'p' : 'town';
  if (/^\/p\s+/.test(v)) { ch = 'p'; v = v.slice(3).trim(); }
  if (ch === 'p' && !NET.party.length) { H.toast?.('파티가 없습니다', 1600); return; }
  if (v) send({ t: 'chat', ch, m: v.slice(0, 80) });
}

// ---------------------------------------------------------------- 파티 HUD
function renderParty() {
  const box = document.getElementById('mpParty');
  if (!box) return;
  const others = NET.party.filter(id => id !== NET.me).map(id => NET.pl[id]).filter(Boolean);
  box.classList.toggle('show', !!others.length && NET.on);
  box.replaceChildren(...others.map(o => {
    const d = document.createElement('div'); d.className = 'pm';
    const b = document.createElement('b'); b.textContent = o.nick + ' Lv.' + o.lv;
    const s = document.createElement('span'); s.textContent = where(o);
    const bar = document.createElement('i');
    const f = document.createElement('u');
    f.style.width = Math.round(100 * Math.max(0, Math.min(1, o.hp / (o.mhp || 1)))) + '%';
    bar.appendChild(f);
    d.append(b, s, bar);
    return d;
  }));
}

function renderLive() {
  const box = document.getElementById('mpLive');
  const c = document.getElementById('mpCount');
  if (!box) return;
  box.classList.toggle('show', NET.on);
  if (c) c.textContent = String(Object.keys(NET.pl).length + (NET.on ? 1 : 0));
}

// ---------------------------------------------------------------- 마을 사람들 / 거래 창
const RAR_C = ['#cfd6ff', '#7ee8a0', '#7ab6ff', '#c08cff', '#ffb44a', '#ff6a8a'];
const esc = (s) => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export function openSocial() {
  if (!NET.on) {
    // 서버에 붙기 전에도 창은 열어 상태를 알려 준다 (버튼이 먹통처럼 보이지 않게)
    H.openModal?.(`
      <div class="mh"><h3>👥 마을 사람들</h3><button class="x" id="mClose">✕</button></div>
      <div class="row" style="color:#ffb46e">마을 서버에 연결 중입니다…</div>
      <div class="row" style="font-size:9px;color:#8d82b4;line-height:1.7">
        접속되면 다른 모험가 목록이 나오고 파티 초대·거래·결투를 할 수 있습니다.
        잠시 뒤 다시 눌러 주세요. 연결이 계속 안 되면 마을 서버 주소를 확인해야 합니다.
      </div>
      <div class="row" style="justify-content:flex-end;margin-top:8px">
        <button class="btn" data-mp="chat">채팅</button>
        <button class="btn" data-mp="rank">랭킹</button>
      </div>`);
    bindModalActions();
    return;
  }
  const list = Object.values(NET.pl).sort((a, b) => b.lv - a.lv);
  const inParty = new Set(NET.party);
  const rows = list.map(o => `
    <div class="row" style="align-items:center">
      <div style="flex:1;min-width:0">
        <b>${o.title ? `<span style="color:#ffcf6e">「${esc(o.title)}」</span> ` : ''}${esc(o.nick)}</b>
        <span style="color:#8d82b4;font-size:9px">Lv.${o.lv} · ${esc(ELEMENT_BY_ID[o.el] ? ELEMENT_BY_ID[o.el].n : '')}${o.job ? ' · ' + esc(o.job) : ''} · ${where(o)}${inParty.has(o.id) ? ' · <b style="color:#ffcf6e">파티</b>' : ''}</span>
      </div>
      <button class="btn" data-mp="p${o.id}">초대</button>
      <button class="btn" data-mp="t${o.id}" ${o.zone === 'town' && o.zone === 'town' ? '' : 'disabled'}>거래</button>
      <button class="btn" data-mp="d${o.id}" ${o.zone === 'town' ? '' : 'disabled'}>결투</button>
    </div>`).join('') || `<div class="row" style="justify-content:center;color:#8d82b4">지금 마을에 다른 모험가가 없습니다.</div>`;
  const mem = NET.party.map(id => id === NET.me ? null : NET.pl[id]).filter(Boolean);
  const partyHtml = NET.party.length
    ? mem.map(o => `<div class="row"><span>${esc(o.nick)} · Lv.${o.lv}</span><b>${where(o)} · ${Math.round(100 * Math.max(0, Math.min(1, o.hp / (o.mhp || 1))))}%</b></div>`).join('')
    + `<div class="row" style="justify-content:flex-end"><button class="btn" data-mp="leave">파티 나가기</button></div>`
    : `<div class="row" style="color:#8d82b4">파티가 없습니다. 최대 4명까지 함께할 수 있습니다.</div>`;
  H.openModal?.(`
    <div class="mh"><h3>👥 마을 사람들 <span style="font-size:11px;color:#9fe8b0">${list.length + 1}명 접속</span></h3>
      <button class="x" id="mClose">✕</button></div>
    <div class="sec">내 파티 ${NET.party.length}/4</div>
    ${partyHtml}
    <div class="sec">채팅</div>
    <div class="row"><span style="flex:1;font-size:9px;color:#8d82b4">Enter로 채팅 · /p 로 파티 채팅</span>
      <button class="btn" data-mp="chat">채팅 열기</button></div>
    <div class="sec">접속 중인 모험가</div>
    ${rows}
    <div style="font-size:9px;color:#8d82b4;margin-top:8px">거래와 결투는 둘 다 마을에 있을 때만 됩니다. 결투는 같은 스펙(체력 1000, 기본 공격·순간이동만)으로 겨룹니다.</div>
    <div class="row" style="justify-content:flex-end;margin-top:8px"><button class="btn" data-mp="rank">랭킹</button></div>
  `);
  bindModalActions();
}

function bindModalActions() {
  const box = document.getElementById('modalBox');
  if (!box) return;
  const close = box.querySelector('#mClose');
  if (close) close.onclick = () => H.closeModal?.();
  box.querySelectorAll('[data-mp]').forEach(b => {
    b.onclick = () => {
      const v = b.dataset.mp;
      if (v === 'chat') { H.closeModal?.(); setTimeout(() => chatOpen(), 60); return; }
      if (v === 'leave') { send({ t: 'pleave' }); H.closeModal?.(); return; }
      if (v === 'rank') { openRank(); return; }
      const id = v.slice(1), kind = v[0];
      if (kind === 'p') send({ t: 'pinv', to: id });
      else if (kind === 't') send({ t: 'treq', to: id });
      else if (kind === 'd') send({ t: 'dreq', to: id });
      H.toast?.(kind === 'p' ? '파티 초대를 보냈습니다' : kind === 't' ? '거래를 신청했습니다' : '결투를 신청했습니다', 1800);
    };
  });
}

export async function openRank() {
  H.openModal?.(`<div class="mh"><h3>🏆 랭킹</h3><button class="x" id="mClose">✕</button></div>
    <div class="row" style="color:#8d82b4">불러오는 중…</div>`);
  const close = document.querySelector('#modalBox #mClose');
  if (close) close.onclick = () => H.closeModal?.();
  let lv = [], pvp = [];
  try {
    const [a, b] = await Promise.all([
      fetch('https://arcane-tower-town.arcanetower.workers.dev/api/rank', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' }).then(r => r.json()).catch(() => ({})),
      fetch('https://arcane-tower-town.arcanetower.workers.dev/api/pvprank', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' }).then(r => r.json()).catch(() => ({})),
    ]);
    lv = (a && a.list) || []; pvp = (b && b.list) || [];
  } catch {}
  const mine = Session.auth && Session.auth.name;
  const lvRows = lv.map((o, i) => `<div class="row"${o.n === mine ? ' style="background:rgba(255,226,122,.1)"' : ''}>
      <span style="width:20px;color:#8d82b4">${i + 1}</span><span style="flex:1">${esc(o.n)}</span>
      <span style="color:#8d82b4;font-size:9px">Lv.${o.lv} · ${o.fl}F · 지하 ${o.ud}</span></div>`).join('')
    || `<div class="row" style="color:#8d82b4">기록이 없습니다.</div>`;
  const pvRows = pvp.map((o, i) => `<div class="row"${o.n === mine ? ' style="background:rgba(255,226,122,.1)"' : ''}>
      <span style="width:20px;color:#8d82b4">${i + 1}</span><span style="flex:1">${esc(o.n)}</span>
      <b style="color:#ffcf6e">${o.r}</b><span style="color:#8d82b4;font-size:9px">${o.w}승 ${o.l}패</span></div>`).join('')
    || `<div class="row" style="color:#8d82b4">아직 결투 기록이 없습니다.</div>`;
  H.openModal?.(`
    <div class="mh"><h3>🏆 랭킹</h3><button class="x" id="mClose">✕</button></div>
    <div class="sec">탑 · 지하 최고 기록</div>${lvRows}
    <div class="sec">PvP 점수</div>${pvRows}
  `);
  const c2 = document.querySelector('#modalBox #mClose');
  if (c2) c2.onclick = () => H.closeModal?.();
}

// ---------------------------------------------------------------- 거래
function tradeDone(m) {
  const give = m.give || {}, get = m.get || {};
  const S = H.state();
  const ids = new Set((give.items || []).map(it => it.id));
  const inv = S.inventory;
  for (let i = inv.length - 1; i >= 0; i--) if (ids.has(inv[i].id)) inv.splice(i, 1);
  S.gold = Math.max(0, S.gold - (give.gold | 0));
  let n = 0;
  for (const it of get.items || []) {
    const ni = itemFromServer(it);
    if (!ni) continue;
    if (!ni.name) ni.name = '거래 장비';
    ni.id = (S.nextItemId ? S.nextItemId() : Date.now() % 1e9 + n);
    inv.push(ni); n++;
  }
  S.gold += Math.max(0, get.gold | 0);
  NET.tr = null;
  H.closeModal?.();
  H.recalc?.();
  H.save?.();
  H.toast?.(`${m.nick || '상대'} 님과 거래 완료 · 장비 ${n}개`, 3000);
  H.flash?.(0.25, '#ffcf6e');
}

function openTrade() {
  const T = NET.tr;
  if (!T) return;
  const S = H.state();
  const mine = T.mine.map(id => S.inventory.find(it => it.id === id)).filter(Boolean);
  const cell = (it, act) => `<button class="btn" data-tr="${act}" style="text-align:left;border-color:${RAR_C[it.rarity] || '#8d9be0'};display:block;width:100%;margin-bottom:3px">
      <span style="color:${RAR_C[it.rarity] || '#fff'}">${esc(it.name)}${it.up ? ' +' + it.up : ''}</span>
      <span style="color:#8d82b4;font-size:9px"> · ${'★'.repeat((it.rarity | 0) + 1)}</span></button>`;
  const theirs = (T.their.items || []).map(it => {
    const c = RAR_C[Math.max(0, Math.min(5, it.r | 0))] || '#fff';
    const nm = it.n || (it.slot === 'staff' ? '지팡이' : it.slot === 'robe' ? '로브' : it.slot === 'ring' ? '반지' : '장비');
    return `<div class="row"><span style="color:${c}">${esc(nm)}${it.up ? ' +' + it.up : ''}</span><span style="color:#8d82b4;font-size:9px">${(it.a && it.a.atk) || 0} 공격</span></div>`;
  }).join('') || `<div class="row" style="color:#8d82b4">아직 없습니다</div>`;
  const room = S.inventory.length - mine.length + (T.their.items || []).length <= 24;
  H.openModal?.(`
    <div class="mh"><h3>🤝 ${esc(T.nick)} 님과 거래 ${T.okMe ? '<span style="color:#7ee8a0;font-size:11px">· 확정</span>' : ''}${T.okThem ? '<span style="color:#7ee8a0;font-size:11px"> · 상대 확정</span>' : ''}</h3>
      <button class="x" id="mClose">✕</button></div>
    <div class="sec">내가 줄 것 (${mine.length}/8)</div>
    ${mine.map(it => cell(it, 'out:' + it.id)).join('') || `<div class="row" style="color:#8d82b4">아래 가방에서 장비를 눌러 올리세요</div>`}
    <div class="row"><span>골드</span><b style="color:#ffcf6e">${T.gold.toLocaleString()}</b></div>
    <div class="row">${[1000, 10000, 100000].map(v => `<button class="btn" data-tr="g${v}">+${v.toLocaleString()}</button>`).join('')}
      <button class="btn" data-tr="g0">0</button></div>
    <div class="sec">가방 → 올리기</div>
    ${S.inventory.filter(it => !T.mine.includes(it.id)).map(it => cell(it, 'in:' + it.id)).join('') || `<div class="row" style="color:#8d82b4">가방이 비었습니다</div>`}
    <div class="sec">${esc(T.nick)} 님이 줄 것</div>
    ${theirs}
    <div class="row"><span>받을 골드</span><b style="color:#ffcf6e">${(T.their.gold || 0).toLocaleString()}</b></div>
    <div class="row" style="justify-content:flex-end;margin-top:8px">
      <button class="btn gold" data-tr="ok" ${T.okMe || !room ? 'disabled' : ''}>${T.okMe ? '확정됨' : '확정'}</button>
      <button class="btn" data-tr="cancel">취소</button>
    </div>
    ${room ? '' : '<div class="row" style="color:#ff9d8a;font-size:9px">가방 칸이 모자랍니다</div>'}
  `);
  const close = document.querySelector('#modalBox #mClose');
  if (close) close.onclick = () => { send({ t: 'tcancel' }); H.closeModal?.(); };
  document.querySelectorAll('#modalBox [data-tr]').forEach(b => {
    b.onclick = () => {
      const v = b.dataset.tr;
      if (!NET.tr) return;
      if (v === 'cancel') { send({ t: 'tcancel' }); return; }
      if (v === 'ok') { send({ t: 'tok' }); return; }
      if (v[0] === 'g') {
        const T2 = NET.tr, val = +v.slice(1);
        T2.gold = val ? Math.min(S.gold, T2.gold + val) : 0;
        sendOffer(); openTrade(); return;
      }
      const [kind, idStr] = v.split(':');
      const id = +idStr;
      const T2 = NET.tr;
      if (kind === 'in' && !T2.mine.includes(id)) {
        if (T2.mine.length >= 8) { H.toast?.('한 번에 8개까지 올릴 수 있습니다', 1600); return; }
        T2.mine.push(id);
      } else if (kind === 'out') T2.mine = T2.mine.filter(x => x !== id);
      T2.okMe = false; T2.okThem = false;
      sendOffer(); openTrade();
    };
  });
}

function sendOffer() {
  const T = NET.tr, S = H.state();
  if (!T) return;
  T.mine = T.mine.filter(id => S.inventory.some(it => it.id === id));
  const items = T.mine.map(id => itemToServer(S.inventory.find(it => it.id === id))).filter(Boolean);
  send({ t: 'toff', items, gold: Math.max(0, Math.min(S.gold, T.gold | 0)) });
}

// ---------------------------------------------------------------- 바깥에서 쓰는 동작
export function inviteByName(name) {
  const n = String(name || '').trim();
  if (!n) return false;
  return send({ t: 'pinv', name: n });
}
export function requestDuel(id) { return send({ t: 'dreq', to: id }); }
export function leaveParty() { return send({ t: 'pleave' }); }
export const onlineCount = () => Object.keys(NET.pl).length + (NET.on ? 1 : 0);
export const teammates = () => NET.party.filter(id => id !== NET.me).map(id => NET.pl[id]).filter(Boolean);
