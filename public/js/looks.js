// 캐릭터 꾸미기: 색깔 · 눈 · 모자. 폰·대기실(CSS 공)과 3D 화면이 같이 씁니다.

export const COLORS = ['#ffb020', '#2f6bff', '#ff5fa2', '#22b573', '#9b5cff', '#ff7a1a',
  '#18c1d6', '#e63946', '#7bd23f', '#3d5afe', '#ffd400', '#8d6e63'];

export const EYES = [['dot', '동글'], ['big', '반짝'], ['happy', '웃는'], ['sleepy', '졸린'], ['wink', '윙크'], ['glasses', '안경']];
export const HATS = [['none', '없음'], ['crown', '왕관'], ['cap', '야구모자'], ['beanie', '비니'], ['party', '고깔'], ['bow', '리본']];

const EYE_KEYS = EYES.map((e) => e[0]);
const HAT_KEYS = HATS.map((h) => h[0]);

/** 밖에서 들어온 값을 허용된 값으로만 정리 */
export function cleanLook(l = {}) {
  return {
    color: COLORS.includes(l.color) ? l.color : COLORS[0],
    eye: EYE_KEYS.includes(l.eye) ? l.eye : 'dot',
    hat: HAT_KEYS.includes(l.hat) ? l.hat : 'none',
  };
}

export function cleanName(n) {
  const s = String(n ?? '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 8);
  return s || '참가자';
}

export function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

/** CSS 공 캐릭터 (looks.css 필요) */
export function ballHTML(look, size = 40, cls = '') {
  const l = cleanLook(look);
  const hat = l.hat !== 'none' ? `<i class="hat ${l.hat}"></i>` : '';
  return `<div class="ball e-${l.eye} ${cls}" style="--c:${l.color};--s:${size}px">${hat}</div>`;
}
