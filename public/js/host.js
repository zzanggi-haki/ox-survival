// 강사 화면: 관리자 → 대기실 → 플레이(3D) → 결과. 게임 계산과 판정은 모두 여기서 합니다.
import { createNet, chAll, chPlayer } from './net.js';
import { createScene } from './scene.js';
import { cleanLook, cleanName, ballHTML, esc } from './looks.js';
import {
  MAP, SPEEDS, REVEAL_SEC, EXPLAIN_EXTRA, READY_SEC, DEFAULT_SETTINGS,
  cleanSettings, cleanQuiz, parsePasted, zoneOf, lanePositions, step, judge, isOver, rank,
} from './game.js';

const $ = (id) => document.getElementById(id);
const SNAP_KEY = 'ox:host-snapshot';
const LOCAL_SETS = 'ox:sets';

const SAMPLE = {
  name: '아이스브레이킹 상식',
  quizzes: [
    ['문어의 심장은 1개다', 'X', '심장이 3개예요. 아가미용 2개, 온몸용 1개'],
    ['바나나는 식물학적으로 베리(장과)다', 'O', '딸기는 오히려 베리가 아니에요'],
    ['만리장성은 우주에서 맨눈으로 보인다', 'X', '지구 궤도에서도 맨눈으로는 거의 안 보여요'],
    ['사람의 뼈는 성인 기준 206개다', 'O', '아기 때는 약 300개, 자라며 붙어요'],
    ['금붕어의 기억력은 3초다', 'X', '몇 달까지 기억한다는 실험이 있어요'],
    ['번개는 같은 곳에 두 번 칠 수 있다', 'O', '높은 건물은 1년에 수십 번도 맞아요'],
    ['꿀은 아주 오래 두어도 잘 상하지 않는다', 'O', '수분이 적고 산성이라 세균이 자라기 어려워요'],
    ['펭귄은 북극에 산다', 'X', '펭귄은 대부분 남반구에 살아요'],
    ['토마토는 식물학적으로 열매(과일)다', 'O', '씨가 든 열매라서 식물학적으로는 과일이에요'],
    ['훈민정음을 만든 임금은 세종대왕이다', 'O', '1443년에 만들고 1446년에 펴냈어요'],
  ].map(([q, a, ex]) => ({ q, a, ex })),
  settings: { ...DEFAULT_SETTINGS },
};

// ---------------- 상태 ----------------
const S = {
  phase: 'admin',          // admin | lobby | ready | question | reveal | result
  room: null,
  setName: SAMPLE.name,
  quizzes: SAMPLE.quizzes.map((q) => ({ ...q })),
  settings: { ...SAMPLE.settings },
  order: [], round: 0, total: 0,
  endsAt: 0, pausedLeft: null,
  answer: null, lastJudge: null, results: null,
};
const players = new Map(); // id -> player
let net = null, all = null, scene = null;

// ---------------- 퀴즈 세트 저장 ----------------
const hostKey = (() => {
  const m = location.hash.match(/k=([^&]+)/);
  if (m) { sessionStorage.setItem('ox:key', decodeURIComponent(m[1])); history.replaceState(null, '', location.pathname); }
  return sessionStorage.getItem('ox:key') || '';
})();
let serverStore = false;

async function api(method, path, body) {
  const r = await fetch(path, { method, headers: { 'Content-Type': 'application/json', 'x-host-key': hostKey }, body: body ? JSON.stringify(body) : undefined });
  if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || r.status);
  return r.json();
}
function localSets() { try { return JSON.parse(localStorage.getItem(LOCAL_SETS) || '{}'); } catch { return {}; } }
async function listSets() {
  try { const r = await api('GET', '/api/sets'); serverStore = true; return r.sets; } catch { serverStore = false; return Object.keys(localSets()); }
}
async function loadSet(name) {
  if (serverStore) return api('GET', `/api/sets?name=${encodeURIComponent(name)}`);
  return localSets()[name];
}
async function saveSet(set) {
  if (serverStore) return api('PUT', '/api/sets', set);
  const all = localSets(); all[set.name] = set; localStorage.setItem(LOCAL_SETS, JSON.stringify(all));
}
async function deleteSet(name) {
  if (serverStore) return api('DELETE', `/api/sets?name=${encodeURIComponent(name)}`);
  const all = localSets(); delete all[name]; localStorage.setItem(LOCAL_SETS, JSON.stringify(all));
}

