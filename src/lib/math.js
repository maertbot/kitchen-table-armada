export function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

export function normalizeAngle(angle) {
  let result = angle;
  while (result <= -Math.PI) result += Math.PI * 2;
  while (result > Math.PI) result -= Math.PI * 2;
  return result;
}

export function angleDelta(from, to) {
  return normalizeAngle(to - from);
}

export function lerpAngle(from, to, t) {
  return from + angleDelta(from, to) * t;
}

export function distance(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

export function length(x, y) {
  return Math.hypot(x, y);
}

export function normalizeVector(x, y) {
  const magnitude = Math.hypot(x, y) || 1;
  return { x: x / magnitude, y: y / magnitude };
}

export function vectorFromAngle(angle) {
  return { x: Math.cos(angle), y: Math.sin(angle) };
}

export function dot(a, b) {
  return a.x * b.x + a.y * b.y;
}

export function smoothStep(edge0, edge1, value) {
  const t = clamp((value - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}
