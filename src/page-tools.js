// Two small helpers: the proofread button, and returning to your place after a reload.
(() => {
  const root = document.documentElement;
  const findEditor = () => document.querySelector('.kix-appview-editor');

  // --- keep your place ---------------------------------------------------
  const PLACE = 'docs-dark-place';
  const here = () => location.pathname + location.search;
  function save() {
    const editor = findEditor();
    if (editor) sessionStorage.setItem(PLACE, JSON.stringify({ at: here(), top: editor.scrollTop }));
  }
  let place = null;
  try { place = JSON.parse(sessionStorage.getItem(PLACE)); } catch {}
  addEventListener('pagehide', save);
  document.addEventListener('visibilitychange', () => { if (document.hidden) save(); });

  const reloaded = performance.getEntriesByType('navigation')[0]?.type === 'reload';
  if (reloaded && place?.at === here() && place.top > 0) {
    // Docs lays the document out gradually, so keep trying until the position holds,
    // and give up at once if the person scrolls, clicks or types.
    let held = 0, ticks = 0;
    const inputs = ['wheel', 'pointerdown', 'keydown', 'touchstart'];
    const stop = () => {
      clearInterval(timer);
      for (const type of inputs) removeEventListener(type, stop, true);
    };
    const timer = setInterval(() => {
      if (++ticks > 200) return stop();
      const editor = findEditor();
      if (!editor || editor.scrollHeight - editor.clientHeight < place.top) return;
      if (Math.abs(editor.scrollTop - place.top) < 2) {
        if (++held > 10) stop();
      } else {
        held = 0;
        editor.scrollTop = place.top;
      }
    }, 100);
    for (const type of inputs) addEventListener(type, stop, { capture: true, passive: true });
  }

  // --- proofread button --------------------------------------------------
  if (!root.hasAttribute('docs-dark')) return; // dark mode is off
  const ICONS = {
    dark: 'M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6 7 7M17 17l1.4 1.4M5.6 18.4 7 17M17 7l1.4-1.4M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z', // sun: go white
    white: 'M20 14.5A8.5 8.5 0 0 1 9.5 4 8.5 8.5 0 1 0 20 14.5Z', // moon: go dark
  };
  const NS = 'http://www.w3.org/2000/svg';
  const button = document.createElement('button');
  button.id = 'docs-dark-proofread';
  button.type = 'button';
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  const path = document.createElementNS(NS, 'path');
  svg.append(path);
  button.append(svg);

  const paper = () => root.getAttribute('docs-dark-paper');
  function label() {
    path.setAttribute('d', ICONS[paper()]);
    button.title = paper() === 'dark' ? 'Proofread on a white page' : 'Back to the dark page';
    button.setAttribute('aria-label', button.title);
  }
  label();
  // Keep the text cursor in the document, so you can click this and go on typing.
  button.addEventListener('mousedown', (e) => e.preventDefault());
  button.addEventListener('click', () => {
    root.setAttribute('docs-dark-paper', paper() === 'dark' ? 'white' : 'dark');
    document.dispatchEvent(new Event('docs-dark-paper'));
    label();
  });
  // Sits in the editing area, so it moves over when a side panel opens.
  const wait = setInterval(() => {
    const host = findEditor()?.parentElement;
    if (!host) return;
    clearInterval(wait);
    if (getComputedStyle(host).position === 'static') host.style.position = 'relative';
    host.append(button);
  }, 250);
})();
