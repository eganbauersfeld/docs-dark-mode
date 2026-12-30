const DEFAULTS = { mode: 'on', page: 'dark', shade: 'charcoal', dimImages: false };
const dim = document.getElementById('dimImages');

chrome.storage.sync.get(DEFAULTS).then((s) => {
  for (const key of ['mode', 'page', 'shade']) document.querySelector(`input[name=${key}][value=${s[key]}]`).checked = true;
  dim.checked = s.dimImages;
});
const save = (change) => chrome.storage.sync.set(change);
for (const input of document.querySelectorAll('input[type=radio]')) {
  input.addEventListener('change', () => save({ [input.name]: input.value }));
}
dim.addEventListener('change', () => save({ dimImages: dim.checked }));
chrome.commands.getAll().then((all) => {
  document.getElementById('key').textContent = all.find((c) => c.name === 'toggle')?.shortcut || 'not set';
});
