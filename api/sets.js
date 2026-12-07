// 퀴즈 세트 저장 · 불러오기 · 삭제 (강사 키 필요). Redis 키: ox:sets (해시, 만료 없음)
import { send, isHost, redis, readBody } from './_lib.js';

const clean = (s, n) => String(s ?? '').trim().slice(0, n);

export default async function handler(req, res) {
  try {
    if (!isHost(req)) return send(res, 401, { error: '강사 키가 맞지 않아요' });
    const url = new URL(req.url, 'http://x');
    const name = clean(url.searchParams.get('name'), 30);
    if (req.method === 'GET' && !name) {
      const names = (await redis('HKEYS', 'ox:sets')) || [];
      return send(res, 200, { sets: names.sort() });
    }
    if (req.method === 'GET') {
      const raw = await redis('HGET', 'ox:sets', name);
      if (!raw) return send(res, 404, { error: '그런 세트가 없어요' });
      return send(res, 200, JSON.parse(raw));
    }
    if (req.method === 'PUT') {
      const b = await readBody(req);
      const set = {
        name: clean(b.name, 30),
        quizzes: (Array.isArray(b.quizzes) ? b.quizzes : []).slice(0, 50).map((q) => ({ q: clean(q.q, 80), a: q.a === 'X' ? 'X' : 'O', ex: clean(q.ex, 80) })).filter((q) => q.q),
        settings: typeof b.settings === 'object' && b.settings ? b.settings : {},
      };
      if (!set.name) return send(res, 400, { error: '세트 이름이 필요해요' });
      await redis('HSET', 'ox:sets', set.name, JSON.stringify(set));
      return send(res, 200, { ok: true });
    }
    if (req.method === 'DELETE' && name) {
      await redis('HDEL', 'ox:sets', name);
      return send(res, 200, { ok: true });
    }
    return send(res, 405, { error: '지원하지 않는 요청' });
  } catch (e) {
    return send(res, e.status || 500, { error: e.message });
  }
}
