// Copy of color.js for the page world. Chrome injects a file only once per page,
// so the two worlds can't share one path. Edit color.js, then copy it here.
// Colour mapping shared by the page (canvas) and the UI (CSS).
// Colours keep their hue; only lightness is remapped, in OKLab, along a curve.
(() => {
  const lin = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  const gam = (v) => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);

  function toLab(r, g, b) {
    r = lin(r / 255); g = lin(g / 255); b = lin(b / 255);
    const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
    const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
    const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
    return [
      0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
      1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
      0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
    ];
  }
  function toRgb(L, a, b) {
    const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
    const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
    const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
    return [
      4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
      -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
      -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
    ];
  }

  // [original lightness, dark-mode lightness]
  const CURVES = {
    // Pure white is lifted because Docs uses it for raised surfaces (menus, dialogs).
    ui: [[0, 0.95], [0.25, 0.92], [0.4, 0.83], [0.5, 0.79], [0.57, 0.68], [0.83, 0.42], [0.91, 0.33], [0.95, 0.28], [0.985, 0.215], [0.995, 0.255], [1, 0.255]],
    uiBlack: [[0, 0.95], [0.25, 0.92], [0.4, 0.83], [0.5, 0.79], [0.57, 0.68], [0.83, 0.38], [0.91, 0.29], [0.95, 0.22], [0.985, 0.13], [0.995, 0.19], [1, 0.19]],
    page: [[0, 0.92], [0.4, 0.82], [0.55, 0.74], [0.7, 0.62], [0.85, 0.42], [0.95, 0.32], [1, 0.26]],
    pageBlack: [[0, 0.9], [0.4, 0.81], [0.55, 0.73], [0.7, 0.6], [0.85, 0.38], [0.95, 0.24], [1, 0]],
  };
  // Text on the page: same curve, but coloured text gets a brightness floor to stay readable.
  CURVES.pageText = CURVES.page;
  CURVES.pageBlackText = CURVES.pageBlack;

  function curve(pts, x) {
    for (let i = 1; i < pts.length; i++) {
      if (x <= pts[i][0]) {
        const [x0, y0] = pts[i - 1], [x1, y1] = pts[i];
        return y0 + ((y1 - y0) * (x - x0)) / (x1 - x0);
      }
    }
    return pts[pts.length - 1][1];
  }

  const cache = new Map();
  function mapRgb(r, g, b, name) {
    const key = name + ((r << 16) | (g << 8) | b);
    const hit = cache.get(key);
    if (hit) return hit;
    let [L, A, B] = toLab(r, g, b);
    const chroma = Math.hypot(A, B);
    let out = curve(CURVES[name], Math.min(1, Math.max(0, L)));
    // Bright, vivid colours are usually highlights: keep them recognisable.
    if (L > 0.75) out += Math.min(chroma, 0.2) * 0.6;
    if (chroma > 0.08 && name.endsWith('Text')) out = Math.max(out, 0.72);
    let rgb;
    for (let k = 1; k >= 0; k -= 0.05) {
      rgb = toRgb(out, A * k, B * k);
      if (rgb.every((v) => v >= -0.0005 && v <= 1.0005)) break;
    }
    rgb = rgb.map((v) => Math.round(255 * gam(Math.min(1, Math.max(0, v)))));
    if (cache.size > 5000) cache.clear();
    cache.set(key, rgb);
    return rgb;
  }

  const NAMED = { white: [255, 255, 255], black: [0, 0, 0] };
  // Returns [r, g, b, a] or null.
  function parse(str) {
    const s = str.trim().toLowerCase();
    if (NAMED[s]) return [...NAMED[s], 1];
    if (s[0] === '#') {
      let h = s.slice(1);
      if (h.length < 5) h = [...h].map((c) => c + c).join('');
      if (h.length !== 6 && h.length !== 8) return null;
      const n = (i) => parseInt(h.slice(i, i + 2), 16);
      return [n(0), n(2), n(4), h.length === 8 ? n(6) / 255 : 1];
    }
    const m = /^(rgba?|color)\((?:srgb\s)?([^)]+)\)$/.exec(s);
    if (!m) return null;
    const p = m[2].split(/[\s,/]+/).filter(Boolean);
    if (p.length < 3) return null;
    const ch = (v) => (v.endsWith('%') ? parseFloat(v) * 2.55 : parseFloat(v) * (m[1] === 'color' ? 255 : 1));
    const a = p[3] === undefined ? 1 : p[3].endsWith('%') ? parseFloat(p[3]) / 100 : parseFloat(p[3]);
    const c = [...p.slice(0, 3).map((v) => Math.round(ch(v))), a];
    return c.some(Number.isNaN) ? null : c;
  }
  const format = ([r, g, b], a) => (a >= 1 ? `rgb(${r}, ${g}, ${b})` : `rgba(${r}, ${g}, ${b}, ${+a.toFixed(3)})`);

  function mapColor(str, name) {
    const c = parse(str);
    if (!c || c[3] === 0) return str;
    return format(mapRgb(c[0], c[1], c[2], name), c[3]);
  }

  // Replace each literal colour in a CSS value, leaving url(...) and var names alone.
  const TOKEN = /url\([^)]*\)|--[\w-]+|#[0-9a-f]{3,8}\b|rgba?\([\d.,%\s/]+\)|color\(srgb [\d.e\s/%-]+\)|(?<![\w-])(?:white|black)(?![\w-])/gi;
  const mapText = (text, name) =>
    text.replace(TOKEN, (t) => (/^(url|--)/i.test(t) ? t : mapColor(t, name)));

  globalThis.__docsDark = { parse, mapRgb, mapColor, mapText };
})();
