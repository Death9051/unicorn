// Оболочка Electron: полноэкранное окно, портативные сохранения рядом с exe.
const { app, BrowserWindow, ipcMain, Menu } = require('electron');
const path = require('path');
const fs = require('fs');

// Папка игры: рядом с exe в собранной версии, корень проекта при разработке.
const baseDir = app.isPackaged ? path.dirname(app.getPath('exe')) : path.join(__dirname, '..');
const saveDir = path.join(baseDir, 'save');

let saveOk = true;
try {
  fs.mkdirSync(path.join(saveDir, 'electron'), { recursive: true });
  const probe = path.join(saveDir, '.write-test');
  fs.writeFileSync(probe, 'ok');
  fs.unlinkSync(probe);
  // Служебные файлы Chromium тоже кладём в save/, чтобы не трогать AppData.
  app.setPath('userData', path.join(saveDir, 'electron'));
  app.setPath('sessionData', path.join(saveDir, 'electron'));
} catch (e) {
  saveOk = false;
}

// Игре не нужен интернет: отключаем фоновые обновления компонентов Chromium.
app.commandLine.appendSwitch('disable-component-update');

let win = null;

function createWindow() {
  Menu.setApplicationMenu(null);
  win = new BrowserWindow({
    width: 1600,
    height: 900,
    fullscreen: true,
    backgroundColor: '#0e131b',
    autoHideMenuBar: true,
    title: 'Единорог',
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      autoplayPolicy: 'no-user-gesture-required',
    },
  });
  win.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
}

const fileOf = (name) => path.join(saveDir, name.replace(/[^a-z0-9_-]/gi, '') + '.json');

ipcMain.handle('save:status', () => ({ ok: saveOk, dir: saveDir }));
ipcMain.handle('save:read', (_e, name) => {
  try { return fs.readFileSync(fileOf(name), 'utf8'); } catch { return null; }
});
ipcMain.handle('save:write', (_e, name, data) => {
  if (!saveOk) return false;
  try {
    const f = fileOf(name);
    fs.writeFileSync(f + '.tmp', data, 'utf8');
    fs.renameSync(f + '.tmp', f);
    return true;
  } catch { return false; }
});
ipcMain.handle('save:remove', (_e, name) => {
  try { fs.unlinkSync(fileOf(name)); } catch {}
  return true;
});
ipcMain.handle('win:fullscreen', (_e, on) => { if (win) win.setFullScreen(!!on); return true; });
ipcMain.handle('win:isFullscreen', () => (win ? win.isFullScreen() : false));
ipcMain.handle('app:quit', () => { app.quit(); return true; });

app.whenReady().then(createWindow);
app.on('window-all-closed', () => app.quit());
