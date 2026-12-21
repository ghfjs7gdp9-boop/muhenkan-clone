'use strict';

const { app, BrowserWindow, globalShortcut, ipcMain, clipboard, Tray, Menu, nativeImage } = require('electron');
const path = require('path');
const fs = require('fs');
const { execFile } = require('child_process');
const { convertText } = require('./convert');
const { performCopyAndPaste } = require('./clipboard-restore');

const HOTKEY = 'CommandOrControl+Shift+Space';

let win = null;
let tray = null;

// 設定（既定: 貼り付け後に元のクリップボードを復元する）
const settings = { restoreClipboard: true };

function settingsPath() {
  return path.join(app.getPath('userData'), 'settings.json');
}

function loadSettings() {
  try {
    const data = JSON.parse(fs.readFileSync(settingsPath(), 'utf8'));
    if (typeof data.restoreClipboard === 'boolean') {
      settings.restoreClipboard = data.restoreClipboard;
    }
  } catch (e) { /* 初回起動など。既定値のまま */ }
}

function saveSettings() {
  try {
    fs.writeFileSync(settingsPath(), JSON.stringify(settings), 'utf8');
  } catch (e) {
    console.error('設定を保存できませんでした', e);
  }
}

/** 現在のクリップボード内容（テキスト/HTML/RTF/画像）を退避する。 */
function snapshotClipboard() {
  const formats = clipboard.availableFormats();
  const snap = { text: clipboard.readText() };
  if (formats.some((f) => f.startsWith('text/html'))) snap.html = clipboard.readHTML();
  if (formats.some((f) => f.includes('rtf'))) snap.rtf = clipboard.readRTF();
  const image = clipboard.readImage();
  if (!image.isEmpty()) snap.image = image;
  return snap;
}

function restoreClipboard(snap) {
  if (!snap) return;
  const data = {};
  if (snap.text) data.text = snap.text;
  if (snap.html) data.html = snap.html;
  if (snap.rtf) data.rtf = snap.rtf;
  if (snap.image) data.image = snap.image;
  if (Object.keys(data).length === 0) {
    clipboard.clear();
  } else {
    clipboard.write(data);
  }
}

function createWindow() {
  win = new BrowserWindow({
    width: 600,
    height: 460,
    show: false,
    frame: false,
    resizable: true,
    alwaysOnTop: true,
    skipTaskbar: true,
    backgroundColor: '#ffffff',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });
  win.loadFile(path.join(__dirname, 'renderer', 'index.html'));
  win.on('blur', () => {
    // フォーカスを失ったら隠す（ポップアップらしく）
    if (win && win.isVisible()) win.hide();
  });
  win.on('closed', () => { win = null; });
}

function showWindow() {
  if (!win) createWindow();
  win.show();
  win.focus();
  win.webContents.send('focus-input');
}

function toggleWindow() {
  if (win && win.isVisible() && win.isFocused()) {
    // 表示中にもう一度ホットキー = 変換して貼り付け
    win.webContents.send('convert-and-paste');
  } else {
    showWindow();
  }
}

/** 元のアプリへ Ctrl+V / Cmd+V を送る。失敗したら false。 */
function sendPasteKeystroke() {
  return new Promise((resolve) => {
    const done = (err) => resolve(!err);
    if (process.platform === 'darwin') {
      // アクセシビリティ権限が必要。無ければエラーになるだけ。
      execFile('osascript', [
        '-e', 'tell application "System Events" to keystroke "v" using command down',
      ], { timeout: 3000 }, done);
    } else if (process.platform === 'win32') {
      execFile('powershell.exe', [
        '-NoProfile', '-Command',
        'Add-Type -AssemblyName System.Windows.Forms; [System.Windows.Forms.SendKeys]::SendWait("^v")',
      ], { timeout: 5000 }, done);
    } else {
      resolve(false);
    }
  });
}

ipcMain.handle('convert', async (_event, text) => {
  const r = await convertText(String(text || ''));
  return r;
});

ipcMain.handle('copy', (_event, text) => {
  clipboard.writeText(String(text || ''));
  return true;
});

ipcMain.handle('copy-and-paste', async (_event, text) => {
  // 変換前のクリップボードを退避し、自動ペースト成功後に復元する。
  // ペースト失敗時は変換結果をクリップボードに残す（手動貼り付け用）。
  return performCopyAndPaste({
    text: String(text || ''),
    snapshot: snapshotClipboard,
    writeText: (t) => clipboard.writeText(t),
    readText: () => clipboard.readText(),
    restoreSnapshot: restoreClipboard,
    paste: sendPasteKeystroke,
    restore: settings.restoreClipboard,
    beforePaste: () => { if (win) win.hide(); },
  });
});

ipcMain.on('hide-window', () => { if (win) win.hide(); });

app.whenReady().then(() => {
  loadSettings();
  createWindow();

  const ok = globalShortcut.register(HOTKEY, toggleWindow);
  if (!ok) {
    console.error(`ホットキー ${HOTKEY} を登録できませんでした（他のアプリと競合している可能性）`);
  }

  // トレイ常駐（アイコンは空画像。メニューから開けるようにする）
  try {
    tray = new Tray(nativeImage.createEmpty());
    tray.setToolTip('Muhenkan風 ローマ字変換');
    tray.setContextMenu(Menu.buildFromTemplate([
      { label: '入力欄を開く', click: showWindow },
      {
        label: '貼り付け後に元のクリップボードを復元',
        type: 'checkbox',
        checked: settings.restoreClipboard,
        click: (item) => {
          settings.restoreClipboard = item.checked;
          saveSettings();
        },
      },
      { type: 'separator' },
      { label: '終了', click: () => app.quit() },
    ]));
  } catch (e) {
    console.error('トレイを作成できませんでした', e);
  }

  app.on('activate', showWindow);
});

// ポップアップ常駐アプリなので、ウィンドウを閉じても終了しない
app.on('window-all-closed', () => { /* 何もしない */ });
app.on('will-quit', () => { globalShortcut.unregisterAll(); });
