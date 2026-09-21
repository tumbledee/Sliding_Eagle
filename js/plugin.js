/*let result = await eagle.dialog.showMessageBox({
    title: "Messagebox title",
    message: "Message from the Plugin process",
    detail: "Ultra message here",
    buttons: ["OK", "Cancel"],
    type: "info"
});

console.log(result);		// {response: 0}*/

const { exec } = require('child_process');
const STORAGE_KEY = 'eagle_inspector_slideshow_v1';

let currentItemId = null;
let siblingItems = [];
let timerId = null;
let playing = false;
let delaySec = 5;
let random = false;
let lastAction = '(none)';
let tickCount = 0;

const el = (id) => document.getElementById(id);


/* ---------- Debug field ---------- */
// Pass any plain object; it gets pretty-printed live into #debugBox.
// Call this anywhere state changes so the field always reflects reality.
function updateDebug(extra = {}) {
    const snapshot = {
    currentItemId,
    siblingCount: siblingItems.length,
    playing,
    delaySec,
    random,
    tickCount,
    lastAction,
    ...extra,
    };
    el('debugBox').textContent = Object.entries(snapshot)
    .map(([k, v]) => `${k}: ${JSON.stringify(v)}`)
    .join('\n');
}
async function refreshSelection() {
    const items = await eagle.item.getSelected();
    const playBtn = el('playBtn');
    if (items && items.length === 1) {
    currentItemId = items[0].id;
    playBtn.disabled = false;
    setMsg('');
    siblingItems = (items[0].folders && items[0].folders.length)
        ? await eagle.item.get({ folders: items[0].folders })
        : [];
    } else {
    currentItemId = null;
    playBtn.disabled = true;
    setMsg(items && items.length > 1 ? 'Select one image' : 'No selection');
    }
    lastAction = 'refreshSelection';
    updateDebug();
}
//sendKeyToEagle
function pressKey_PowerShell(keyCode) {
    const ps = [
    "Add-Type -AssemblyName System.Windows.Forms;",
    "Add-Type -AssemblyName Microsoft.VisualBasic;",
    "$p = Get-Process -Name 'Eagle' -ErrorAction SilentlyContinue | Select-Object -First 1;",
    "if ($p) {",
    "  [Microsoft.VisualBasic.Interaction]::AppActivate($p.Id);",
    "  Start-Sleep -Milliseconds 10;",
    `  [System.Windows.Forms.SendKeys]::SendWait('${keyCode}');`,
    "}"
    ].join(' ');

    exec(`powershell -NoProfile -NonInteractive -Command "${ps}"`, (err, stdout, stderr) => {
    if (err) {
        setMsg('SendKeys failed - see console');
        console.error('sendKeyToEagle error:', err, stderr);
    }
    });
}

const enterEvent = new KeyboardEvent('keydown', {
  key: 'Enter',
  code: 'Enter',
  bubbles: true,
  cancelable: true
});

async function call(){
    let selected = await eagle.item.getSelected();
    console.log(selected);
    
    return selected;
};
async function open(selected){
    let open = await eagle.open(selected.id);
    return open;
}
function togglePlay (){
    //pressKey_PowerShell('{ENTER}');
    //pressKey_PowerShell('{ARROWRIGHT}');
    //selected = call();
    //let active = document.getElementById(selected[0].id);
    //active.dispatchEvent(enterEvent);
    //selected = open(selected);
    //lastAction = selected;
    //updateDebug(selected);
    //pressKey_PowerShell('{ENTER}');
    lastAction = el.toString();
    updateDebug();
    //let currentItemId = eagle.item.getSelected();
    //updateDebug()
}


eagle.onPluginCreate(async (plugin) => {
    const theme = await eagle.app.theme;
    document.body.setAttribute('theme', theme);
    lastAction = 'start';
    //updateDebug();
    //loadSettings();

    el('playBtn').addEventListener('click', togglePlay);
    //el('stopBtn').addEventListener('click', stop);
    //el('fullscreenBtn').addEventListener('click', toggleFullscreen);
    //el('randomBtn').addEventListener('click', toggleRandom);
    //el('delayInput').addEventListener('change', (e) => {
    //delaySec = Math.max(1, parseFloat(e.target.value) || 5);
    //saveSettings();
    //if (playing) scheduleNext();
    //});
    lastAction = el.toString();
    await refreshSelection();
    //updateDebug();
});

eagle.onPluginRun(async () =>  {
    let select = await call();
    await eagle.item.open(select.id, { window: true });
    console.log('eagle.onPluginRun');

});