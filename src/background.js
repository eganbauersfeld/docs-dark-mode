chrome.commands.onCommand.addListener(async (command) => {
  if (command !== 'toggle') return;
  const { mode } = await chrome.storage.sync.get({ mode: 'on' });
  await chrome.storage.sync.set({ mode: mode === 'off' ? 'on' : 'off' });
});
