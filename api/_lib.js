// 공용: Upstash Redis(REST) + 응답 도우미
import { timingSafeEqual } from 'node:crypto';

const BASE = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
const TOKEN = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
export const hasRedis = () => Boolean(BASE && TOKEN);

export async function redis(...args) {
  if (!hasRedis()) { const e = new Error('저장소(Upstash Redis)가 연결되지 않았어요'); e.status = 503; throw e; }
  const r = await fetch(BASE, { method: 'POST', headers: { Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'application/json' }, body: JSON.stringify(args.map(String)) });
  const out = await r.json();
  if (out.error) throw new Error(out.error);
  return out.result;
}

export function send(res, status, data) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.statusCode = status;
  res.end(JSON.stringify(data));
}

export function isHost(req) {
  const want = process.env.HOST_KEY || '';
  const got = String(req.headers['x-host-key'] || '');
  if (!want || want.length !== got.length) return false;
  return timingSafeEqual(Buffer.from(want), Buffer.from(got));
}

export async function readBody(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  const chunks = []; for await (const c of req) chunks.push(c);
  const s = Buffer.concat(chunks).toString('utf8');
  return s ? JSON.parse(s) : {};
}
