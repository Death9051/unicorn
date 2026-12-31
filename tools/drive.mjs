// Starts the built game hidden, with its own temporary save folder, and lets a script look at it and click.
import { spawn } from 'node:child_process'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import electron from 'electron'

export async function launch({ port = 9333, home = mkdtempSync(join(tmpdir(), 'uw-test-')) } = {}) {
  const p = spawn(electron, ['.', '--test', `--remote-debugging-port=${port}`], { env: { ...process.env, UW_HOME: home }, stdio: 'ignore' })
  const wait = ms => new Promise(r => setTimeout(r, ms))
  let page
  for (let i = 0; i < 60 && !page; i++) {
    await wait(250)
    page = await fetch(`http://127.0.0.1:${port}/json`).then(r => r.json()).then(l => l.find(t => t.type === 'page')).catch(() => null)
  }
  if (!page) { p.kill(); throw new Error('game did not start') }
  const ws = new WebSocket(page.webSocketDebuggerUrl)
  await new Promise(r => { ws.onopen = r })
  let id = 0
  const pending = new Map(), errors = []
  ws.onmessage = e => {
    const m = JSON.parse(e.data)
    if (m.id) { pending.get(m.id)(m); pending.delete(m.id) }
    else if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text)
    else if (m.method === 'Runtime.consoleAPICalled' && ['error', 'warning'].includes(m.params.type)) errors.push(m.params.args.map(a => a.value ?? a.description).join(' '))
    else if (m.method === 'Log.entryAdded' && m.params.entry.level === 'error') errors.push(m.params.entry.text + ' ' + (m.params.entry.url ?? ''))
  }
  const send = (method, params = {}) => new Promise(r => { pending.set(++id, r); ws.send(JSON.stringify({ id, method, params })) })
  await send('Runtime.enable'); await send('Log.enable')
  const run = async expression => {
    const { result } = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })
    if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description ?? result.exceptionDetails.text)
    return result.result.value
  }
  // Coordinates are in game pixels; the canvas may be scaled and centred in the window.
  const mouse = async (type, gx, gy, button = 'none', buttons = 0) => {
    const [l, t, w, h] = await run(`(()=>{const b=document.querySelector("canvas").getBoundingClientRect();return [b.left,b.top,b.width,b.height]})()`)
    const x = l + gx * w / 1920, y = t + gy * h / 1080
    return send('Input.dispatchMouseEvent', { type, x, y, button, buttons, clickCount: type === 'mouseMoved' ? 0 : 1 })
  }
  const move = async (x, y, buttons = 0) => { await mouse('mouseMoved', x, y, buttons ? 'left' : 'none', buttons); await wait(35) }
  const click = async (x, y) => { await move(x, y); await mouse('mousePressed', x, y, 'left', 1); await wait(45); await mouse('mouseReleased', x, y, 'left', 0); await wait(90) }
  const key = (type, name, code) => send('Input.dispatchKeyEvent', { type, key: name, code: name, windowsVirtualKeyCode: code })
  const shot = async file => { const { result } = await send('Page.captureScreenshot', { format: 'png' }); writeFileSync(file, Buffer.from(result.data, 'base64')) }
  const scene = async name => { for (let i = 0; i < 120; i++) { if (await run(`!!window.game?.scene?.isActive('${name}')`)) return wait(250); await wait(120) } throw new Error('scene ' + name + ' did not open') }
  /** Presses a menu button by its text. */
  const press = async text => {
    const at = await run(`(()=>{for(const s of game.scene.getScenes(true)){const f=l=>{for(const o of [...l].reverse()){if(o.type==='Text'&&o.text===${JSON.stringify(text)}&&o.parentContainer?.input){const m=o.parentContainer.getWorldTransformMatrix();return [m.tx,m.ty]}if(o.list){const r=f(o.list);if(r)return r}}};const r=f(s.children.list);if(r)return r}})()`)
    if (!at) throw new Error('no button: ' + text)
    await click(...at)
  }
  const exited = new Promise(r => p.once('exit', r))
  const close = () => new Promise(r => { p.once('exit', r); ws.close(); p.kill() })
  return { exited, press, run, move, click, key, shot, scene, wait, close, errors, home, mouse }
}
