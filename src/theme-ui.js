// Darkens everything around the page: toolbar, menus, dialogs, comments, sidebars.
// Instead of listing Google's class names (they change), it reads the stylesheets
// Docs actually loaded and adds a copy of every colour rule with the colour remapped.
(() => {
  const { mapText, parse, mapRgb } = globalThis.__docsDark;
  const KEY = 'docs-dark-settings';
  const DEFAULTS = { mode: 'on', page: 'dark', shade: 'charcoal', dimImages: false };
  const root = document.documentElement;

  let settings = { ...DEFAULTS };
  try { settings = { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY)) }; } catch {}
  const on = settings.mode === 'on' || (settings.mode === 'system' && matchMedia('(prefers-color-scheme: dark)').matches);
  const curve = settings.shade === 'black' ? 'uiBlack' : 'ui';

  // --- stylesheets -------------------------------------------------------
  const COLOR_PROPS = new Set([
    'color', 'background-color', 'background-image', 'border-top-color', 'border-right-color',
    'border-bottom-color', 'border-left-color', 'border-inline-start-color', 'border-inline-end-color',
    'border-block-start-color', 'border-block-end-color', 'outline-color', 'fill', 'stroke',
    'caret-color', 'content', 'box-shadow', 'text-shadow', 'text-decoration-color', 'column-rule-color',
  ]);
  const SHORTHANDS = ['background', 'border', 'border-top', 'border-right', 'border-bottom', 'border-left', 'border-color', 'outline'];
  // Inline colours on these are the real colours being chosen between: never remap.
  const KEEP = /swatch|color-menu-button-indicator/i;
  const BRAND = /branding|logo/i;
  const SCRIM = /scrim|backdrop|dialog-bg|dialog__overlay/i;
  // Dark icons drawn from an image rather than a mask have to be inverted instead.
  const DARK_ICON = /url\((?![^)]*(?:branding|palette|checkboard))[^)]*(?:grey|gray|black|sprite|checkmark)[^)]*\)|var\(--docs[\w-]*icon-content/i;
  const iconFilter = (v) => `filter:${DARK_ICON.test(v) ? ICON_FILTER : 'none'};`;
  const ICON_FILTER = 'invert(1) hue-rotate(180deg)';

  function shadow(value) {
    // Dark shadows stay dark; mapped, they would turn into a white glow.
    return value.replace(/rgba?\([^)]*\)|#[0-9a-f]{3,8}\b/gi, (c) => {
      const p = parse(c);
      return p && Math.max(p[0], p[1], p[2]) < 90 && p[3] < 1 ? c : mapText(c, curve);
    });
  }
  function convert(prop, value) {
    if (prop === 'box-shadow' || prop === 'text-shadow') return shadow(value);
    if (prop.startsWith('--') && /-rgb$/.test(prop)) {
      const p = parse(`rgb(${value})`);
      return p ? mapRgb(p[0], p[1], p[2], curve).join(',') : value;
    }
    return mapText(value, curve);
  }
  function splitTop(value) {
    const out = []; let depth = 0, cur = '';
    for (const ch of value) {
      if (ch === '(') depth++;
      if (ch === ')') depth--;
      if (ch === ' ' && !depth) { if (cur) out.push(cur); cur = ''; } else cur += ch;
    }
    if (cur) out.push(cur);
    return out;
  }

  function declarations(style, selector) {
    let out = '';
    const add = (p, v, from = p) => {
      out += `${p}:${v}${style.getPropertyPriority(from) ? '!important' : ''};`;
    };
    let hasVar = false;
    for (let i = 0; i < style.length; i++) {
      const p = style[i];
      const custom = p.startsWith('--');
      if (!custom && !COLOR_PROPS.has(p)) continue;
      const v = style.getPropertyValue(p);
      if (!v) { hasVar = true; continue; } // set through a shorthand holding var()
      if (custom && /^\s*-?[\d.]/.test(v) && !/-rgb$/.test(p)) continue;
      if (p === 'background-color' && SCRIM.test(selector)) {
        const c = parse(v);
        add(p, c && c[3] < 1 ? `rgba(0, 0, 0, ${c[3]})` : 'rgb(0, 0, 0)');
        continue;
      }
      if (p === 'content') { // image, or "unset" where Docs swaps the image for a mask
        if (/url\(|var\(|unset|none/.test(v)) out += BRAND.test(selector) ? 'filter:none;' : iconFilter(v);
        continue;
      }
      if (p === 'background-image') {
        if (DARK_ICON.test(v) || v === 'none' || v === 'initial' || v === 'unset') out += iconFilter(v);
        if (!v.includes('gradient')) continue;
      }
      add(p, convert(p, v));
    }
    if (hasVar) {
      for (const s of SHORTHANDS) {
        const v = style.getPropertyValue(s);
        if (!v || !v.includes('var(')) continue;
        const color = splitTop(v).filter((t) => /^(var|#|rgb|color|white|black|transparent)/i.test(t)).pop();
        if (!color) continue;
        const target = s === 'border-color' ? s : `${s}-color`;
        add(target, s === 'border-color' ? mapText(v, curve) : mapText(color, curve), s);
      }
    }
    return out;
  }

  function convertRules(rules) {
    let out = '';
    for (const rule of rules) {
      if (rule instanceof CSSStyleRule) {
        const d = declarations(rule.style, rule.selectorText);
        if (d) out += `${rule.selectorText}{${d}}\n`;
      } else if (rule instanceof CSSMediaRule) {
        if (/print/.test(rule.conditionText)) continue;
        const inner = convertRules(rule.cssRules);
        if (inner) out += `@media ${rule.conditionText}{${inner}}\n`;
      } else if (rule instanceof CSSSupportsRule) {
        const inner = convertRules(rule.cssRules);
        if (inner) out += `@supports ${rule.conditionText}{${inner}}\n`;
      }
    }
    return out;
  }

  const done = new Map(); // CSSStyleSheet -> { count, el }
  function syncSheets() {
    for (const [sheet, entry] of done) {
      if (!sheet.ownerNode?.isConnected) { entry.el.remove(); done.delete(sheet); }
    }
    for (const sheet of document.styleSheets) {
      if (sheet.ownerNode?.dataset?.docsDark !== undefined) continue;
      let rules;
      try { rules = sheet.cssRules; } catch { continue; } // cross-origin
      let entry = done.get(sheet);
      if (entry && entry.count === rules.length) continue;
      if (!entry) {
        entry = { el: document.createElement('style') };
        entry.el.dataset.docsDark = '';
        done.set(sheet, entry);
        root.append(entry.el); // after <body>, so it wins ties with the original
      }
      entry.count = rules.length;
      entry.el.textContent = convertRules(rules);
    }
  }

  // --- inline styles -----------------------------------------------------
  const INLINE = ['color', 'background-color', 'border-top-color', 'border-right-color', 'border-bottom-color', 'border-left-color', 'fill', 'stroke'];
  const mappedInline = new WeakMap(); // element -> { prop: value we set }
  function fixInline(el) {
    const st = el.style;
    if (!st || !st.length || el.dataset?.docsDark !== undefined) return;
    let rec = mappedInline.get(el);
    for (const p of INLINE) {
      const v = st.getPropertyValue(p);
      if (!v || rec?.[p] === v) continue;
      if (KEEP.test(el.className?.baseVal ?? el.className) || el.closest('[class*="colorpalette"],[class*="palette"]')) return;
      const mapped = mapText(v, curve);
      if (mapped === v) continue;
      st.setProperty(p, mapped, st.getPropertyPriority(p));
      if (!rec) mappedInline.set(el, (rec = {}));
      rec[p] = st.getPropertyValue(p);
    }
  }
  const fixTree = (node) => {
    if (node.nodeType !== 1) return;
    if (node.hasAttribute('style')) fixInline(node);
    for (const el of node.querySelectorAll('[style]')) fixInline(el);
  };

  let queued = false;
  function queueSheets() {
    if (queued) return;
    queued = true;
    setTimeout(() => { queued = false; syncSheets(); }, 0);
  }
  const observer = new MutationObserver((records) => {
    for (const r of records) {
      if (r.type === 'attributes') { fixInline(r.target); continue; }
      if (r.target.nodeName === 'STYLE') { if (r.target.dataset.docsDark === undefined) queueSheets(); continue; }
      for (const n of r.addedNodes) {
        if (n.nodeName === 'STYLE' || n.nodeName === 'LINK') {
          if (n.dataset.docsDark === undefined) { queueSheets(); n.addEventListener('load', queueSheets); }
        } else fixTree(n);
      }
    }
  });

  // --- start -------------------------------------------------------------
  if (on) {
    root.setAttribute('docs-dark', settings.shade);
    root.setAttribute('docs-dark-paper', settings.page === 'light' ? 'white' : 'dark');
    syncSheets();
    fixTree(root);
    observer.observe(root, { subtree: true, childList: true, attributes: true, attributeFilter: ['style'] });
    addEventListener('load', syncSheets);
    setInterval(syncSheets, 2000); // rules added with insertRule fire no event
  }

  // Docs keeps painted pages cached, so a change needs a reload to show everywhere.
  // Background tabs wait until they are looked at.
  function reloadWhenVisible() {
    if (!document.hidden) location.reload();
    else document.addEventListener('visibilitychange', () => location.reload(), { once: true });
  }
  async function sync() {
    const next = await chrome.storage.sync.get(DEFAULTS);
    if (Object.keys(DEFAULTS).every((k) => next[k] === settings[k])) return;
    settings = next;
    const text = JSON.stringify(next);
    localStorage.setItem(KEY, text); // both scripts read this synchronously at startup
    if (localStorage.getItem(KEY) === text) reloadWhenVisible();
  }
  sync();
  chrome.storage.onChanged.addListener(sync);
})();
