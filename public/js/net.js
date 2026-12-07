// 실시간 연결.
// - Vercel 에 Supabase 주소/키가 있으면 Supabase Realtime(Broadcast) 사용
// - 없으면 "로컬 모드": 같은 컴퓨터·같은 브라우저의 탭끼리만 통신 (BroadcastChannel). 시험용
//
// 채널 설계 (무료 한도 초당 100 메시지를 아끼기 위해 나눔)
//   ox-<방>-all      : 강사 → 모두 (단계 바뀜, 대기실 명단, 관객석용 O/X 인원) + 폰 → 강사 (입장 인사)
//   ox-<방>-p-<id>   : 폰 ↔ 강사 1:1 (조이스틱, 리액션, 내 하트·구역)

const SUPA_ESM = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.49.4/+esm';

let cfgPromise = null;
export function getConfig() {
  if (!cfgPromise) {
    cfgPromise = fetch('/api/config', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : {}))
      .catch(() => ({}));
  }
  return cfgPromise;
}

export async function createNet() {
  const cfg = await getConfig();
  if (cfg.supabaseUrl && cfg.supabaseKey) {
    try {
      const { createClient } = await import(SUPA_ESM);
      const client = createClient(cfg.supabaseUrl, cfg.supabaseKey, { realtime: { params: { eventsPerSecond: 100 } } });
      return supaNet(client);
    } catch (e) {
      console.warn('Supabase 연결 실패, 로컬 모드로 동작', e);
    }
  }
  return localNet();
}

function localNet() {
  return {
    mode: 'local',
    channel(name) {
      const bc = new BroadcastChannel(name);
      const fns = [];
      bc.onmessage = (e) => fns.forEach((f) => f(e.data));
      return {
        ready: Promise.resolve(),
        send: (msg) => bc.postMessage(msg),
        on: (fn) => fns.push(fn),
        close: () => bc.close(),
      };
    },
  };
}

function supaNet(client) {
  return {
    mode: 'supabase',
    channel(name) {
      const fns = [];
      const ch = client.channel(name, { config: { broadcast: { self: false, ack: false } } });
      ch.on('broadcast', { event: 'm' }, ({ payload }) => fns.forEach((f) => f(payload)));
      const ready = new Promise((resolve) => {
        ch.subscribe((status) => { if (status === 'SUBSCRIBED') resolve(); });
      });
      return {
        ready,
        send: (msg) => ch.send({ type: 'broadcast', event: 'm', payload: msg }),
        on: (fn) => fns.push(fn),
        close: () => client.removeChannel(ch),
      };
    },
  };
}

export const chAll = (room) => `ox-${room}-all`;
export const chPlayer = (room, id) => `ox-${room}-p-${id}`;

/** 함수 호출을 ms 마다 최대 한 번으로 (마지막 값은 꼭 보냄) */
export function throttle(fn, ms) {
  let last = 0, timer = null, pending = null;
  return (...args) => {
    pending = args;
    const now = Date.now();
    const wait = last + ms - now;
    if (wait <= 0) { last = now; fn(...pending); pending = null; return; }
    if (!timer) timer = setTimeout(() => { timer = null; last = Date.now(); if (pending) fn(...pending); pending = null; }, wait);
  };
}
