// Picks one display color per selection (school or conference).
// Schools use their own colors; if two look too similar, the second switches to its
// secondary color, then to a neutral fallback. Colors too light to read on white get darkened.

const FALLBACK = ['#1d4ed8', '#c2410c', '#047857', '#7c3aed']; // blue, orange, green, purple
const SIMILAR = 25; // CIE76 distance below which two colors look alike

function hexToRgb(hex) {
  const h = hex.replace('#', '');
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
}
function rgbToHex(rgb) {
  return '#' + rgb.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('');
}
function toLinear(c) {
  c /= 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}
function rgbToLab(rgb) {
  const [r, g, b] = rgb.map(toLinear);
  const x = (r * 0.4124 + g * 0.3576 + b * 0.1805) / 0.95047;
  const y = r * 0.2126 + g * 0.7152 + b * 0.0722;
  const z = (r * 0.0193 + g * 0.1192 + b * 0.9505) / 1.08883;
  const f = (t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  return [116 * f(y) - 16, 500 * (f(x) - f(y)), 200 * (f(y) - f(z))];
}
function distance(a, b) {
  const [l1, a1, b1] = rgbToLab(hexToRgb(a));
  const [l2, a2, b2] = rgbToLab(hexToRgb(b));
  return Math.hypot(l1 - l2, a1 - a2, b1 - b2);
}
function contrastWithWhite(hex) {
  const [r, g, b] = hexToRgb(hex).map(toLinear);
  const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return 1.05 / (lum + 0.05);
}
// Darken until text in this color reads on white (WCAG 4.5:1).
function readable(hex) {
  let rgb = hexToRgb(hex);
  for (let i = 0; i < 20 && contrastWithWhite(rgbToHex(rgb)) < 4.5; i++) rgb = rgb.map((v) => v * 0.9);
  return rgbToHex(rgb);
}
const valid = (c) => typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c);

export function assignColors(selections, schoolColors) {
  const used = [];
  let fallbackIdx = 0;
  return selections.map((sel) => {
    const info = sel.kind === 'school' ? schoolColors[sel.name] : null;
    const options = info ? [info.color, info.alt_color].filter(valid).map(readable) : [];
    let pick = options.find((c) => used.every((u) => distance(c, u) >= SIMILAR));
    while (!pick && fallbackIdx < FALLBACK.length * 2) {
      const c = FALLBACK[fallbackIdx++ % FALLBACK.length];
      if (used.every((u) => distance(c, u) >= SIMILAR)) pick = c;
    }
    pick = pick || '#111418';
    used.push(pick);
    return pick;
  });
}

// A school's own color (darkened if needed to read on white), for leaderboard rows.
export function schoolColor(info) {
  const c = info && [info.color, info.alt_color].find(valid);
  return c ? readable(c) : '#1d3557';
}
// Conferences have no official colors here, so use the neutral palette in rank order.
export const confColor = (i) => FALLBACK[i % FALLBACK.length];
