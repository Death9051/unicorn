const { app, BrowserWindow, ipcMain, protocol, net } = require('electron')
const { existsSync, mkdirSync, readFileSync, writeFileSync, renameSync } = require('node:fs')
const { dirname, join, normalize, sep } = require('node:path')
const { pathToFileURL } = require('node:url')

// Portable: everything lives in save/ next to the exe (or in the project while developing).
const home = process.env.UW_HOME || (app.isPackaged ? dirname(process.execPath) : join(__dirname, '..'))
const saveDir = join(home, 'save')
let writable = true
try {
  mkdirSync(join(saveDir, 'chromium'), { recursive: true })
  writeFileSync(join(saveDir, '.probe'), '')
  app.setPath('userData', join(saveDir, 'chromium'))
} catch { writable = false }

const test = process.argv.includes('--test')
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required')
protocol.registerSchemesAsPrivileged([{ scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } }])

// A second copy would play over the first one and overwrite its saves.
if (!app.requestSingleInstanceLock()) app.exit()
app.on('second-instance', () => { const [w] = BrowserWindow.getAllWindows(); if (w) { if (w.isMinimized()) w.restore(); w.focus() } })

const dist = join(__dirname, '..', 'dist')
const file = name => join(saveDir, name + '.json')
const known = new Set(['game', 'settings', 'meta'])

ipcMain.on('writable', e => { e.returnValue = writable })
ipcMain.on('load', (e, name) => {
  let data = null
  if (known.has(name) && existsSync(file(name))) {
    try { data = JSON.parse(readFileSync(file(name), 'utf8')) } catch { /* damaged save = no save */ }
  }
  e.returnValue = data // the reply goes out on the first assignment, so assign once
})
ipcMain.on('save', (e, name, data) => {
  let ok = false
  if (known.has(name)) {
    try {
      writeFileSync(file(name) + '.tmp', JSON.stringify(data))
      renameSync(file(name) + '.tmp', file(name))
      ok = true
    } catch { /* the game tells the player */ }
  }
  e.returnValue = ok
})
// The unicorn's escape: the game drops out of full screen, then the window closes.
ipcMain.on('windowed', e => {
  const win = BrowserWindow.fromWebContents(e.sender)
  if (!win || test) return
  win.once('leave-full-screen', () => { win.setContentSize(1280, 720); win.center() })
  win.setFullScreen(false)
})
ipcMain.on('quit', () => app.quit())

app.whenReady().then(() => {
  protocol.handle('app', req => {
    const path = normalize(join(dist, decodeURIComponent(new URL(req.url).pathname)))
    if (!path.startsWith(dist + sep)) return new Response('', { status: 403 })
    return net.fetch(pathToFileURL(path).toString())
  })
  const win = new BrowserWindow({
    width: 1920, height: 1080, useContentSize: true, fullscreen: !test, show: !test, backgroundColor: '#000000', autoHideMenuBar: true,
    webPreferences: { preload: join(__dirname, 'preload.cjs'), offscreen: test, backgroundThrottling: false },
  })
  win.removeMenu()
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  win.webContents.on('will-navigate', e => e.preventDefault())
  if (test) win.webContents.setAudioMuted(true)
  win.loadURL('app://game/index.html')
})
app.on('window-all-closed', () => app.quit())
