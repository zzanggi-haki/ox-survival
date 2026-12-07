// 프로젝터 3D 장면 (쿼터뷰). three.js 는 public/vendor 에 같이 들어 있음.
import * as THREE from '../vendor/three.module.js';
import { CSS2DRenderer, CSS2DObject } from '../vendor/CSS2DRenderer.js';
import { MAP } from './game.js';
import { esc } from './looks.js';

const INK = 0x1d2340;

function toon(color) {
  const g = new THREE.DataTexture(new Uint8Array([90, 170, 255]), 3, 1, THREE.RedFormat);
  g.minFilter = g.magFilter = THREE.NearestFilter; g.needsUpdate = true;
  return new THREE.MeshToonMaterial({ color, gradientMap: g });
}
const basic = (color) => new THREE.MeshBasicMaterial({ color });

/** 눈 */
export function makeEyes(kind) {
  const g = new THREE.Group();
  const ink = basic(INK);
  const dot = (x, r = 0.085) => { const m = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 10), ink); m.position.set(x, 0.13, 0.49); return m; };
  const arc = (x) => { const m = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.028, 6, 16, Math.PI), ink); m.position.set(x, 0.1, 0.5); return m; };
  const line = (x) => { const m = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.035, 0.04), ink); m.position.set(x, 0.12, 0.51); return m; };
  if (kind === 'big') {
    for (const x of [-0.2, 0.2]) {
      g.add(dot(x, 0.12));
      const hi = new THREE.Mesh(new THREE.SphereGeometry(0.04, 8, 6), basic(0xffffff));
      hi.position.set(x - 0.04, 0.18, 0.6); g.add(hi);
    }
  } else if (kind === 'happy') { g.add(arc(-0.19), arc(0.19)); }
  else if (kind === 'sleepy') { g.add(line(-0.19), line(0.19)); }
  else if (kind === 'wink') { g.add(dot(-0.19), arc(0.19)); }
  else if (kind === 'glasses') {
    for (const x of [-0.2, 0.2]) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.025, 6, 20), ink);
      ring.position.set(x, 0.13, 0.5); g.add(ring, dot(x, 0.05));
    }
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.025, 0.03), ink);
    bridge.position.set(0, 0.15, 0.53); g.add(bridge);
  } else { g.add(dot(-0.19), dot(0.19)); }
  return g;
}

/** 모자 */
export function makeHat(kind) {
  const g = new THREE.Group();
  if (kind === 'crown') {
    const gold = toon(0xf5b800);
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.29, 0.16, 20, 1, true), gold);
    band.position.y = 0.55; g.add(band);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      const s = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.18, 6), gold);
      s.position.set(Math.sin(a) * 0.25, 0.71, Math.cos(a) * 0.25); g.add(s);
    }
  } else if (kind === 'cap') {
    const mat = toon(0x1d2340);
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.58, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2.4), mat);
    dome.position.y = 0.03; g.add(dome);
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.04, 20, 1, false, -Math.PI / 2, Math.PI), toon(0x2a3157));
    brim.position.set(0, 0.36, 0.38); g.add(brim);
  } else if (kind === 'beanie') {
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.59, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2.6), toon(0xe63946));
    dome.position.y = 0.04; g.add(dome);
    const pom = new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 10), toon(0xffffff));
    pom.position.y = 0.66; g.add(pom);
  } else if (kind === 'party') {
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.6, 20), toon(0x9b5cff));
    cone.position.y = 0.78; cone.rotation.z = -0.15; g.add(cone);
    const pom = new THREE.Mesh(new THREE.SphereGeometry(0.08, 10, 8), toon(0xffd43b));
    pom.position.set(0.045, 1.08, 0); g.add(pom);
  } else if (kind === 'bow') {
    const pink = toon(0xff5fa2);
    for (const s of [-1, 1]) {
      const w = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.26, 12), pink);
      w.rotation.z = (s * Math.PI) / 2; w.position.set(s * 0.15, 0.57, 0.1); g.add(w);
    }
    const knot = new THREE.Mesh(new THREE.SphereGeometry(0.07, 10, 8), toon(0xe63e86));
    knot.position.set(0, 0.57, 0.1); g.add(knot);
  }
  return g;
}

