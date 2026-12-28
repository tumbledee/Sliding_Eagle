


/*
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

  items = items.filter(item => DISPLAYABLE_EXTENSION.has((item.ext || '').toLowerCase()));

  if (items.length === 0) {
    setStatus('No displayable images (jpg/png/gif/webp/bmp/avif) found in that set.');
  }
  return items;
}
*/
// ----------------- Settings Storage ---------------------
/*
function loadSettings() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const s = JSON.parse(raw);
      state.delaySec = s.delaySec ?? 5;
      state.random = !!s.random;
    }
  } catch (e) { /* ignore corrupt storage *//* }
}
*//*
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
// --------------------------------------

function play() {
  state.playing = true;
  el('playPauseBtn').textContent = '⏸';
  scheduleNext();
}


function togglePlay() {
  state.playing ? pause() : play();
}
  */