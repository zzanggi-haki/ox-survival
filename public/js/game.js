// 게임 규칙과 움직임 계산 (화면과 상관없는 순수 로직 — node 시험에서도 그대로 씀)

export const MAP = {
  halfW: 10.4,   // 바닥 가로 절반 (x)
  halfD: 6.0,    // 바닥 세로 절반 (z)
  lane: 1.3,     // 가운데 통로 절반 폭: |x| < lane 이면 어느 구역도 아님
  r: 0.55,       // 공 반지름
  zoneX: 5.8,    // O/X 구역 중심 x
};
export const MOVE_SPEED = 4.6;          // 초당 이동 거리
export const SPEEDS = { slow: 15, normal: 10, fast: 6 }; // 문제당 제한 시간(초)
export const REVEAL_SEC = 5;            // 정답 공개 시간
export const EXPLAIN_EXTRA = 3;         // 해설을 보여 줄 때 더 주는 시간
export const READY_SEC = 3;             // 문제 전 "준비" 시간

export const DEFAULT_SETTINGS = { maxPlayers: 30, speed: 'normal', lives: 2, rounds: 10, showExplain: true };

export function cleanSettings(s = {}) {
  const n = (v, lo, hi, d) => (Number.isFinite(+v) ? Math.min(hi, Math.max(lo, Math.round(+v))) : d);
  return {
    maxPlayers: n(s.maxPlayers, 2, 40, 30),
    speed: SPEEDS[s.speed] ? s.speed : 'normal',
    lives: n(s.lives, 1, 3, 2),
    rounds: n(s.rounds, 1, 20, 10),
    showExplain: s.showExplain !== false,
  };
}

export function cleanQuiz(q = {}) {
  return {
    q: String(q.q ?? '').trim().slice(0, 80),
    a: q.a === 'X' || q.a === 'x' ? 'X' : 'O',
    ex: String(q.ex ?? '').trim().slice(0, 80),
  };
}

/** 붙여넣기 한 줄: "문제 | O | 해설" (구분자는 | 또는 탭) */
export function parsePasted(text) {
  return String(text).split(/\r?\n/).map((line) => line.split(/\t|\|/).map((s) => s.trim()))
    .filter((c) => c[0])
    .map(([q, a = 'O', ex = '']) => cleanQuiz({ q, a: /^x$/i.test(a) || a === '엑스' ? 'X' : 'O', ex }));
}

export function zoneOf(x) {
  if (x < -MAP.lane) return 'O';
  if (x > MAP.lane) return 'X';
  return null;
}

/** 문제 시작 때 살아 있는 사람을 가운데 통로에 고르게 세움 */
export function lanePositions(n) {
  const out = [];
  const cols = n <= 10 ? 1 : n <= 20 ? 2 : 3;
  const xs = { 1: [0], 2: [-0.6, 0.6], 3: [-1.12, 0, 1.12] }[cols];
  const rows = Math.ceil(n / cols);
  const span = (MAP.halfD - MAP.r - 0.05) * 2;
  for (let i = 0; i < n; i++) {
    const c = i % cols, r = Math.floor(i / cols);
    const z = rows === 1 ? 0 : -span / 2 + (span * r) / (rows - 1);
    out.push({ x: xs[c], z });
  }
  return out; // 31명 이상이면 살짝 겹치고, 부딪힘 계산이 알아서 벌려 줌
}

/**
 * 한 프레임 움직임.
 * players: [{x,z,vx,vz,ix,iy,alive}] — ix,iy 는 조이스틱(-1~1, 화면 기준 오른쪽/위)
 * basis: 화면 오른쪽·위쪽이 바닥에서 어느 방향인지 {rx,rz,ux,uz}
 */
