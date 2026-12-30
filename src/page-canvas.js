// Runs in the page's own world, before Docs loads. Docs paints each page onto a
// <canvas>, so the colour is swapped at the moment something is drawn. Images go
// through drawImage, which is left alone, so photos keep their true colours.
(() => {
  const { mapColor } = globalThis.__docsDark;
  delete globalThis.__docsDark;
  const KEY = 'docs-dark-settings';
  let s = {};
  try { s = JSON.parse(localStorage.getItem(KEY)) || {}; } catch {}
  const mode = s.mode || 'on';
  const on = mode === 'on' || (mode === 'system' && matchMedia('(prefers-color-scheme: dark)').matches);
  if (!on) return;
  const curveName = s.shade === 'black' ? 'pageBlack' : 'page';
  let white = s.page === 'light';
  const dim = !!s.dimImages;

  const proto = CanvasRenderingContext2D.prototype;
  const seen = new WeakSet();
  let canvases = []; // WeakRefs: Docs keeps some painted pages out of the DOM
  function isPage(ctx) {
    const c = ctx.canvas;
    if (!c.classList?.contains('kix-canvas-tile-content')) return false;
    if (!seen.has(c)) { seen.add(c); canvases.push(new WeakRef(c)); }
    return true;
  }


  function wrap(method, prop, suffix = '') {
    const original = proto[method];
    proto[method] = function (...args) {
      if (!isPage(this) || white) return original.apply(this, args);
      const before = this[prop];
      if (typeof before !== 'string') return original.apply(this, args); // gradients, patterns
      this[prop] = mapColor(before, curveName + suffix);
      try {
        return original.apply(this, args);
      } finally {
        this[prop] = before;
      }
    };
  }
  for (const m of ['fillRect', 'fill']) wrap(m, 'fillStyle');
  for (const m of ['strokeRect', 'stroke']) wrap(m, 'strokeStyle');
  wrap('fillText', 'fillStyle', 'Text');
  wrap('strokeText', 'strokeStyle', 'Text');

  // The proofread button: switch paper, then have Docs repaint. Docs already redraws a
  // page when the browser reports its canvas was lost and restored, so report that.
  document.addEventListener('docs-dark-paper', () => {
    white = document.documentElement.getAttribute('docs-dark-paper') === 'white';
    canvases = canvases.filter((ref) => ref.deref());
    for (const ref of canvases) {
      const c = ref.deref();
      c?.dispatchEvent(new Event('contextlost'));
      c?.dispatchEvent(new Event('contextrestored'));
    }
  });

  if (!dim) return;

  const drawImage = proto.drawImage;
  proto.drawImage = function (...args) {
    if (!isPage(this) || white) return drawImage.apply(this, args);
    const before = this.filter;
    this.filter = 'brightness(0.8)';
    try {
      return drawImage.apply(this, args);
    } finally {
      this.filter = before;
    }
  };
})();
