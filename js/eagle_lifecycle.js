//import
/* ---------------- Eagle lifecycle ---------------- */
/*
const el = (id) => document.getElementById(id);

eagle.onPluginCreate(async (plugin) => {
  loadSettings();
  wireLauncher();
  wireStage();
});

// Fires every time the user clicks the plugin's toolbar icon or presses the
// global hotkey (Ctrl+Alt+S by default), even if the window already exists.
eagle.onPluginRun(() => {
  if (!el('stage').classList.contains('hidden')) {
    // Already running a slideshow -> treat repeat trigger as "stop".
    exitSlideshow();
  } else {
    eagle.window.show();
  }
});

eagle.onPluginBeforeExit(() => {
  clearTimer();
});
*/