// ---------------- 관리자 화면 ----------------
function renderQuizzes() {
  $('ql').innerHTML = S.quizzes.map((q, i) => `
    <div class="qi" data-i="${i}">
      <span class="n">${i + 1}</span>
      <div><input class="q" value="${esc(q.q)}" placeholder="문제를 쓰세요" maxlength="80"><input class="ex" value="${esc(q.ex)}" placeholder="해설 (선택) — 정답 공개 때 보여 줘요" maxlength="80"></div>
      <div class="ox"><button class="o ${q.a === 'O' ? 'on' : ''}" data-a="O">O</button><button class="x ${q.a === 'X' ? 'on' : ''}" data-a="X">X</button></div>
      <button class="del" title="삭제">×</button>
    </div>`).join('') || '<p class="msg">문제가 없어요. ＋ 문제 추가를 눌러 주세요.</p>';
  renderSettings();
}
function renderSettings() {
  const s = S.settings;
  $('maxR').value = s.maxPlayers; $('maxV').textContent = `${s.maxPlayers}명`;
  [...$('speedSeg').children].forEach((b) => b.classList.toggle('on', b.dataset.v === s.speed));
  $('livesV').textContent = `❤️ ${s.lives}`;
  $('roundsV').textContent = s.rounds;
  const usable = S.quizzes.filter((q) => q.q).length;
  $('roundHint').textContent = usable < s.rounds ? `· 문제가 ${usable}개라 ${usable}라운드만 진행` : '';
  $('exTg').classList.toggle('on', s.showExplain);
  $('openGame').disabled = usable < 1;
}
$('ql').addEventListener('input', (e) => {
  const row = e.target.closest('.qi'); if (!row) return;
  const q = S.quizzes[+row.dataset.i];
  if (e.target.classList.contains('q')) q.q = e.target.value;
  if (e.target.classList.contains('ex')) q.ex = e.target.value;
  renderSettings();
});
$('ql').addEventListener('click', (e) => {
  const row = e.target.closest('.qi'); if (!row) return;
  const i = +row.dataset.i;
  if (e.target.dataset.a) { S.quizzes[i].a = e.target.dataset.a; renderQuizzes(); }
  if (e.target.classList.contains('del')) { S.quizzes.splice(i, 1); renderQuizzes(); }
});
$('addQ').onclick = () => { S.quizzes.push({ q: '', a: 'O', ex: '' }); renderQuizzes(); $('ql').lastElementChild?.querySelector('.q')?.focus(); };
$('shuffleQ').onclick = () => { S.quizzes.sort(() => Math.random() - 0.5); renderQuizzes(); };
$('newSet').onclick = () => { S.setName = ''; $('setName').value = ''; S.quizzes = [{ q: '', a: 'O', ex: '' }]; renderQuizzes(); };
$('pasteQ').onclick = () => { $('pasteTa').value = ''; $('pasteDlg').showModal(); };
$('pasteCancel').onclick = () => $('pasteDlg').close();
$('pasteAppend').onclick = () => { S.quizzes.push(...parsePasted($('pasteTa').value)); $('pasteDlg').close(); renderQuizzes(); };
$('pasteReplace').onclick = () => { const qs = parsePasted($('pasteTa').value); if (qs.length) S.quizzes = qs; $('pasteDlg').close(); renderQuizzes(); };
$('maxR').oninput = (e) => { S.settings.maxPlayers = +e.target.value; renderSettings(); };
$('speedSeg').onclick = (e) => { const b = e.target.closest('button'); if (b) { S.settings.speed = b.dataset.v; renderSettings(); } };
document.querySelectorAll('.step button').forEach((b) => b.onclick = () => {
  const k = b.dataset.k; S.settings[k] += +b.dataset.d; S.settings = cleanSettings(S.settings); renderSettings();
});
$('exTg').onclick = () => { S.settings.showExplain = !S.settings.showExplain; renderSettings(); };
$('setName').oninput = (e) => { S.setName = e.target.value; };