export function step(players, dt, basis, canMove = true) {
  const live = players.filter((p) => p.alive);
  for (const p of live) {
    let tx = 0, tz = 0;
    if (canMove) {
      const m = Math.min(1, Math.hypot(p.ix || 0, p.iy || 0));
      if (m > 0.05) {
        const k = m / Math.hypot(p.ix, p.iy);
        const ix = p.ix * k, iy = p.iy * k;
        tx = (basis.rx * ix + basis.ux * iy) * MOVE_SPEED;
        tz = (basis.rz * ix + basis.uz * iy) * MOVE_SPEED;
      }
    }
    const a = Math.min(1, dt * 12); // 부드럽게 가속·감속
    p.vx = (p.vx || 0) + (tx - (p.vx || 0)) * a;
    p.vz = (p.vz || 0) + (tz - (p.vz || 0)) * a;
    p.x += p.vx * dt;
    p.z += p.vz * dt;
  }
  // 부딪힘: 서로 밀어냄 (두 번 반복하면 30명 뭉쳐도 충분)
  const d2 = (MAP.r * 2) ** 2;
  for (let it = 0; it < 2; it++) {
    for (let i = 0; i < live.length; i++) {
      for (let j = i + 1; j < live.length; j++) {
        const a = live[i], b = live[j];
        let dx = b.x - a.x, dz = b.z - a.z;
        const dd = dx * dx + dz * dz;
        if (dd >= d2) continue;
        let d = Math.sqrt(dd);
        if (d < 1e-4) { dx = 1; dz = 0; d = 1; }
        const push = (MAP.r * 2 - Math.sqrt(dd)) / 2;
        a.x -= (dx / d) * push; a.z -= (dz / d) * push;
        b.x += (dx / d) * push; b.z += (dz / d) * push;
      }
    }
  }
  for (const p of live) {
    const mx = MAP.halfW - MAP.r, mz = MAP.halfD - MAP.r;
    if (p.x < -mx) { p.x = -mx; p.vx = 0; }
    if (p.x > mx) { p.x = mx; p.vx = 0; }
    if (p.z < -mz) { p.z = -mz; p.vz = 0; }
    if (p.z > mz) { p.z = mz; p.vz = 0; }
  }
}

/**
 * 판정. 살아 있는 사람 중 정답 구역 밖은 하트 -1.
 * 단, 살아 있는 사람이 모두 틀리면 아무도 잃지 않는다.
 * 돌려줌: { correctIds, wrongIds, outIds, allWrong }
 */
export function judge(players, answer, round) {
  const live = players.filter((p) => p.alive);
  const correct = live.filter((p) => zoneOf(p.x) === answer);
  const wrong = live.filter((p) => zoneOf(p.x) !== answer);
  const allWrong = live.length > 0 && correct.length === 0;
  for (const p of correct) p.correct = (p.correct || 0) + 1;
  const outIds = [];
  if (!allWrong) {
    for (const p of wrong) {
      p.lives -= 1;
      if (p.lives <= 0) { p.lives = 0; p.alive = false; p.outRound = round; outIds.push(p.id); }
    }
  }
  return { correctIds: correct.map((p) => p.id), wrongIds: wrong.map((p) => p.id), outIds, allWrong };
}

/** 끝났는지: 마지막 라운드를 마쳤거나, 살아 있는 사람이 1명 이하 */
export function isOver(players, round, totalRounds) {
  const alive = players.filter((p) => p.alive && !p.watcher).length;
  return round >= totalRounds || alive <= 1;
}

/**
 * 순위. 끝까지 살아남은 사람은 모두 1등(공동 우승).
 * 그 밖에는 늦게 탈락한 순 → 맞힌 문제 많은 순. 같으면 같은 등수.
 */
export function rank(players) {
  const ps = players.filter((p) => !p.watcher);
  const key = (p) => [p.alive ? 1 : 0, p.alive ? 0 : (p.outRound || 0), p.alive ? 0 : (p.correct || 0)];
  const sorted = [...ps].sort((a, b) => {
    const ka = key(a), kb = key(b);
    for (let i = 0; i < 3; i++) if (ka[i] !== kb[i]) return kb[i] - ka[i];
    return (b.correct || 0) - (a.correct || 0);
  });
  let last = null, lastRank = 0;
  return sorted.map((p, i) => {
    const k = key(p).join(',');
    const r = k === last ? lastRank : i + 1;
    last = k; lastRank = r;
    return { id: p.id, rank: r, winner: !!p.alive, outRound: p.outRound || null, correct: p.correct || 0, lives: p.lives };
  });
}
