/* Eagle Fullscreen Slideshow Plugin
 * -----------------------------------
 * Launcher panel -> builds a playlist from the current Eagle selection
 * (or current folder) -> opens the plugin window fullscreen and cross-fades
 * through images on a timer, sequential or random.
 */

const DISPLAYABLE_EXTENSION = new Set(['jpg', 'jpeg', 'png', 'gif', 'webp', 'bmp', 'avif']);
const STORAGE_KEY = 'eagle_slideshow_settings_v1';

let state = {
  playlist: [],      // array of Item
  index: 0,
  timerId: null,
  playing: false,
  delaySec: 5,
  random: false,
  history: [],        // for random mode, keeps recently shown indexes to avoid immediate repeats
  hideOverlayTimer: null,
};

const el = (id) => document.getElementById(id);

function loadSettings() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const s = JSON.parse(raw);
      state.delaySec = s.delaySec ?? 5;
      state.random = !!s.random;
    }
  } catch (e) { /* ignore corrupt storage */ }
}

function saveSettings() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify({
    delaySec: state.delaySec,
    random: state.random,
  }));
}

function setStatus(msg, isError = true) {
  const p = el('statusMsg');
  p.textContent = msg || '';
  p.style.color = isError ? '#ff8c8c' : '#8cff9e';
}

/* ---------------- Playlist building ---------------- */
//#region Slideshow Build
async function buildPlaylist(source) {
  let items = [];

  if (source === 'selection') {
    items = await eagle.item.getSelected();
    if (!items || items.length < 2) {
      // Fall back to the folder(s) of whatever is selected (or nothing selected).
      const base = (items && items[0]) || null;
      if (base && base.folders && base.folders.length) {
        items = await eagle.item.get({ folders: base.folders });
      } else if (!items || items.length === 0) {
        setStatus('No selection found. Select at least one image in Eagle first, or switch source to "Current folder".');
        return [];
      }
    }
  } else {
    // "folder" source: derive folder from current selection, since the
    // plugin API does not expose "currently open folder" directly.
    const selected = await eagle.item.getSelected();
    const base = selected && selected[0];
    if (!base || !base.folders || !base.folders.length) {
      setStatus('Select an image inside the folder you want to play first.');
      return [];
    }
    items = await eagle.item.get({ folders: base.folders });
  }

  items = items.filter(it => DISPLAYABLE_EXTENSION.has((it.ext || '').toLowerCase()));

  if (items.length === 0) {
    setStatus('No displayable images (jpg/png/gif/webp/bmp/avif) found in that set.');
  }
  return items;
}
//#endregion
/* ---------------- Slideshow control ---------------- */
//#region Slide Control
function pickNextIndex() {
  if (state.random) {
    if (state.playlist.length <= 1) return 0;
    let next;
    do {
      next = Math.floor(Math.random() * state.playlist.length);
    } while (next === state.index && state.playlist.length > 1);
    return next;
  }
  return (state.index + 1) % state.playlist.length;
}

function pickPrevIndex() {
  if (state.random) return pickNextIndex();
  return (state.index - 1 + state.playlist.length) % state.playlist.length;
}

function preload(item) {
  if (!item) return;
  const img = new Image();
  img.src = item.fileURL;
}

function renderCurrent() {
  const item = state.playlist[state.index];
  if (!item) return;
  const imgEl = el('slideImg');
  imgEl.style.opacity = 0;
  const swap = () => {
    imgEl.src = item.fileURL;
    imgEl.onload = () => { imgEl.style.opacity = 1; };
  };
  setTimeout(swap, 120);

  el('counter').textContent = `${state.index + 1} / ${state.playlist.length}`;

  // Preload the image that will appear next so the cross-fade has no stutter.
  const nextIdx = state.random ? null : (state.index + 1) % state.playlist.length;
  if (nextIdx !== null) preload(state.playlist[nextIdx]);
}

function scheduleNext() {
  clearTimer();
  if (!state.playing) return;
  state.timerId = setTimeout(() => {
    goTo(pickNextIndex());
  }, state.delaySec * 1000);
}

function clearTimer() {
  if (state.timerId) { clearTimeout(state.timerId); state.timerId = null; }
}

function goTo(idx) {
  state.index = idx;
  renderCurrent();
  scheduleNext();
}

function play() {
  state.playing = true;
  el('playPauseBtn').textContent = '⏸';
  scheduleNext();
}

function pause() {
  state.playing = false;
  el('playPauseBtn').textContent = '▶';
  clearTimer();
}

function togglePlay() {
  state.playing ? pause() : play();
}

async function startSlideshow() {
  const source = el('source').value;
  state.delaySec = Math.max(1, parseFloat(el('delay').value) || 5);
  state.random = el('randomToggle').checked;
  saveSettings();

  setStatus('Loading images...', false);
  const playlist = await buildPlaylist(source);
  if (playlist.length === 0) return;

  state.playlist = playlist;
  state.index = 0;

  el('launcher').classList.add('hidden');
  el('stage').classList.remove('hidden');
  el('stageDelay').value = state.delaySec;
  el('stageRandom').checked = state.random;

  await eagle.window.setFullScreen(true);
  renderCurrent();
  play();
  showOverlayTemporarily();
}

async function exitSlideshow() {
  pause();
  await eagle.window.setFullScreen(false);
  el('stage').classList.add('hidden');
  el('launcher').classList.remove('hidden');
  setStatus('');
}

/* ---------------- Overlay auto-hide ---------------- */

function showOverlayTemporarily() {
  const bar = el('overlayBar');
  bar.classList.remove('overlay-hidden');
  bar.classList.add('overlay-visible');
  if (state.hideOverlayTimer) clearTimeout(state.hideOverlayTimer);
  state.hideOverlayTimer = setTimeout(() => {
    bar.classList.remove('overlay-visible');
    bar.classList.add('overlay-hidden');
  }, 3000);
}

/* ---------------- Wiring ---------------- */

function wireLauncher() {
  el('delay').value = state.delaySec;
  el('randomToggle').checked = state.random;
  el('startBtn').addEventListener('click', startSlideshow);
}

function wireStage() {
  el('stage').addEventListener('mousemove', showOverlayTemporarily);
  el('stage').addEventListener('click', showOverlayTemporarily);

  el('prevBtn').addEventListener('click', () => goTo(pickPrevIndex()));
  el('nextBtn').addEventListener('click', () => goTo(pickNextIndex()));
  el('playPauseBtn').addEventListener('click', togglePlay);
  el('exitBtn').addEventListener('click', exitSlideshow);

  el('stageDelay').addEventListener('change', (e) => {
    state.delaySec = Math.max(1, parseFloat(e.target.value) || 5);
    saveSettings();
    if (state.playing) scheduleNext();
  });

  el('stageRandom').addEventListener('change', (e) => {
    state.random = e.target.checked;
    saveSettings();
  });

  document.addEventListener('keydown', (e) => {
    if (el('stage').classList.contains('hidden')) return;
    showOverlayTemporarily();
    switch (e.key) {
      case 'Escape': exitSlideshow(); break;
      case ' ': e.preventDefault(); togglePlay(); break;
      case 'ArrowRight': goTo(pickNextIndex()); break;
      case 'ArrowLeft': goTo(pickPrevIndex()); break;
    }
  });
}

/* ---------------- Eagle lifecycle ---------------- */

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