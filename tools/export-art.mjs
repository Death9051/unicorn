// Exports every coded layer of art/*.pcraft to public/art/<code>.png and writes public/art/art.json
// (code -> position on its own canvas; room layers -> position inside the 4480x1080 panorama).
// Usage: node tools/export-art.mjs [file ...]    PHOTOCRAFT_DIR overrides the PhotoCraft folder.
import { spawn } from 'node:child_process'
import { createInterface } from 'node:readline'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import sharp from 'sharp'

const pc = process.env.PHOTOCRAFT_DIR ?? 'D:/New Folder/Новая папка/PhotoCraft'
const art = resolve('art'), out = resolve('public/art')
mkdirSync(out, { recursive: true })
const json = f => JSON.parse(readFileSync(join(art, f), 'utf8'))
const slots = Object.assign({}, ...Object.values(json('ui_slots.json')), json('items_slots.json').items)
const offsets = json('room_offsets.json')
const all = ['items', 'digits', 'room_bg', 'room_left', 'room_center', 'room_right', 'room_desk', 'unicorn',
  'closeup_desk', 'closeup_safe', 'closeup_craft', 'closeup_other', 'build_bg', 'ending_soulless', 'ending_unicorn',
  'glade', 'author', 'symbols', 'scares', 'ui_menu', 'ui_settings', 'ui_author', 'ui_panels', 'ui_game']
const unused = /^(scare_)/
const files = process.argv.length > 2 ? process.argv.slice(2) : all
const manifestPath = join(out, 'art.json')
const manifest = existsSync(manifestPath) ? JSON.parse(readFileSync(manifestPath, 'utf8')) : {}
const pivots = {}

async function exportFile(name) {
  const tmp = mkdtempSync(join(tmpdir(), 'uw-art-'))
  const p = spawn(join(pc, 'photocraft-cli.exe'), ['serve', '--automation-read-root', art, '--automation-write-root', tmp], { cwd: pc, stdio: ['pipe', 'pipe', 'ignore'] })
  const lines = createInterface({ input: p.stdout })[Symbol.asyncIterator]()
  let id = 0
  const call = async (method, params = {}) => {
    p.stdin.write(JSON.stringify({ id: ++id, method, params }) + '\n')
    const { value } = await lines.next()
    const r = JSON.parse(value)
    if (!r.ok) throw new Error(`${name}: ${method} ${value}`)
    return r.result
  }
  const show = (layer, visible) => call('engine.execute', { command: 'layer.setProps', params: { layer, visible } })
  try {
    await call('doc.open', { path: join(art, name + '.pcraft').replaceAll('\\', '/') })
    const leaves = []
    const walk = async ls => {
      for (const l of ls) {
        if (l.children?.length) { if (!l.visible) await show(l.id, true); await walk(l.children) }
        else { leaves.push(l); if (l.visible) await show(l.id, false) }
      }
    }
    await walk((await call('doc.inspect')).layers)
    for (const l of leaves) {
      const code = /\[([a-z0-9_]+)\]\s*$/.exec(l.name)?.[1]
      if (!code || code.startsWith('_') || unused.test(code)) continue
      const [bx, by, bw, bh] = l.bounds
      if (code.startsWith('pivot_')) { pivots[code] = [bx + bw / 2, by + bh / 2]; continue }
      await show(l.id, true)
      const full = join(tmp, code + '.png')
      await call('doc.save', { path: full.replaceAll('\\', '/') })
      await show(l.id, false)
      let img, x, y
      const s = slots[code]
      if (s) { img = sharp(full).extract({ left: s[0], top: s[1], width: s[2], height: s[3] }); [x, y] = s }
      else {
        const t = await sharp(full).ensureAlpha().trim({ background: { r: 0, g: 0, b: 0, alpha: 0 }, threshold: 1 }).toBuffer({ resolveWithObject: true })
        img = sharp(t.data); x = -t.info.trimOffsetLeft; y = -t.info.trimOffsetTop
      }
      const info = await img.png({ compressionLevel: 9 }).toFile(join(out, code + '.png'))
      manifest[code] = { x: x + (offsets[name] ?? 0), y, w: info.width, h: info.height }
    }
    console.log(name, 'ok')
  } finally {
    const gone = new Promise(r => p.once('exit', r))
    p.kill(); await gone
    rmSync(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 })
  }
}

const queue = [...files]
await Promise.all(Array.from({ length: 4 }, async () => { while (queue.length) await exportFile(queue.shift()) }))
for (const [k, v] of Object.entries(pivots)) manifest[k] = { x: Math.round(v[0]), y: Math.round(v[1]), w: 0, h: 0 }
writeFileSync(manifestPath, JSON.stringify(Object.fromEntries(Object.entries(manifest).sort()), null, 1))
console.log(Object.keys(manifest).length, 'entries')
