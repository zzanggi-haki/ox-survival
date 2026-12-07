// 참가자 폰: 입장(꾸미기) → 대기 → 조이스틱 → 관객석 → 결과
import { createNet, chAll, chPlayer, throttle } from './net.js';
import { COLORS, EYES, HATS, cleanLook, cleanName, ballHTML, esc } from './looks.js';

const $ = (id) => document.getElementById(id);
const room = (new URLSearchParams(location.search).get('r') || '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 6);
// 탭마다 따로 기억(sessionStorage): 새로고침해도 같은 캐릭터, 한 컴퓨터에서 탭 여러 개로 시험도 가능
const STORE = `ox:me:${room}`;

let me = (() => { try { return JSON.parse(sessionStorage.getItem(STORE) || 'null'); } catch { return null; } })();
const id = me?.id || (crypto.randomUUID?.() || String(Math.random())).replace(/[^a-z0-9]/gi, '').slice(0, 16);
let look = cleanLook(me?.look || { color: COLORS[Math.floor(Math.random() * COLORS.length)], eye: 'dot', hat: 'none' });
let name = me?.name || '';
let joined = !!me?.joined;
let tab = 'color';

let net, all, mine;
let state = {}, my = { status: null }, counts = { o: 0, x: 0 }, roster = [];
let endsAt = 0, qtime = 10;

function save() { sessionStorage.setItem(STORE, JSON.stringify({ id, name, look, joined })); }

function show(sec) {
  for (const s of ['sEntry', 'sWait', 'sPlay', 'sOut', 'sEnd']) $(s).classList.toggle('hide', s !== sec);
  document.body.classList.toggle('out', sec === 'sOut');
  document.querySelector('meta[name=theme-color]').content = sec === 'sOut' ? '#2b2160' : '#eaf5ff';
}

// ---------------- 입장 ----------------
function renderEntry() {
  $('pv').innerHTML = ballHTML(look, 88, 'bob');
  $('pvName').textContent = name || '이름';
  [...$('tabs').children].forEach((b) => b.classList.toggle('on', b.dataset.t === tab));
  if (tab === 'color') $('opts').innerHTML = `<div class="sw">${COLORS.map((c) => `<button data-v="${c}" class="${c === look.color ? 'on' : ''}" style="background:${c}" aria-label="색"></button>`).join('')}</div>`;
  else {
    const list = tab === 'eye' ? EYES : HATS;
    $('opts').innerHTML = `<div class="opts">${list.map(([k, n]) => `<button class="opt ${look[tab] === k ? 'on' : ''}" data-v="${k}">${ballHTML({ ...look, [tab]: k }, 40)}${n}</button>`).join('')}</div>`;
  }
  $('joinBtn').disabled = !name.trim();
}
$('name').addEventListener('input', (e) => { name = e.target.value; $('pvName').textContent = name || '이름'; $('joinBtn').disabled = !name.trim(); });
$('tabs').onclick = (e) => { const b = e.target.closest('button'); if (b) { tab = b.dataset.t; renderEntry(); } };
$('opts').onclick = (e) => {
  const b = e.target.closest('button'); if (!b) return;
  if (tab === 'color') look.color = b.dataset.v; else look[tab] = b.dataset.v;
  look = cleanLook(look); renderEntry();
};
$('joinBtn').onclick = async () => {
  name = cleanName(name); joined = true; save();
  await connect();
  hello();
  render();
};
$('relook').onclick = () => { $('name').value = name; show('sEntry'); renderEntry(); };

// ---------------- 연결 ----------------
let helloTimer = null;
async function connect() {
  if (net) return;
  net = await createNet();
  all = net.channel(chAll(room));
  mine = net.channel(chPlayer(room, id));
  all.on(onAll); mine.on(onMine);
  await Promise.all([all.ready, mine.ready]);
}
function hello() {
  all.send({ t: 'hello', id, name, look });
  // 강사 화면이 아직 못 받았으면(늦게 열림·끊김) 다시 인사
  clearInterval(helloTimer);
  helloTimer = setInterval(() => { if (!my.status) all.send({ t: 'hello', id, name, look }); }, 2500);
}
function onAll(m) {
  if (!m) return;
  if (m.t === 'state') {
    state = m; qtime = m.qtime || 10;
    endsAt = performance.now() + (m.left || 0) * 1000;
    render();
  } else if (m.t === 'roster') { roster = m.list || []; renderWait(); }
  else if (m.t === 'counts') { counts = { o: m.o | 0, x: m.x | 0 }; renderOut(); }
}
function onMine(m) {
  if (!m) return;
  if (m.t === 'me') { my = m; render(); }
  if (m.t === 'kicked') { joined = false; save(); my = { status: 'kicked' }; render(); }
}

// ---------------- 화면 ----------------
function render() {
  if (!room) { show('sEnd'); $('endBox').innerHTML = '<h2>방 주소가 없어요</h2><div class="note">강사 화면의 QR을 다시 찍어 주세요</div>'; return; }
  if (!joined) { show('sEntry'); renderEntry(); return; }
  const st = my.status;
  if (st === 'kicked') { show('sEnd'); $('endBox').innerHTML = '<h2>대기실에서 빠졌어요</h2><div class="note">다시 들어오려면 QR을 다시 찍어 주세요</div>'; sessionStorage.removeItem(STORE); return; }
  if (!st) { show('sWait'); renderWait('연결하는 중…'); return; }
  if (state.phase === 'result' || st === 'result') { show('sEnd'); renderEnd(); return; }
  if (st === 'lobby') { show('sWait'); renderWait(); return; }
  if (st === 'play') { show('sPlay'); renderPlay(); return; }
  show('sOut'); renderOut();
}
function renderWait(title) {
  if ($('sWait').classList.contains('hide')) return;
  $('wBall').innerHTML = ballHTML(look, 100, 'bob');
  $('wTitle').textContent = title || `${name}님, 입장 완료!`;
  $('chips').innerHTML = roster.slice(-12).map((r) => `<div class="chip">${ballHTML(r.l, 18)}${esc(r.n)}</div>`).join('') + (roster.length > 12 ? `<div class="chip" style="padding-left:10px">+${roster.length - 12}명</div>` : '');
}
function hearts(n, max) { return '❤️'.repeat(Math.max(0, n)) + '🤍'.repeat(Math.max(0, (max || 2) - n)); }
function renderPlay() {
  $('mBall').innerHTML = ballHTML(look, 30); $('mName').textContent = name;
  $('knob').style.background = look.color;
  $('mLives').textContent = hearts(my.lives, my.maxLives);
  $('pqNo').textContent = `ROUND ${state.round || '-'} / ${state.total || '-'}`;
  const w = $('where');
  if (state.phase === 'ready') { $('pqT').textContent = '준비! 곧 문제가 나와요'; w.className = 'where'; w.textContent = '가운데에서 출발!'; }
  else if (state.phase === 'question') {
    $('pqT').textContent = state.q || '';
    const z = my.zone;
    w.className = 'where' + (z ? ' ' + z.toLowerCase() : '');
    w.textContent = state.paused ? '잠깐 멈춤' : z ? `${z} 구역 안에 있어요` : '아직 구역 밖이에요';
  } else if (state.phase === 'reveal') {
    $('pqT').textContent = state.q || '';
    const ok = my.zone === state.answer;
    w.className = 'where ' + (state.allWrong ? '' : ok ? 'good' : 'bad');
    w.textContent = state.allWrong ? `정답은 ${state.answer}! 모두 틀려서 하트는 그대로` : ok ? `정답 ${state.answer}! 살아남았어요` : `정답은 ${state.answer}… 하트 하나 잃었어요`;
  }
  $('joy').classList.toggle('lock', state.phase !== 'question' || state.paused);
}
function renderOut() {
  if ($('sOut').classList.contains('hide')) return;
  $('oBall').innerHTML = ballHTML(look, 48);
  if (my.status === 'watch' || my.status === 'full') {
    $('oTitle').textContent = '🏟️ 관객석에서 응원해요';
    $('oSub').textContent = my.status === 'full' ? '자리가 다 찼어요. 다음 판을 노려 보세요!' : '게임이 이미 시작됐어요. 다음 판부터 참가!';
  } else { $('oTitle').textContent = '🏟️ 관객석으로 이동!'; $('oSub').textContent = `${name}님 · ${my.outRound ? `${my.outRound - 1}라운드까지 생존` : ''}`; }
  $('oNo').textContent = state.round ? `지금 문제 · ROUND ${state.round}/${state.total}` : '곧 시작해요';
  $('oQ').textContent = state.phase === 'question' || state.phase === 'reveal' ? (state.q || '') : '다음 문제를 기다리는 중';
  const t = counts.o + counts.x;
  const po = t ? Math.round((counts.o / t) * 100) : 50;
  $('oO').style.width = po + '%'; $('oX').style.width = 100 - po + '%';
  $('oO').textContent = `O ${counts.o}명`; $('oX').textContent = `X ${counts.x}명`;
  $('oAlive').textContent = state.phase === 'reveal' ? `정답은 ${state.answer}! · 생존 ${state.alive}명` : `생존 ${state.alive ?? '-'}명`;
}
function renderEnd() {
  const r = (state.results || []).find((x) => x.id === id);
  const top = (state.results || []).filter((x) => x.winner);
  const medal = (k) => (k === 1 ? '🥇' : k === 2 ? '🥈' : k === 3 ? '🥉' : '');
  $('endBox').innerHTML = `
    <div style="font-size:48px">🏆</div><h2>게임 끝!</h2>
    ${r ? `<div class="card2">${ballHTML(look, 48)}<div><b>${r.winner ? '끝까지 생존! 우승 🎉' : `${r.outRound - 1}라운드 생존`}</b><small>${state.results.length}명 중 ${r.rank}등 · 맞힌 문제 ${r.correct}개</small></div></div>`
      : '<div class="note">이번 판은 관객으로 함께했어요</div>'}
    <div class="note">${top.length > 1 ? `공동 우승 ${top.length}명` : '최후의 생존자'}</div>
    <div class="chips">${(top.length ? top : (state.results || []).slice(0, 3)).slice(0, 8).map((x) => `<div class="chip">${ballHTML(x.look, 18)}${esc(x.name)} ${medal(x.rank)}</div>`).join('')}</div>
    <div class="note">강사가 한 판 더 하면 자동으로 대기실로 돌아가요</div>
    <div class="big" style="width:100%;margin-top:6px"><button class="rbtn y" data-k="clap" style="height:90px;color:var(--ink)"><em style="font-size:34px">👏</em>박수</button><button class="rbtn" data-k="cheer" style="height:90px"><em style="font-size:34px">📣</em>응원</button></div>`;
}

// 타이머 막대 (화면에서 부드럽게)
(function bar() {
  if (!$('sPlay').classList.contains('hide')) {
    const left = state.paused ? (state.left || 0) : Math.max(0, (endsAt - performance.now()) / 1000);
    const f = state.phase === 'question' ? left / qtime : state.phase === 'ready' ? 1 : 0;
    $('pBar').style.width = Math.max(0, Math.min(1, f)) * 100 + '%';
  }
  requestAnimationFrame(bar);
})();

// ---------------- 조이스틱 ----------------
const sendIn = throttle((x, y) => mine?.send({ t: 'in', x: Math.round(x * 100) / 100, y: Math.round(y * 100) / 100 }), 500); // 1초에 최대 2번
let lastSent = [0, 0];
function setStick(x, y) {
  const k = $('knob'), joy = $('joy');
  const R = joy.clientWidth * 0.32;
  k.style.transform = `translate(${x * R}px,${-y * R}px)`;
  // 방향이 조금이라도 바뀌었을 때만 보냄 (무료 한도 절약)
  if (Math.abs(x - lastSent[0]) > 0.12 || Math.abs(y - lastSent[1]) > 0.12 || (x === 0 && y === 0 && (lastSent[0] || lastSent[1]))) {
    lastSent = [x, y]; sendIn(x, y);
  }
}
(function joystick() {
  const joy = $('joy');
  let active = null;
  const at = (e) => {
    const r = joy.getBoundingClientRect();
    let x = (e.clientX - (r.left + r.width / 2)) / (r.width * 0.32);
    let y = -(e.clientY - (r.top + r.height / 2)) / (r.height * 0.32);
    const m = Math.hypot(x, y); if (m > 1) { x /= m; y /= m; }
    return [x, y];
  };
  joy.addEventListener('pointerdown', (e) => { active = e.pointerId; joy.setPointerCapture(e.pointerId); setStick(...at(e)); e.preventDefault(); });
  joy.addEventListener('pointermove', (e) => { if (e.pointerId === active) setStick(...at(e)); });
  const end = (e) => { if (e.pointerId === active) { active = null; setStick(0, 0); } };
  joy.addEventListener('pointerup', end); joy.addEventListener('pointercancel', end);
})();
document.addEventListener('touchmove', (e) => { if (e.target.closest?.('.pad')) e.preventDefault(); }, { passive: false });

// ---------------- 리액션 ----------------
let lastReact = 0;
document.addEventListener('click', (e) => {
  const b = e.target.closest('.rbtn'); if (!b) return;
  const now = Date.now(); if (now - lastReact < 1000) return;
  lastReact = now; mine?.send({ t: 'react', k: b.dataset.k });
  b.classList.add('pop'); setTimeout(() => b.classList.remove('pop'), 150);
  navigator.vibrate?.(15);
});

// ---------------- 시작 ----------------
(async function init() {
  $('name').value = name;
  render();
  if (joined && room) { await connect(); hello(); }
  document.addEventListener('visibilitychange', () => { if (!document.hidden && joined && all) { my.status = null; hello(); render(); } });
})();
window.__ox = { setStick, get my() { return my; }, get state() { return state; }, id }; // 시험용