export function createScene(el) {
  const W = () => el.clientWidth, H = () => el.clientHeight;
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  el.prepend(renderer.domElement);
  const labelR = new CSS2DRenderer();
  Object.assign(labelR.domElement.style, { position: 'absolute', top: 0, left: 0, pointerEvents: 'none', zIndex: '1' });
  el.insertBefore(labelR.domElement, renderer.domElement.nextSibling);

  const scene = new THREE.Scene();
  const VIEW = 8.9;
  const cam = new THREE.OrthographicCamera();
  cam.position.set(15, 16, 19); cam.lookAt(0.4, 0, -4.2);
  function fit() {
    const a = W() / Math.max(1, H());
    Object.assign(cam, { left: -VIEW * a, right: VIEW * a, top: VIEW, bottom: -VIEW, near: 0.1, far: 200 });
    cam.updateProjectionMatrix();
    renderer.setSize(W(), H()); labelR.setSize(W(), H());
  }
  fit();
  new ResizeObserver(fit).observe(el);

  scene.add(new THREE.HemisphereLight(0xffffff, 0xb9c6e6, 1.6));
  const sun = new THREE.DirectionalLight(0xffffff, 2.2);
  sun.position.set(8, 18, 10); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -16, right: 16, top: 16, bottom: -16 });
  scene.add(sun);

  // 바닥
  const pw = MAP.halfW * 2 + 1.2, pd = MAP.halfD * 2 + 1;
  const plat = new THREE.Mesh(new THREE.BoxGeometry(pw, 1, pd),
    [toon(0xe2d8c3), toon(0xe2d8c3), toon(0xfbf7ee), toon(0xd3c7ae), toon(0xe2d8c3), toon(0xe2d8c3)]);
  plat.position.y = -0.5; plat.receiveShadow = true; scene.add(plat);

  const zw = MAP.halfW - MAP.lane, zd = MAP.halfD * 2 - 0.4;
  function zone(x, color) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(zw, zd), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.18 }));
    m.rotation.x = -Math.PI / 2; m.position.set(x, 0.01, 0); scene.add(m);
    const edge = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(zw, 0.02, zd)), new THREE.LineBasicMaterial({ color }));
    edge.position.set(x, 0.02, 0); scene.add(edge);
    return m;
  }
  const zx = (MAP.halfW + MAP.lane) / 2;
  const zones = { O: zone(-zx, 0x2f6bff), X: zone(zx, 0xff4d5e) };
  const bigO = new THREE.Mesh(new THREE.TorusGeometry(2.3, 0.42, 16, 64), toon(0x2f6bff));
  bigO.rotation.x = -Math.PI / 2; bigO.position.set(-zx, 0.05, 0); bigO.receiveShadow = true; scene.add(bigO);
  for (const r of [Math.PI / 4, -Math.PI / 4]) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.12, 0.85), toon(0xff4d5e));
    b.rotation.y = r; b.position.set(zx, 0.06, 0); b.receiveShadow = true; scene.add(b);
  }
  for (let z = -5; z <= 5; z += 1.25) {
    const d = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.03, 0.6), basic(0xc9bfa8));
    d.position.set(0, 0.02, z); scene.add(d);
  }

  // 관객석 (뒤쪽 계단 3줄 × 14자리)
  const seats = [];
  for (let i = 0; i < 3; i++) {
    const h = 0.45 * (i + 1), z = -MAP.halfD - 1.3 - i * 1.2;
    const s = new THREE.Mesh(new THREE.BoxGeometry(pw - 1, h, 1.2), toon([0xb3a6ff, 0x9d8cf0, 0x8a77ea][i]));
    s.position.set(0, h / 2 - 0.5, z); s.receiveShadow = true; s.castShadow = true; scene.add(s);
    for (let k = 0; k < 14; k++) seats.push(new THREE.Vector3(-9.1 + k * 1.4, h - 0.5 + 0.5, z));
  }
  const seatOwner = new Map(); // seatIndex -> id

  const views = new Map(); // id -> view
  function labelHTML(p) {
    if (!p.alive) return `<span class="seatname">${esc(p.name)}</span>`;
    const hearts = '❤️'.repeat(Math.max(0, p.lives)) + '🤍'.repeat(Math.max(0, (p.maxLives || 2) - p.lives));
    return `${esc(p.name)} <span class="h">${hearts}</span>`;
  }
  function makeView(p) {
    const g = new THREE.Group();
    const body = new THREE.Mesh(new THREE.SphereGeometry(MAP.r, 32, 24), toon(new THREE.Color(p.look.color)));
    body.castShadow = true; g.add(body);
    const face = new THREE.Group();
    face.add(makeEyes(p.look.eye), makeHat(p.look.hat));
    face.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    g.add(face);
    const div = document.createElement('div'); div.className = 'label';
    const lab = new CSS2DObject(div); lab.position.set(0, p.look.hat === 'party' ? 1.45 : 1.15, 0); g.add(lab);
    g.position.set(p.x ?? 0, MAP.r, p.z ?? 0);
    g.rotation.y = Math.atan2(cam.position.x, cam.position.z);
    scene.add(g);
    return { g, body, face, div, lab, hop: Math.random() * 6, seat: -1, html: '', lastX: g.position.x, lastZ: g.position.z };
  }
  function takeSeat(id) {
    for (const [i, who] of seatOwner) if (who === id) return i;
    const free = seats.map((_, i) => i).filter((i) => !seatOwner.has(i));
    if (!free.length) return -1;
    const i = free[Math.floor(Math.random() * free.length)];
    seatOwner.set(i, id); return i;
  }
  function leaveSeat(id) { for (const [i, who] of seatOwner) if (who === id) seatOwner.delete(i); }

  /** 매 프레임: 게임 상태(players)를 화면에 맞춤 */
  function sync(players, dt, now) {
    const seen = new Set();
    for (const p of players) {
      seen.add(p.id);
      let v = views.get(p.id);
      if (!v) { v = makeView(p); views.set(p.id, v); }
      const html = labelHTML(p);
      if (html !== v.html) { v.div.innerHTML = html; v.html = html; }
      const pos = v.g.position;
      if (p.alive && !p.watcher) {
        if (v.seat >= 0) { leaveSeat(p.id); v.seat = -1; }
        const dx = p.x - pos.x, dz = p.z - pos.z;
        const moving = Math.hypot(p.vx || 0, p.vz || 0) > 0.3;
        pos.x = p.x; pos.z = p.z;
        if (moving) { v.hop += dt * 14; v.g.rotation.y = Math.atan2(p.vx, p.vz); }
        else { // 멈추면 천천히 앞(프로젝터 쪽)을 봄
          const face = Math.atan2(cam.position.x, cam.position.z);
          let d = face - v.g.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d));
          v.g.rotation.y += d * Math.min(1, dt * 4);
        }
        pos.y = MAP.r + (moving ? Math.abs(Math.sin(v.hop)) * 0.22 : 0);
        const s = moving ? 1 + Math.sin(v.hop * 2) * 0.04 : 1; v.body.scale.set(1 / s, s, 1 / s);
        if (Math.hypot(dx, dz) > 3) pos.y = MAP.r; // 순간 이동(문제 시작 정렬)일 땐 튀지 않게
      } else {
        if (v.seat < 0) v.seat = takeSeat(p.id);
        const target = v.seat >= 0 ? seats[v.seat] : new THREE.Vector3(0, -5, -12);
        const d = new THREE.Vector3(target.x - pos.x, 0, target.z - pos.z);
        const dist = d.length();
        if (dist > 0.08) {
          d.normalize(); const stepLen = Math.min(dist, 7 * dt);
          pos.x += d.x * stepLen; pos.z += d.z * stepLen; v.hop += dt * 10;
          pos.y = target.y + Math.abs(Math.sin(v.hop)) * 1.1;
          v.g.rotation.y = Math.atan2(d.x, d.z);
        } else {
          pos.y = target.y + Math.abs(Math.sin(now * 5 + v.hop)) * 0.1;
          v.g.rotation.y = Math.atan2(cam.position.x, cam.position.z);
        }
      }
    }
    for (const [id, v] of views) if (!seen.has(id)) { scene.remove(v.g); v.lab.element.remove(); leaveSeat(id); views.delete(id); }
    renderer.render(scene, cam); labelR.render(scene, cam);
  }

  function setHighlight(ans) {
    zones.O.material.opacity = ans === 'O' ? 0.45 : 0.18;
    zones.X.material.opacity = ans === 'X' ? 0.45 : 0.18;
  }
  function flashHit(id) {
    const v = views.get(id); if (!v) return;
    v.div.classList.remove('hit'); void v.div.offsetWidth; v.div.classList.add('hit');
  }
  function react(id, kind) {
    const v = views.get(id); if (!v) return;
    const d = document.createElement('div'); d.className = 'react'; d.textContent = kind === 'cheer' ? '📣' : '👏';
    const o = new CSS2DObject(d); o.position.copy(v.g.position).add(new THREE.Vector3(0, 0.9, 0)); scene.add(o);
    const t0 = performance.now();
    (function up() {
      const k = (performance.now() - t0) / 1400; o.position.y += 0.025; d.style.opacity = String(1 - k);
      if (k < 1) requestAnimationFrame(up); else { scene.remove(o); d.remove(); }
    })();
  }
  /** 조이스틱 '위'·'오른쪽'이 바닥에서 어느 방향인지 (화면 기준) */
  function basis() {
    cam.updateMatrixWorld();
    const e = cam.matrixWorld.elements;
    const r = new THREE.Vector2(e[0], e[2]).normalize();
    const u = new THREE.Vector2(e[4], e[6]).normalize();
    // 카메라 '위' 벡터를 바닥에 내리면 화면 위쪽(먼 쪽)을 가리킴
    return { rx: r.x, rz: r.y, ux: u.x, uz: u.y };
  }
  return { sync, setHighlight, flashHit, react, basis, renderer };
}