async function refreshSetList(select) {
  const names = await listSets();
  $('storeInfo').textContent = serverStore ? '퀴즈 세트는 서버에 저장돼요 (다른 컴퓨터에서도 불러오기 가능)'
    : '퀴즈 세트는 이 브라우저에 저장돼요 (서버 저장은 강사 키가 붙은 링크로 열었을 때)';
  $('setSel').innerHTML = '<option value="">저장된 세트 불러오기…</option>' + names.map((n) => `<option ${n === select ? 'selected' : ''}>${esc(n)}</option>`).join('');
}
$('setSel').onchange = async (e) => {
  if (!e.target.value) return;
  try {
    const set = await loadSet(e.target.value);
    S.setName = set.name; S.quizzes = (set.quizzes || []).map(cleanQuiz); S.settings = cleanSettings(set.settings);
    $('setName').value = S.setName; renderQuizzes(); $('setMsg').textContent = `"${set.name}" 불러옴`;
  } catch (err) { $('setMsg').textContent = '불러오지 못했어요: ' + err.message; }
};
$('saveSet').onclick = async () => {
  const name = (S.setName || '').trim();
  if (!name) { $('setMsg').textContent = '세트 이름을 먼저 써 주세요'; $('setName').focus(); return; }
  try {
    await saveSet({ name, quizzes: S.quizzes.map(cleanQuiz).filter((q) => q.q), settings: cleanSettings(S.settings) });
    $('setMsg').textContent = `"${name}" 저장했어요`; refreshSetList(name);
  } catch (err) { $('setMsg').textContent = '저장하지 못했어요: ' + err.message; }
};
$('delSet').onclick = async () => {
  const name = $('setSel').value; if (!name) { $('setMsg').textContent = '지울 세트를 위 목록에서 고르세요'; return; }
  try { await deleteSet(name); $('setMsg').textContent = `"${name}" 삭제했어요`; refreshSetList(); } catch (err) { $('setMsg').textContent = err.message; }
};

