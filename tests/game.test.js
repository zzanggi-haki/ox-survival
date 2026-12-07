import { test } from 'node:test';
import assert from 'node:assert/strict';
import { zoneOf, judge, rank, isOver, step, lanePositions, parsePasted, cleanSettings, MAP } from '../public/js/game.js';

const P = (id, x, extra = {}) => ({ id, x, z: 0, alive: true, lives: 2, correct: 0, ...extra });
const BASIS = { rx: 1, rz: 0, ux: 0, uz: -1 };

test('구역: 가운데 통로는 무응답', () => {
  assert.equal(zoneOf(-3), 'O'); assert.equal(zoneOf(3), 'X'); assert.equal(zoneOf(0), null); assert.equal(zoneOf(MAP.lane), null);
});

test('판정: 틀리면 하트 -1, 0이면 탈락', () => {
  const ps = [P('a', -4), P('b', 4), P('c', 0, { lives: 1 })];
  const r = judge(ps, 'O', 3);
  assert.deepEqual(r.correctIds, ['a']);
  assert.equal(ps[1].lives, 1);
  assert.equal(ps[2].alive, false); assert.equal(ps[2].outRound, 3);
  assert.deepEqual(r.outIds, ['c']);
  assert.equal(ps[0].correct, 1);
});

test('판정: 살아 있는 사람이 모두 틀리면 아무도 안 잃음', () => {
  const ps = [P('a', 4, { lives: 1 }), P('b', 0), P('d', -4, { alive: false, lives: 0 })];
  const r = judge(ps, 'O', 2);
  assert.equal(r.allWrong, true);
  assert.equal(ps[0].lives, 1); assert.equal(ps[0].alive, true); assert.equal(ps[1].lives, 2);
});

test('끝: 마지막 라운드 또는 1명 이하', () => {
  assert.equal(isOver([P('a', 0), P('b', 0)], 9, 10), false);
  assert.equal(isOver([P('a', 0), P('b', 0)], 10, 10), true);
  assert.equal(isOver([P('a', 0), P('b', 0, { alive: false })], 3, 10), true);
});

test('순위: 끝까지 생존자는 모두 1등(공동 우승), 나머지는 늦게 탈락한 순', () => {
  const ps = [
    P('a', 0), P('b', 0),
    P('c', 0, { alive: false, outRound: 5, correct: 3 }),
    P('d', 0, { alive: false, outRound: 5, correct: 3 }),
    P('e', 0, { alive: false, outRound: 5, correct: 2 }),
    P('f', 0, { alive: false, outRound: 2, correct: 1 }),
    P('w', 0, { watcher: true }),
  ];
  const r = rank(ps);
  const by = Object.fromEntries(r.map((x) => [x.id, x]));
  assert.equal(r.length, 6);
  assert.equal(by.a.rank, 1); assert.equal(by.b.rank, 1); assert.equal(by.a.winner, true);
  assert.equal(by.c.rank, 3); assert.equal(by.d.rank, 3);
  assert.equal(by.e.rank, 5); assert.equal(by.f.rank, 6);
});

test('움직임: 조이스틱 방향으로 이동, 맵 밖으로 못 나감', () => {
  const p = { id: 'a', x: 0, z: 0, alive: true, ix: 1, iy: 0 };
  for (let i = 0; i < 300; i++) step([p], 1 / 60, BASIS);
  assert.ok(p.x > MAP.halfW - 1, `x=${p.x}`);
  assert.ok(p.x <= MAP.halfW - MAP.r + 1e-9);
  const q = { id: 'b', x: 0, z: 0, alive: true, ix: 0, iy: 1 };
  for (let i = 0; i < 30; i++) step([q], 1 / 60, BASIS);
  assert.ok(q.z < -0.5, '위로 밀면 화면 위쪽(basis.u) 방향');
});

test('움직임: 멈춤 상태(canMove=false)면 입력이 있어도 서서히 멈춤', () => {
  const p = { id: 'a', x: 0, z: 0, alive: true, ix: 1, iy: 0 };
  for (let i = 0; i < 60; i++) step([p], 1 / 60, BASIS, false);
  assert.ok(Math.abs(p.x) < 1e-9);
});

test('부딪힘: 겹친 두 공은 밀려나 떨어짐', () => {
  const a = { id: 'a', x: 0, z: 0, alive: true }, b = { id: 'b', x: 0.2, z: 0, alive: true };
  step([a, b], 1 / 60, BASIS);
  assert.ok(Math.hypot(b.x - a.x, b.z - a.z) >= MAP.r * 2 - 1e-6);
  const c = { id: 'c', x: 1, z: 1, alive: true }, d = { id: 'd', x: 1, z: 1, alive: true };
  step([c, d], 1 / 60, BASIS);
  assert.ok(Math.hypot(d.x - c.x, d.z - c.z) > 0.5, '완전히 겹쳐도 떨어짐');
});

test('부딪힘: 탈락자는 판에 영향 없음', () => {
  const a = { id: 'a', x: 0, z: 0, alive: true }, b = { id: 'b', x: 0.1, z: 0, alive: false };
  step([a, b], 1 / 60, BASIS);
  assert.equal(a.x, 0); assert.equal(b.x, 0.1);
});

test('출발 위치: 모두 가운데 통로 안, 서로 겹치지 않음', () => {
  for (const n of [1, 2, 10, 11, 30]) {
    const ps = lanePositions(n);
    assert.equal(ps.length, n);
    for (const p of ps) assert.equal(zoneOf(p.x), null);
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
      assert.ok(Math.hypot(ps[i].x - ps[j].x, ps[i].z - ps[j].z) >= MAP.r * 2 - 1e-9, `n=${n} ${i},${j}`);
    }
  }
});

test('붙여넣기: "문제 | O | 해설", 탭 구분, 빈 줄 무시', () => {
  const r = parsePasted('문어의 심장은 1개다 | X | 3개예요\n\n바나나는 베리다\tO\n펭귄은 북극에 산다|x');
  assert.deepEqual(r, [
    { q: '문어의 심장은 1개다', a: 'X', ex: '3개예요' },
    { q: '바나나는 베리다', a: 'O', ex: '' },
    { q: '펭귄은 북극에 산다', a: 'X', ex: '' },
  ]);
});

test('설정 정리: 범위 밖 값은 잘라냄', () => {
  assert.deepEqual(cleanSettings({ maxPlayers: 999, speed: 'turbo', lives: 0, rounds: 50, showExplain: false }),
    { maxPlayers: 40, speed: 'normal', lives: 1, rounds: 20, showExplain: false });
});
