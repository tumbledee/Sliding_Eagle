/*let result = await eagle.dialog.showMessageBox({
    title: "Messagebox title",
    message: "Message from the Plugin process",
    detail: "Ultra message here",
    buttons: ["OK", "Cancel"],
    type: "info"
});

console.log(result);		// {response: 0}*/

const { exec } = require('child_process');
const { randomInt } = require('crypto');
const STORAGE_KEY = 'eagle_inspector_slideshow_v1';

let SelectedFolder = []
let currentFolderId = null;
let currentItemId = null;
let imgPlaylist = [];
let timerId = null;
let playing = false;
let delaySec = 5;
let random = false;
let lastAction = '(none)';
let tickCount = 0;

const el = (id) => document.getElementById(id);

function saveOutTags(){
    siblingItems.forEach(itemId => {
        const taglist = itemId.tags;
        const tagString = taglist.join(", ");
        //save tagString to txt
        //save image to folder
        currentItemId;
    });
}

/**
 * On Play
 * - Get all selected or 
 *   - if fewer than 2 are selected
 *   - Get all folder items
 * - create playlist from itemlit
 * 
 * get currently Set a selected Item
 * 
 * /

// ----------------- 
/** 
 * 
 * @returns returns a list of items
 */
async function getAllSelectedItems(){
    return await eagle.item.getSelected();
}
async function getAllFolderItems(){
    // Check if more than 1 Selection
    //  return selection list if > 1

    // Check if folder is selected
    SelectedFolder = await eagle.folder.getSelected();
    // Check if subfolder is selected
    if(SelectedFolder.length == 0){
        SelectedFolder = await eagle.smartFolder.get();
    }


    
    // Get all images if not.
    currentFolderId = SelectedFolder[0].id

    let evaluateSelection = item;
    if(evaluateSelection.noPreview || evaluateSelection.noThumbnail) return;
    let currentFolder = (await eagle.folder.getSelected())[0];
    let currentFolders = await eagle.folder.getSelected();
    let currentFolderID = currentFolder.id;
    let items = await eagle.item.get({
        folders: currentFolders,
    });
    return items;
}

async function selectItem(itemID){
    let item = await eagle.item.getById(itemID);
    await item.select;
    return item;
}
function openSelectedItem(itemID, windowSwitch){
    let item = selectItem(itemID);
    openItem(item.id, windowSwitch);
}
async function openItem(itemID, windowSwitch){
    await eagle.item.open(itemID, { window: windowSwitch });
}


/* ---------- Debug field ---------- */
// Pass any plain object; it gets pretty-printed live into #debugBox.
// Call this anywhere state changes so the field always reflects reality.
function updateDebug(extra = {}) {
    const snapshot = {
    SelectedFolder: SelectedFolder.length,
    currentFolderId,
    currentItemId,
    imgPlaylist: imgPlaylist.length,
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
async function togglePlay (){

    // fill Playlist
    // check if an image is selected 
    let selectionCount = await eagle.item.countSelected();
    if(selectionCount > 1){
        // Multiple selected images weighted higher than folder
        imgPlaylist = getAllSelectedItems()
    } else{
        // get all items in current folder
        imgPlaylist = getAllFolderItems();
    }

    // Select item
    let itemSelected;
    if(selectionCount != 1){
        if(random){ 
            let startItem = randomInt(imgPlaylist.length -1);
            itemSelected = imgPlaylist[startItem];
        } else {
            itemSelected = imgPlaylist[0];
        }
    }else{
        itemSelected = await eagle.item.getSelected();
    }
    currentItemId = itemSelected.id
    
    selectItem(currentItemId);
    
    

    //pressKey_PowerShell('{ENTER}');
    //pressKey_PowerShell('{ARROWRIGHT}');
    //selected = call();
    //let active = document.getElementById(selected[0].id);
    //active.dispatchEvent(enterEvent);
    //selected = open(selected);
    //lastAction = selected;
    //updateDebug(selected);
    //pressKey_PowerShell('{ENTER}');
    playing = true;
    lastAction = el.toString();
    updateDebug();
    //let currentItemId = eagle.item.getSelected();
    //updateDebug()
}

function toggleStop(){
    playing = false;

    updateDebug();
}

function toggleFullscreen() {
    pressKey_PowerShell('F5');
}

eagle.onPluginCreate(async (plugin) => {
    const theme = await eagle.app.theme;
    document.body.setAttribute('theme', theme);
    lastAction = 'start';
    //updateDebug();
    //loadSettings();
    if (!el('playBtn')) return;

    el('playBtn').addEventListener('click', togglePlay);
    el('stopBtn').addEventListener('click', toggleStop);
    el('fullscreenBtn').addEventListener('click', toggleFullscreen);
    el('randomBtn').addEventListener('click', toggleRandom);
    el('delayInput').addEventListener('change', (e) => {
    delaySec = Math.max(1, parseFloat(e.target.value) || 5);
    //saveSettings();
    //if (playing) scheduleNext();
    });
    lastAction = el.toString();
    await refreshSelection();
    //updateDebug();
});

eagle.onPluginRun(async () =>  {
    let select = await call();
    await eagle.item.open(select.id, { window: true });
    console.log('eagle.onPluginRun');

});