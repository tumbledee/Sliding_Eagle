(() => {
  const $ = (id) => document.getElementById(id);
  const NON_IMAGE = new Set(['mp4','mov','mkv','avi','webm','m4v','flv','wmv','mp3','wav','flac','pdf','zip','rar','7z','ttf','otf','woff','url']);
  const NATIVE = new Set(['jpg','jpeg','jpe','jfif','png','gif','webp','bmp','svg','avif','apng','ico']);
  const COLORS = { red: '#e5534b', orange: '#f0883e', yellow: '#c9a227', green: '#3fa65b',
                   aqua: '#2aaab8', blue: '#4a7fe0', purple: '#9b6df0', pink: '#e0689a' };
  const GREY = '#6b7280';

  const colorCss = (c) => {
    if (!c) return GREY;
    const s = String(c).toLowerCase();
    if (COLORS[s]) return COLORS[s];
    return /^(#|rgb|hsl)/.test(s) ? s : GREY;
  };

  const store = {
    get(k, d) { try { const v = localStorage.getItem('slideshow.' + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem('slideshow.' + k, JSON.stringify(v)); } catch (e) {} }
  };

  const S = {
    items: [], pl: new Playlist(0), playing: false, open: false, loaded: false,
    timer: null, token: 0, fails: 0, busy: false, fs: null, idleTimer: null, toastTimer: null,
    showData: false, edit: null, wasPlaying: false, panel: { tags: false, folders: false },
    tagMap: new Map(), folderMap: new Map(),
    sugg: { tags: { list: [], sel: -1 }, folders: { list: [], sel: -1 } }
  };

  const el = { play: $('play'), prev: $('prev'), next: $('next'), secs: $('secs'), rand: $('rand'),
               showdata: $('showdata'), scope: $('scope'), status: $('status'), count: $('count'), keys: $('keys'),
               viewer: $('viewer'), img: $('img'), vplay: $('vplay'), vprev: $('vprev'), vnext: $('vnext'),
               vrand: $('vrand'), vclose: $('vclose'), vcount: $('vcount'), vstars: $('vstars'), toastEl: $('toast') };

  const ui = {
    tags:    { box: $('tagBox'),    btn: $('tagBtn'),    chips: $('tagChips'),    input: $('tagInput'),    ul: $('tagSugg') },
    folders: { box: $('folderBox'), btn: $('folderBtn'), chips: $('folderChips'), input: $('folderInput'), ul: $('folderSugg') }
  };

  const setStatus = (m) => { el.status.textContent = m || ''; };
  const getSecs = () => { const v = parseFloat(el.secs.value); return isFinite(v) ? Math.min(Math.max(v, 0.5), 3600) : 5; };
  const cur = () => (S.items.length ? S.items[S.pl.idx] : null);
  const isTyping = (t) => !!t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT');

  function toast(msg) {
    el.toastEl.textContent = msg;
    el.toastEl.classList.add('show');
    clearTimeout(S.toastTimer);
    S.toastTimer = setTimeout(() => el.toastEl.classList.remove('show'), 1800);
  }

  function srcFor(it) {
    const ext = (it.ext || '').toLowerCase();
    if (NATIVE.has(ext) && it.fileURL) return it.fileURL;
    return it.thumbnailURL || it.fileURL;
  }

  /* ---------- Eagle data ---------- */

  async function buildPlaylist() {
    let items = [];
    if (el.scope.value === 'folder') {
      const folders = await eagle.folder.getSelected();
      if (folders && folders.length) items = await eagle.item.get({ folders: folders.map((f) => f.id) });
    } else {
      items = await eagle.item.getSelected();
    }
    return (items || []).filter((it) => it && !it.isDeleted && !NON_IMAGE.has((it.ext || '').toLowerCase()));
  }

  async function loadTags() {
    try {
      const tags = await eagle.tag.get();
      let groups = [];
      try { groups = (await eagle.tagGroup.get()) || []; } catch (e) {}
      const m = new Map();
      for (const g of groups) {
        for (const t of (g.tags || [])) {
          const name = String(t);
          m.set(name.toLowerCase(), { name, color: g.color || '', count: 0 });
        }
      }
      for (const t of (tags || [])) {
        const key = String(t.name).toLowerCase();
        const prev = m.get(key);
        m.set(key, { name: t.name, color: t.color || (prev && prev.color) || '', count: t.count || 0 });
      }
      S.tagMap = m;
    } catch (e) {}
  }

  async function loadFolders() {
    try {
      const all = (await eagle.folder.getAll()) || [];
      const m = new Map();
      const walk = (list, parent) => {
        for (const f of (list || [])) {
          if (!f) continue;
          if (!m.has(f.id)) m.set(f.id, { id: f.id, name: f.name, parent: f.parent || parent || null, color: f.iconColor || '' });
          if (f.children && f.children.length) walk(f.children, f.id);
        }
      };
      walk(all, null);
      const pathOf = (id) => {
        const parts = [];
        let c = m.get(id), guard = 0;
        while (c && guard++ < 50) { parts.unshift(c.name); c = c.parent ? m.get(c.parent) : null; }
        return parts.join(' / ');
      };
      for (const v of m.values()) v.path = pathOf(v.id);
      S.folderMap = m;
    } catch (e) {}
  }

  /* ---------- playback core ---------- */

  function renderButtons() {
    el.play.innerHTML = S.playing ? '&#10074;&#10074; Pause' : '&#9654; Play';
    el.vplay.innerHTML = S.playing ? '&#10074;&#10074;' : '&#9654;';
  }

  function renderCounter() {
    const t = S.items.length ? (S.pl.idx + 1) + ' / ' + S.items.length : '';
    el.vcount.textContent = t;
    if (S.open) {
      setStatus(t + (S.pl.random ? '  (random)' : '') + (S.edit ? '  (editing)' : (S.playing ? '' : '  (paused)')));
    }
  }

  function clearTimer() { clearTimeout(S.timer); S.timer = null; }

  function schedule(token) {
    clearTimer();
    if (!S.playing || !S.open || token !== S.token) return;
    S.timer = setTimeout(() => { if (token === S.token) go('next'); }, getSecs() * 1000);
  }

  function show() {
    const it = S.items[S.pl.idx];
    const my = ++S.token;
    clearTimer();
    S.loaded = false;
    renderCounter();
    renderData();
    const src = srcFor(it);
    el.img.onload = () => { if (my !== S.token) return; S.loaded = true; S.fails = 0; schedule(my); };
    el.img.onerror = () => { if (my !== S.token) return; onFail(); };
    if (el.img.getAttribute('src') === src && el.img.complete && el.img.naturalWidth > 0) {
      S.loaded = true; S.fails = 0; schedule(my);
    } else {
      el.img.src = src;
    }
  }

  function onFail() {
    S.fails++;
    if (S.fails >= S.items.length) {
      S.playing = false; clearTimer(); renderButtons();
      setStatus('None of the images could be displayed.');
      return;
    }
    go('next');
  }

  function go(dir) {
    if (!S.items.length) return;
    S.pl[dir]();
    show();
  }

  function resume() {
    S.playing = true;
    renderButtons();
    renderCounter();
    if (S.loaded) schedule(S.token);
  }

  function pause() {
    S.playing = false;
    clearTimer();
    renderButtons();
    renderCounter();
  }

  function togglePlay() {
    if (S.edit) endEdit(true);
    else if (S.playing) pause();
    else if (S.open && S.items.length) resume();
    else start();
  }

  function manual(dir) {
    if (!S.open || !S.items.length) { setStatus('Press Play first.'); return; }
    go(dir);
  }

  function setRandom(on) {
    S.pl.setRandom(on);
    const v = String(!!on);
    el.rand.setAttribute('aria-pressed', v);
    el.vrand.setAttribute('aria-pressed', v);
    store.set('random', !!on);
    if (S.open) renderCounter();
  }

  /* ---------- viewer / fullscreen ---------- */

  async function enterFullscreen() {
    try {
      if (!el.viewer.requestFullscreen) throw new Error('requestFullscreen unsupported');
      await el.viewer.requestFullscreen({ navigationUI: 'hide' });
      S.fs = 'html';
    } catch (e) {
      try {
        if (typeof eagle !== 'undefined' && eagle.window && eagle.window.setFullScreen) {
          await eagle.window.setFullScreen(true);
          S.fs = 'eagle';
        }
      } catch (e2) {
        setStatus('Fullscreen unavailable (' + (e2.message || e.message) + ') - showing enlarged.');
      }
    }
  }

  function leaveFullscreen() {
    const mode = S.fs;
    S.fs = null;
    if (document.fullscreenElement) { try { document.exitFullscreen().catch(() => {}); } catch (e) {} }
    if (mode === 'eagle') { try { Promise.resolve(eagle.window.setFullScreen(false)).catch(() => {}); } catch (e) {} }
  }

  function wake() {
    el.viewer.classList.remove('idle');
    clearTimeout(S.idleTimer);
    if (!S.edit) S.idleTimer = setTimeout(() => el.viewer.classList.add('idle'), 2500);
  }

  function openViewer() {
    S.open = true;
    el.viewer.hidden = false;
    el.viewer.focus();
    renderPanels();
    wake();
    enterFullscreen();
  }

  function closeViewer() {
    S.playing = false; S.open = false; S.token++;
    S.edit = null; S.wasPlaying = false; S.panel.tags = false; S.panel.folders = false;
    clearTimer();
    clearTimeout(S.idleTimer);
    hideSugg('tags'); hideSugg('folders');
    const a = document.activeElement;
    if (a && a.tagName === 'INPUT' && a !== el.secs) { try { a.blur(); } catch (e) {} }
    leaveFullscreen();
    el.viewer.hidden = true;
    el.img.removeAttribute('src');
    renderButtons();
    setStatus(S.items.length ? 'Stopped at ' + (S.pl.idx + 1) + ' / ' + S.items.length : '');
  }

  async function start() {
    if (S.busy) return;
    S.busy = true;
    try {
      openViewer();
      const dataP = Promise.all([loadTags(), loadFolders()]);
      const items = await buildPlaylist();
      if (!items.length) {
        closeViewer();
        setStatus(el.scope.value === 'folder' ? 'No folder selected or folder is empty.' : 'Nothing selected.');
        return;
      }
      S.items = items;
      S.pl.reset(items.length, S.pl.random ? Math.floor(Math.random() * items.length) : 0);
      S.playing = true;
      renderButtons();
      show();
      dataP.then(() => { if (S.open) renderData(); });
      if (items.length === 1 && el.scope.value === 'selection') {
        setStatus('Only 1 image selected. Press Ctrl+A in your filtered view first.');
      }
    } catch (e) {
      closeViewer();
      setStatus('Error: ' + (e && e.message ? e.message : e));
    } finally {
      S.busy = false;
    }
  }

  /* ---------- saving ---------- */

  let saveChain = Promise.resolve();
  function saveItem(it, revert) {
    const p = saveChain.then(async () => {
      const ok = await it.save();
      if (ok === false) throw new Error('Eagle did not save the change');
    }).catch((e) => {
      if (revert) revert();
      toast('Save failed: ' + ((e && e.message) || e));
      if (S.open) renderData();
    });
    saveChain = p;
    return p;
  }

  async function rate(n) {
    const it = cur();
    if (!it) return;
    const prev = it.star || 0;
    it.star = n;
    renderStars();
    toast(n ? 'Rated ' + n + ' \u2605' : 'Rating cleared');
    await saveItem(it, () => { it.star = prev; });
  }

  async function addTag(it, name) {
    name = (name || '').trim();
    if (!it || !name) return;
    const known = S.tagMap.get(name.toLowerCase());
    const finalName = known ? known.name : name;
    const prev = it.tags || [];
    if (prev.some((t) => t.toLowerCase() === finalName.toLowerCase())) { toast('Tag already set'); return; }
    it.tags = [...prev, finalName];
    if (!known) S.tagMap.set(finalName.toLowerCase(), { name: finalName, color: '', count: 0 });
    if (it === cur()) renderTags();
    await saveItem(it, () => { it.tags = prev; });
  }

  async function removeTag(it, name) {
    if (!it) return;
    const prev = it.tags || [];
    it.tags = prev.filter((t) => t !== name);
    if (it === cur()) renderTags();
    await saveItem(it, () => { it.tags = prev; });
  }

  async function addFolderId(it, id) {
    if (!it) return;
    const prev = it.folders || [];
    if (prev.includes(id)) return;
    it.folders = [...prev, id];
    if (it === cur()) renderFolders();
    await saveItem(it, () => { it.folders = prev; });
  }

  async function removeFolder(it, id) {
    if (!it) return;
    const prev = it.folders || [];
    it.folders = prev.filter((f) => f !== id);
    if (it === cur()) renderFolders();
    await saveItem(it, () => { it.folders = prev; });
  }

  async function addFolderByName(it, name) {
    name = (name || '').trim();
    if (!it || !name) return;
    const ql = name.toLowerCase();
    const have = new Set(it.folders || []);
    const matches = [...S.folderMap.values()].filter((f) => f.name.toLowerCase() === ql || (f.path || '').toLowerCase() === ql);
    const free = matches.find((f) => !have.has(f.id));
    if (free) { await addFolderId(it, free.id); return; }
    if (matches.length) { toast('Already in that folder'); return; }
    try {
      const f = await eagle.folder.create({ name });
      S.folderMap.set(f.id, { id: f.id, name: f.name, parent: null, color: f.iconColor || '', path: f.name });
      await addFolderId(it, f.id);
      toast('Created folder "' + f.name + '"');
    } catch (e) {
      toast('Could not create folder: ' + ((e && e.message) || e));
    }
  }

  /* ---------- data panels ---------- */

  function renderStars() {
    const it = cur();
    const n = it ? Math.max(0, Math.min(5, it.star || 0)) : 0;
    el.vstars.textContent = '\u2605'.repeat(n) + '\u2606'.repeat(5 - n);
  }

  function renderTags() {
    const it = cur();
    ui.tags.chips.replaceChildren();
    if (!it) return;
    for (const t of (it.tags || [])) {
      const info = S.tagMap.get(String(t).toLowerCase());
      const chip = document.createElement('span');
      chip.className = 'chip';
      chip.style.background = colorCss(info && info.color);
      chip.textContent = t + ' \u00d7';
      chip.title = 'Click to remove';
      chip.addEventListener('click', () => removeTag(it, t));
      ui.tags.chips.appendChild(chip);
    }
  }

  function renderFolders() {
    const it = cur();
    ui.folders.chips.replaceChildren();
    if (!it) return;
    for (const id of (it.folders || [])) {
      const f = S.folderMap.get(id);
      const chip = document.createElement('span');
      chip.className = 'chip folder';
      chip.style.borderLeftColor = colorCss(f && f.color);
      chip.textContent = (f ? (f.path || f.name) : id) + ' \u00d7';
      chip.title = 'Click to remove';
      chip.addEventListener('click', () => removeFolder(it, id));
      ui.folders.chips.appendChild(chip);
    }
  }

  function renderPanels() {
    const vt = S.showData || S.panel.tags;
    const vf = S.showData || S.panel.folders;
    ui.tags.box.classList.toggle('open', vt);
    ui.folders.box.classList.toggle('open', vf);
    el.viewer.classList.toggle('pad-r', vt);
    el.viewer.classList.toggle('pad-l', vf);
  }

  function renderData() {
    renderTags();
    renderFolders();
    renderStars();
    renderPanels();
    if (S.edit) renderSugg(S.edit);
  }

  function setShowData(on) {
    S.showData = !!on;
    el.showdata.setAttribute('aria-pressed', String(S.showData));
    store.set('showData', S.showData);
    if (!S.showData) {
      S.panel.tags = S.edit === 'tags';
      S.panel.folders = S.edit === 'folders';
    }
    renderPanels();
  }

  /* ---------- suggestions ---------- */

  function suggestTags(q) {
    const it = cur();
    const ql = q.trim().toLowerCase();
    const have = new Set(((it && it.tags) || []).map((t) => String(t).toLowerCase()));
    const rank = (n) => { n = n.toLowerCase(); return n === ql ? 0 : (n.startsWith(ql) ? 1 : 2); };
    const arr = [...S.tagMap.values()]
      .filter((t) => !have.has(t.name.toLowerCase()) && (!ql || t.name.toLowerCase().includes(ql)))
      .sort((a, b) => (rank(a.name) - rank(b.name)) || (b.count - a.count))
      .slice(0, 12)
      .map((t) => ({ label: t.name, color: t.color, run: () => addTag(it, t.name) }));
    if (ql && !S.tagMap.has(ql) && !have.has(ql)) {
      arr.push({ label: 'Create "' + q.trim() + '"', create: true, run: () => addTag(it, q.trim()) });
    }
    return arr;
  }

  function suggestFolders(q) {
    const it = cur();
    const ql = q.trim().toLowerCase();
    if (!ql) return [];
    const have = new Set((it && it.folders) || []);
    const rank = (f) => { const n = f.name.toLowerCase(); return n === ql ? 0 : (n.startsWith(ql) ? 1 : 2); };
    const arr = [...S.folderMap.values()]
      .filter((f) => !have.has(f.id) && ((f.path || f.name).toLowerCase().includes(ql)))
      .sort((a, b) => (rank(a) - rank(b)) || (a.path || '').localeCompare(b.path || ''))
      .slice(0, 12)
      .map((f) => ({ label: f.path || f.name, color: f.color, run: () => addFolderId(it, f.id) }));
    const exists = [...S.folderMap.values()].some((f) => f.name.toLowerCase() === ql || (f.path || '').toLowerCase() === ql);
    if (!exists) arr.push({ label: 'Create folder "' + q.trim() + '"', create: true, run: () => addFolderByName(it, q.trim()) });
    return arr;
  }

  function hideSugg(kind) {
    const u = ui[kind];
    S.sugg[kind].list = [];
    S.sugg[kind].sel = -1;
    u.ul.replaceChildren();
    u.ul.hidden = true;
  }

  function paintSel(kind) {
    const s = S.sugg[kind];
    Array.from(ui[kind].ul.children).forEach((li, i) => li.classList.toggle('sel', i === s.sel));
  }

  function renderSugg(kind) {
    const u = ui[kind];
    if (!S.open || document.activeElement !== u.input || !cur()) { hideSugg(kind); return; }
    const s = S.sugg[kind];
    s.list = kind === 'tags' ? suggestTags(u.input.value) : suggestFolders(u.input.value);
    s.sel = -1;
    u.ul.replaceChildren();
    s.list.forEach((entry, i) => {
      const li = document.createElement('li');
      li.dataset.i = String(i);
      if (entry.create) li.className = 'create';
      const dot = document.createElement('span');
      dot.className = 'dot';
      dot.style.background = colorCss(entry.color);
      li.appendChild(dot);
      li.appendChild(document.createTextNode(entry.label));
      u.ul.appendChild(li);
    });
    u.ul.hidden = s.list.length === 0;
  }

  async function runEntry(kind, entry) {
    const u = ui[kind];
    u.input.value = '';
    await entry.run();
    renderSugg(kind);
  }

  async function commit(kind) {
    const u = ui[kind];
    const s = S.sugg[kind];
    const q = u.input.value.trim();
    const it = cur();
    if (s.sel >= 0 && s.list[s.sel]) { await runEntry(kind, s.list[s.sel]); return; }
    if (!q) return;
    u.input.value = '';
    await (kind === 'tags' ? addTag(it, q) : addFolderByName(it, q));
    renderSugg(kind);
  }

  /* ---------- edit mode ---------- */

  function enterEdit(kind) {
    if (!S.open) return;
    if (!S.edit) {
      S.wasPlaying = S.playing;
      if (S.playing) pause();
    }
    S.edit = kind;
    S.panel[kind] = true;
    renderPanels();
    renderCounter();
    wake();
  }

  function endEdit(forceResume) {
    if (!S.edit) return;
    const was = S.wasPlaying;
    S.edit = null;
    S.wasPlaying = false;
    const a = document.activeElement;
    if (a && a.tagName === 'INPUT' && a !== el.secs) { try { a.blur(); } catch (e) {} }
    hideSugg('tags'); hideSugg('folders');
    if (!S.showData) { S.panel.tags = false; S.panel.folders = false; }
    renderPanels();
    if (S.open) {
      el.viewer.focus();
      if (was || forceResume) resume(); else renderCounter();
    }
    wake();
  }

  function toggleEdit(kind) {
    if (!S.open) return;
    const inp = ui[kind].input;
    if (S.edit === kind && document.activeElement === inp) {
      endEdit(false);
    } else {
      enterEdit(kind);
      inp.focus();
      if (inp.select) inp.select();
    }
  }

  /* ---------- wiring ---------- */

  function click(fn) {
    return (e) => {
      if (e && e.currentTarget && e.currentTarget.blur) e.currentTarget.blur();
      fn();
      if (S.open && !S.edit) el.viewer.focus();
    };
  }

  function wireBox(kind) {
    const u = ui[kind];
    u.btn.addEventListener('mousedown', (e) => e.preventDefault());
    u.btn.addEventListener('click', () => toggleEdit(kind));
    u.box.addEventListener('pointerdown', (e) => {
      if (e.target && e.target.closest && e.target.closest('.hdr')) return;
      enterEdit(kind);
    });
    u.input.addEventListener('focus', () => { enterEdit(kind); renderSugg(kind); });
    u.input.addEventListener('blur', () => hideSugg(kind));
    u.input.addEventListener('input', () => renderSugg(kind));
    u.input.addEventListener('keydown', (e) => {
      const s = S.sugg[kind];
      if (e.key === 'ArrowDown') { e.preventDefault(); s.sel = Math.min(s.sel + 1, s.list.length - 1); paintSel(kind); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); s.sel = Math.max(s.sel - 1, -1); paintSel(kind); }
      else if (e.key === 'Enter') { e.preventDefault(); commit(kind); }
    });
    u.ul.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      const li = e.target && e.target.closest ? e.target.closest('li') : null;
      if (!li) return;
      const entry = S.sugg[kind].list[parseInt(li.dataset.i, 10)];
      if (entry) runEntry(kind, entry);
    });
  }

  function onKeyDown(e) {
    const ctrl = e.ctrlKey || e.metaKey;
    const typing = isTyping(e.target);

    if (e.code === 'Space' && ctrl && e.shiftKey) {
      e.preventDefault();
      if (!e.repeat) setShowData(!S.showData);
      return;
    }
    if (e.code === 'Space' && e.shiftKey && !ctrl && !e.altKey) {
      e.preventDefault();
      if (e.repeat) return;
      if (!S.open) start();
      else if (S.edit) endEdit(true);
      else togglePlay();
      return;
    }
    if (ctrl && !e.shiftKey && !e.altKey) {
      if (e.code === 'KeyR') { e.preventDefault(); if (!e.repeat) setRandom(!S.pl.random); return; }
      if (S.open && e.code === 'KeyT') { e.preventDefault(); if (!e.repeat) toggleEdit('tags'); return; }
      if (S.open && e.code === 'KeyF') { e.preventDefault(); if (!e.repeat) toggleEdit('folders'); return; }
    }
    if (!S.open) return;
    if (e.key === 'Escape') { e.preventDefault(); closeViewer(); return; }
    wake();
    if (typing || ctrl || e.altKey || e.shiftKey) return;

    const m = /^(?:Digit|Numpad)([0-5])$/.exec(e.code || '');
    if (m) { e.preventDefault(); rate(parseInt(m[1], 10)); return; }
    if (e.key === 'ArrowRight') { e.preventDefault(); manual('next'); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); manual('prev'); }
    else if (e.code === 'Space') { e.preventDefault(); if (!e.repeat) togglePlay(); }
  }

  function wire() {
    el.secs.value = store.get('secs', 5);
    el.scope.value = store.get('scope', 'selection');
    setRandom(store.get('random', false));
    setShowData(store.get('showData', false));
    const keysOpen = store.get('keysOpen', true);
    if (keysOpen) el.keys.setAttribute('open', ''); else el.keys.removeAttribute('open');
    el.keys.addEventListener('toggle', () => store.set('keysOpen', !!el.keys.open));

    el.play.addEventListener('click', click(togglePlay));
    el.vplay.addEventListener('click', click(togglePlay));
    el.prev.addEventListener('click', click(() => manual('prev')));
    el.vprev.addEventListener('click', click(() => manual('prev')));
    el.next.addEventListener('click', click(() => manual('next')));
    el.vnext.addEventListener('click', click(() => manual('next')));
    el.vclose.addEventListener('click', click(closeViewer));
    el.rand.addEventListener('click', click(() => setRandom(!S.pl.random)));
    el.vrand.addEventListener('click', click(() => setRandom(!S.pl.random)));
    el.showdata.addEventListener('click', click(() => setShowData(!S.showData)));

    el.secs.addEventListener('change', () => {
      const v = getSecs();
      el.secs.value = v;
      store.set('secs', v);
      if (S.playing && S.loaded) schedule(S.token);
    });
    el.scope.addEventListener('change', () => store.set('scope', el.scope.value));

    wireBox('tags');
    wireBox('folders');

    el.viewer.addEventListener('mousemove', wake);
    el.img.addEventListener('dblclick', closeViewer);

    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('keyup', (e) => { if (S.open && e.code === 'Space' && !isTyping(e.target)) e.preventDefault(); });

    document.addEventListener('fullscreenchange', () => {
      if (!document.fullscreenElement && S.fs === 'html' && S.open) closeViewer();
    });

    renderButtons();
  }

  async function updateCount() {
    try {
      const n = eagle.item.countSelected ? await eagle.item.countSelected() : (await eagle.item.getSelected()).length;
      el.count.textContent = n + ' selected';
    } catch (e) {}
  }

  wire();

  if (typeof eagle !== 'undefined') {
    eagle.onPluginCreate(async () => {
      try { document.body.setAttribute('theme', await eagle.app.theme); } catch (e) {}
      updateCount();
    });
    eagle.onThemeChanged((t) => document.body.setAttribute('theme', t));
  } else {
    setStatus('Eagle API not found - open this as an Eagle plugin.');
  }
})();