// ---------------- 연결 ----------------
async function ensureNet() {
  if (!net) {
    net = await createNet();
    $('netInfo').textContent = net.mode === 'supabase' ? '실시간 연결: Supabase' : '실시간 연결: 로컬 모드 (같은 컴퓨터의 브라우저 탭끼리만 됩니다. 폰으로 하려면 Supabase 연결 필요)';
  }
  return net;
}
function openRoom(room) {
  S.room = room;
  all = net.channel(chAll(room));
  all.on(onAllMsg);
}
const roomCode = () => Array.from({ length: 4 }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ'[Math.floor(Math.random() * 24)]).join('');
const joinURL = () => `${location.origin}/?r=${S.room}`;

function onAllMsg(m) {
  if (!m || m.t !== 'hello' || typeof m.id !== 'string' || !/^[a-z0-9]{6,20}$/i.test(m.id)) return;
  let p = players.get(m.id);
  if (!p) {
    if (S.phase === 'admin') return;
    const inGame = !['lobby'].includes(S.phase);
    const count = [...players.values()].filter((x) => !x.watcher).length;
    p = {
      id: m.id, name: cleanName(m.name), look: cleanLook(m.look),
      watcher: inGame || count >= S.settings.maxPlayers,
      full: !inGame && count >= S.settings.maxPlayers,
      alive: false, lives: 0, maxLives: S.settings.lives, correct: 0, outRound: null,
      x: 0, z: 0, vx: 0, vz: 0, ix: 0, iy: 0, zone: null, lastReact: 0, _me: '',
    };
    if (!p.watcher) { p.alive = true; p.lives = S.settings.lives; const pos = randomLobbySpot(); p.x = pos.x; p.z = pos.z; }
    players.set(p.id, p);
    p.ch = net.channel(chPlayer(S.room, p.id));
    p.ch.on((msg) => onPlayerMsg(p, msg));
    rosterChanged();
  } else {
    p.name = cleanName(m.name); p.look = cleanLook(m.look);
    if (!p.ch) { p.ch = net.channel(chPlayer(S.room, p.id)); p.ch.on((msg) => onPlayerMsg(p, msg)); }
  }
  p.lastSeen = Date.now();
  p.ch.ready.then(() => { p._me = ''; sendMe(p); sendStateTo(); });
}
function randomLobbySpot() { return { x: (Math.random() - 0.5) * 14, z: (Math.random() - 0.5) * 9 }; }

function onPlayerMsg(p, m) {
  if (!m) return;
  p.lastSeen = Date.now();
  if (m.t === 'in') {
    const x = Number(m.x), y = Number(m.y);
    p.ix = Number.isFinite(x) ? Math.max(-1, Math.min(1, x)) : 0;
    p.iy = Number.isFinite(y) ? Math.max(-1, Math.min(1, y)) : 0;
  } else if (m.t === 'react') {
    const now = Date.now();
    if ((!p.alive || p.watcher || S.phase === 'result') && now - p.lastReact > 900) {
      p.lastReact = now; scene?.react(p.id, m.k === 'cheer' ? 'cheer' : 'clap');
    }
  }
}

function meStatus(p) {
  if (p.full) return 'full';
  if (p.watcher) return 'watch';
  if (S.phase === 'lobby') return 'lobby';
  if (S.phase === 'result') return 'result';
  return p.alive ? 'play' : 'out';
}
function sendMe(p) {
  if (!p.ch) return;
  const me = { t: 'me', status: meStatus(p), lives: p.lives, maxLives: S.settings.lives, zone: p.alive ? zoneOf(p.x) : null, outRound: p.outRound, correct: p.correct };
  const key = JSON.stringify(me);
  if (key === p._me) return;
  p._me = key; p.ch.send(me);
}

let rosterTimer = null;
function rosterChanged() {
  renderLobby();
  clearTimeout(rosterTimer);
  rosterTimer = setTimeout(() => {
    const list = [...players.values()].filter((p) => !p.watcher).slice(-40).map((p) => ({ n: p.name, l: p.look }));
    all?.send({ t: 'roster', list, count: list.length, max: S.settings.maxPlayers });
  }, 600);
}

function stateMsg() {
  const q = S.order[S.round - 1];
  const left = S.pausedLeft ?? Math.max(0, (S.endsAt - performance.now()) / 1000);
  const ps = [...players.values()].filter((p) => !p.watcher);
  const m = {
    t: 'state', phase: S.phase, round: S.round, total: S.total, left: Math.round(left * 10) / 10,
    paused: S.pausedLeft != null, alive: ps.filter((p) => p.alive).length, players: ps.length,
    speed: S.settings.speed, qtime: SPEEDS[S.settings.speed],
  };
  if (q && ['question', 'reveal'].includes(S.phase)) m.q = q.q;
  if (q && S.phase === 'reveal') { m.answer = q.a; m.allWrong = S.lastJudge?.allWrong; if (S.settings.showExplain && q.ex) m.ex = q.ex; }
  if (S.phase === 'result' && S.results) m.results = S.results;
  return m;
}
function sendStateTo() { all?.send(stateMsg()); }

// ---------------- 진행 ----------------
function setPhase(phase, seconds) {
  S.phase = phase;
  lastCounts = '';
  S.pausedLeft = null;
  S.endsAt = performance.now() + (seconds || 0) * 1000;
  onPhaseUI();
  sendStateTo();
  for (const p of players.values()) sendMe(p);
  saveSnapshot();
}

function startGame() {
  const qs = S.quizzes.map(cleanQuiz).filter((q) => q.q);
  S.total = Math.min(S.settings.rounds, qs.length);
  S.order = qs.slice(0, S.total);
  S.round = 0; S.results = null; S.lastJudge = null;
  for (const p of players.values()) {
    if (p.full) continue;          // 정원 초과로 관객석에 앉은 사람은 계속 관객
    p.watcher = false;
    Object.assign(p, { alive: true, lives: S.settings.lives, maxLives: S.settings.lives, correct: 0, outRound: null, ix: 0, iy: 0, vx: 0, vz: 0 });
  }
  nextRound();
}
function nextRound() {
  S.round += 1;
  const live = [...players.values()].filter((p) => p.alive && !p.watcher);
  lanePositions(live.length).forEach((pos, i) => Object.assign(live[i], pos, { vx: 0, vz: 0 }));
  scene.setHighlight(null);
  setPhase('ready', READY_SEC);
}
function tick() {
  if (S.pausedLeft != null) return;
  const left = (S.endsAt - performance.now()) / 1000;
  if (left > 0) return;
  if (S.phase === 'ready') setPhase('question', SPEEDS[S.settings.speed]);
  else if (S.phase === 'question') reveal();
  else if (S.phase === 'reveal') {
    const ps = [...players.values()].filter((p) => !p.watcher);
    if (isOver(ps, S.round, S.total)) finish(); else nextRound();
  }
}
function reveal() {
  const q = S.order[S.round - 1];
  const ps = [...players.values()].filter((p) => !p.watcher);
  S.lastJudge = judge(ps, q.a, S.round);
  for (const id of S.lastJudge.wrongIds) if (!S.lastJudge.allWrong) scene.flashHit(id);
  scene.setHighlight(q.a);
  const extra = S.settings.showExplain && q.ex ? EXPLAIN_EXTRA : 0;
  setPhase('reveal', REVEAL_SEC + extra);
}
function finish() {
  const ps = [...players.values()].filter((p) => !p.watcher);
  const r = rank(ps);
  S.results = r.map((x) => { const p = players.get(x.id); return { ...x, name: p.name, look: p.look }; });
  scene.setHighlight(null);
  setPhase('result', 0);
}
function skipQuestion() {
  if (S.phase !== 'question' && S.phase !== 'ready') return;
  const ps = [...players.values()].filter((p) => !p.watcher);
  if (isOver(ps, S.round, S.total)) finish(); else nextRound();
}
function togglePause() {
  if (!['ready', 'question', 'reveal'].includes(S.phase)) return;
  if (S.pausedLeft == null) S.pausedLeft = Math.max(0, (S.endsAt - performance.now()) / 1000);
  else { S.endsAt = performance.now() + S.pausedLeft * 1000; S.pausedLeft = null; }
  $('pauseBtn').textContent = S.pausedLeft != null ? '▶ 이어서' : '⏸ 일시정지';
  sendStateTo();
}

// ---------------- 화면 ----------------
function onPhaseUI() {
  const ph = S.phase;
  $('admin').classList.toggle('hide', ph !== 'admin');
  $('stage').classList.toggle('hide', ph === 'admin');
  $('lobby').classList.toggle('hide', ph !== 'lobby');
  $('hud').classList.toggle('hide', !['ready', 'question', 'reveal'].includes(ph));
  $('result').classList.toggle('hide', ph !== 'result');
  $('startBtn').classList.toggle('hide', ph !== 'lobby');
  $('backBtn').classList.toggle('hide', ph !== 'lobby');
  $('pauseBtn').classList.toggle('hide', !['ready', 'question', 'reveal'].includes(ph));
  $('skipBtn').classList.toggle('hide', !['ready', 'question'].includes(ph));
  $('ctrl').classList.toggle('hide', ph === 'result');
  $('pauseBtn').textContent = '⏸ 일시정지';
  if (ph === 'lobby') renderLobby();
  if (['ready', 'question', 'reveal'].includes(ph)) renderHud();
  if (ph === 'result') renderResult();
}
function renderLobby() {
  if (S.phase !== 'lobby') return;
  const ps = [...players.values()].filter((p) => !p.watcher);
  $('cnt').textContent = ps.length; $('cntMax').textContent = `/ 최대 ${S.settings.maxPlayers}명`;
  $('crowd').innerHTML = ps.length ? ps.map((p, i) => `<div class="mem">${ballHTML(p.look, 40, 'bob').replace('style="', `style="animation-delay:${(i * 0.13 % 1.1).toFixed(2)}s;`)}${esc(p.name)}<button class="kick" data-id="${p.id}" title="빼기">×</button></div>`).join('')
    : '<div class="empty">QR을 찍고 들어오면 여기에 캐릭터가 모여요</div>';
  const n = Math.min(S.settings.rounds, S.quizzes.filter((q) => q.q).length);
  $('meta').innerHTML = `<span>${n}라운드</span><span>❤️ 라이프 ${S.settings.lives}</span><span>속도 ${{ slow: '느림', normal: '보통', fast: '빠름' }[S.settings.speed]} · ${SPEEDS[S.settings.speed]}초</span><span>방 ${S.room}</span>`;
  $('startBtn').disabled = ps.length < 2;
  $('startBtn').textContent = ps.length < 2 ? '2명 이상 모이면 시작' : `게임 시작 ▶ (${ps.length}명)`;
}
$('crowd').addEventListener('click', (e) => {
  const id = e.target.dataset?.id; if (!id) return;
  const p = players.get(id); if (!p) return;
  p.ch?.send({ t: 'kicked' }); p.ch?.close(); players.delete(id); rosterChanged();
});
function renderHud() {
  const q = S.order[S.round - 1];
  $('hRound').textContent = S.round; $('hTotal').textContent = `/ ${S.total}`;
  $('hNo').textContent = S.phase === 'ready' ? `ROUND ${S.round} · 준비!` : `Q${S.round}`;
  $('hQ').textContent = S.phase === 'ready' ? '가운데에서 출발합니다' : q.q;
  const b = $('banner');
  const ex = $('explain'), n2 = $('note2');
  if (S.phase === 'reveal') {
    b.textContent = `정답은 ${q.a}!`; b.className = 'banner show ' + (q.a === 'O' ? 'o' : 'x');
    const showEx = S.settings.showExplain && q.ex;
    ex.textContent = showEx ? '💡 ' + q.ex : ''; ex.classList.toggle('hide', !showEx);
    n2.textContent = S.lastJudge?.allWrong ? '모두 틀려서 이번엔 아무도 하트를 잃지 않아요!' : `${S.lastJudge?.outIds.length ? `${S.lastJudge.outIds.length}명 관객석으로!` : ''}`;
    n2.classList.toggle('hide', !n2.textContent);
  } else { b.className = 'banner'; ex.classList.add('hide'); n2.classList.add('hide'); }
  $('hJoin').textContent = joinURL().replace(/^https?:\/\//, '');
}
function renderTimer() {
  const total = S.phase === 'question' ? SPEEDS[S.settings.speed] : S.phase === 'ready' ? READY_SEC : 1;
  const left = S.pausedLeft ?? Math.max(0, (S.endsAt - performance.now()) / 1000);
  const show = S.phase === 'reveal' ? '' : Math.ceil(left);
  $('sec').textContent = S.pausedLeft != null ? '⏸' : show;
  $('arc').style.strokeDashoffset = S.phase === 'question' ? 257.6 * (1 - left / total) : 0;
  $('ring').classList.toggle('low', S.phase === 'question' && left < 3);
  const ps = [...players.values()].filter((p) => !p.watcher);
  $('hAlive').textContent = ps.filter((p) => p.alive).length; $('hAll').textContent = ps.length;
  $('hOut').textContent = `${[...players.values()].filter((p) => !p.alive || p.watcher).length}명`;
}
function renderResult() {
  const r = S.results || [];
  const winners = r.filter((x) => x.winner);
  $('resTitle').textContent = winners.length > 1 ? `🏆 공동 우승 ${winners.length}명!` : winners.length ? '🏆 최후의 생존자' : '🏆 결과';
  const top = winners.length ? winners : r.filter((x) => x.rank === 1);
  const second = r.filter((x) => !top.includes(x) && x.rank === Math.min(...r.filter((y) => !top.includes(y)).map((y) => y.rank)));
  const third = r.filter((x) => !top.includes(x) && !second.includes(x) && x.rank === Math.min(...r.filter((y) => !top.includes(y) && !second.includes(y)).map((y) => y.rank)));
  const col = (arr, cls) => arr.length ? `<div class="pd ${cls}"><div style="display:flex;gap:6px;flex-wrap:wrap;justify-content:center;max-width:${Math.max(130, arr.length * 70)}px">${arr.slice(0, 8).map((x) => `<div style="display:flex;flex-direction:column;align-items:center;gap:4px">${ballHTML(x.look, 54, 'bob')}<span class="nm">${esc(x.name)}</span></div>`).join('')}</div><div class="blk" style="width:${Math.max(130, Math.min(8, arr.length) * 70)}px">${arr[0].rank}</div></div>` : '';
  $('podium').innerHTML = col(second, 'r2') + col(top, 'r1') + col(third, 'r3');
  $('rlist').innerHTML = r.map((x) => `<div><b>${x.rank}등</b>${ballHTML(x.look, 22)}${esc(x.name)}<small>${x.winner ? '끝까지 생존' : `${x.outRound}라운드 탈락`} · ${x.correct}개 맞힘</small></div>`).join('');
}

// ---------------- 스냅샷 (강사 화면 새로고침 대비) ----------------
function saveSnapshot() {
  if (S.phase === 'admin') { localStorage.removeItem(SNAP_KEY); return; }
  const snap = {
    at: Date.now(), S: { ...S, endsAt: undefined, left: Math.max(0, (S.endsAt - performance.now()) / 1000) },
    players: [...players.values()].map(({ ch, ...p }) => p),
  };
  try { localStorage.setItem(SNAP_KEY, JSON.stringify(snap)); } catch { /* 무시 */ }
}
function readSnapshot() {
  try { const s = JSON.parse(localStorage.getItem(SNAP_KEY) || 'null'); return s && Date.now() - s.at < 3 * 3600e3 ? s : null; } catch { return null; }
}
async function resume(snap) {
  await ensureNet(); await ensureScene();
  Object.assign(S, snap.S); S.endsAt = performance.now() + (snap.S.left || 0) * 1000; S.pausedLeft = null;
  openRoom(S.room);
  for (const p of snap.players) {
    players.set(p.id, p); p._me = '';
    p.ch = net.channel(chPlayer(S.room, p.id)); p.ch.on((msg) => onPlayerMsg(p, msg));
  }
  makeQR();
  onPhaseUI(); sendStateTo();
  for (const p of players.values()) p.ch.ready.then(() => sendMe(p));
}

// ---------------- 시작 ----------------
async function ensureScene() {
  if (!scene) scene = createScene($('stage'));
  return scene;
}
function makeQR() {
  const qr = qrcode(0, 'M'); qr.addData(joinURL()); qr.make();
  $('qrImg').src = qr.createDataURL(8, 2);
  $('joinUrl').textContent = joinURL().replace(/^https?:\/\//, '');
}
$('openGame').onclick = async () => {
  S.settings = cleanSettings(S.settings);
  await ensureNet(); await ensureScene();
  if (!S.room) openRoom(roomCode());
  makeQR();
  for (const p of players.values()) if (!p.full) { p.watcher = false; p.alive = true; p.lives = S.settings.lives; }
  setPhase('lobby');
  rosterChanged();
};
$('backBtn').onclick = () => { setPhase('admin'); renderQuizzes(); };
$('startBtn').onclick = () => startGame();
$('pauseBtn').onclick = togglePause;
$('skipBtn').onclick = skipQuestion;
$('again').onclick = () => {
  for (const p of players.values()) { if (!p.full) { p.watcher = false; p.alive = true; p.lives = S.settings.lives; Object.assign(p, randomLobbySpot()); } }
  setPhase('lobby'); rosterChanged();
};
$('toAdmin').onclick = () => { setPhase('admin'); renderQuizzes(); };
document.addEventListener('keydown', (e) => {
  if (S.phase === 'admin' || e.target.matches('input,textarea')) return;
  if (e.key === ' ') { e.preventDefault(); togglePause(); }
});

// 매 프레임: 움직임 계산 → 구역 바뀐 사람에게만 알림 → 그리기
let lastT = performance.now(), lastBeat = 0, lastCounts = '';
function frame(t) {
  const dt = Math.min(0.05, (t - lastT) / 1000); lastT = t;
  if (scene && S.phase !== 'admin') {
    tick();
    const ps = [...players.values()];
    const canMove = S.phase === 'question' && S.pausedLeft == null;
    step(ps.filter((p) => !p.watcher), dt, scene.basis(), canMove);
    for (const p of ps) if (p.alive && !p.watcher) sendMe(p);
    scene.sync(ps, dt, t / 1000);
    if (['ready', 'question', 'reveal'].includes(S.phase)) renderTimer();
    if (t - lastBeat > 1000) {
      lastBeat = t;
      if (S.phase === 'question') {
        const live = ps.filter((p) => p.alive && !p.watcher);
        const c = { t: 'counts', o: live.filter((p) => zoneOf(p.x) === 'O').length, x: live.filter((p) => zoneOf(p.x) === 'X').length };
        const k = c.o + '/' + c.x; if (k !== lastCounts) { lastCounts = k; all?.send(c); }
      }
      if (Math.floor(t / 5000) !== Math.floor((t - 1000) / 5000)) { sendStateTo(); saveSnapshot(); } // 5초마다 한 번
    }
  }
  requestAnimationFrame(frame);
}

(async function init() {
  renderQuizzes();
  $('setName').value = S.setName;
  refreshSetList();
  ensureNet();
  const snap = readSnapshot();
  if (snap) {
    $('resumeBox').classList.remove('hide');
    $('resumeText').textContent = `방 ${snap.S.room}에서 진행 중이던 게임이 있어요 (${snap.players.length}명).`;
    $('resumeBtn').onclick = () => { $('resumeBox').classList.add('hide'); resume(snap); };
  }
  requestAnimationFrame(frame);
  window.__ox = { S, players, startGame, reveal, finish }; // 시험용
  window.__oxBasis = () => scene?.basis();
})();
