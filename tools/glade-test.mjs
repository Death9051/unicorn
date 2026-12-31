// The glade in one of its states: node tools/glade-test.mjs empty|soulless|chimera|unicorn [screenshot folder]
import { launch } from './drive.mjs'
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
const [kind, out, legs] = process.argv.slice(2) // legs: toy|animal, to see the escape with other legs
const port = (legs ? { toy: 10, animal: 20 }[legs] : 0) + { empty: 9371, soulless: 9372, chimera: 9373, unicorn: 9374 }[kind]
const v = { soulless: 'toy', chimera: 'animal', unicorn: 'player' }[kind]
const home = mkdtempSync(join(tmpdir(), 'uw-test-'))
mkdirSync(join(home, 'save'))
if (v) writeFileSync(join(home, 'save', 'meta.json'), JSON.stringify({ endings: [kind], last: { kind, parts: Object.fromEntries(['mane', 'tail', 'horn', 'eyes', 'legs', 'heart'].map(s => [s, { id: `${s}_${s === 'legs' && legs || v}`, dx: 0, dy: 0, a: 0 }])) } }))
let bad = 0, n = 0, g
const ok = (what, x) => { if (!x) bad++; console.log(x ? 'ok  ' : 'FAIL', kind, what) }
const shot = () => out && g.shot(`${out}/g_${kind}${legs ?? ''}${String(++n).padStart(2, '0')}.png`)
const open = async () => { g = await launch({ port, home }); await g.scene('menu'); await g.press('Полянка'); await g.scene('glade') }
try {
  await open(); await g.wait(700); await shot()
  ok('right state', await g.run(`game.scene.getScene('glade').mode`) === kind)
  if (kind === 'unicorn') {
    const seen = g.exited.then(() => true)
    const film = (async () => { try { await g.wait(5600); for (let i = 0; i < 22; i++) { await Promise.race([shot(), g.exited]); await g.wait(330) } } catch { /* the game has closed */ } })()
    ok('closes the game itself', await Promise.race([seen, g.wait(30000).then(() => false)])); await Promise.race([film, g.wait(500)])
    ok('remembered', JSON.parse(readFileSync(join(home, 'save', 'meta.json'))).gone === true)
    ok('no errors', !g.errors.length); if (g.errors.length) console.log(g.errors.slice(0, 5))
    await open(); await g.wait(700); await shot(); ok('gone next time', await g.run(`game.scene.getScene('glade').mode`) === 'gone')
  } else if (kind === 'chimera') for (let i = 0; i < 8; i++) { await g.wait(1100); await shot() }
  await g.press('Назад'); await g.scene('menu'); await shot(); ok('back to the menu', true)
} catch (e) { bad++; console.log('ERR', kind, e) }
if (g.errors.length) { bad++; console.log('page errors:', g.errors.slice(0, 5)) }
await g.close(); console.log(kind, bad ? bad + ' problems' : 'all good'); process.exit(bad ? 1 : 0)
