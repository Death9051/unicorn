// Assembles unicorns with real clicks: node tools/bench-test.mjs toy|animal|player [screenshot folder]
import { launch } from './drive.mjs'
const [kind, out] = process.argv.slice(2)
const g = await launch({ port: { toy: 9361, animal: 9362, player: 9363 }[kind] })
const R = `game.scene.getScene('room')`
let bad = 0, n = 0
const ok = (what, v) => { if (!v) bad++; console.log(v ? 'ok  ' : 'FAIL', kind, what) }
const shot = () => out && g.shot(`${out}/${kind}${++n}.png`)
const st = () => g.run(`JSON.parse(JSON.stringify(${R}.g))`)
const pick = async id => { await g.wait(80); await g.click(await g.run(`${R}.slots.find(s=>s.id==='${id}').x`), 975); await g.wait(320) }
// parts go on by a click anywhere on the unicorn
const place = async (slot, x = 960, y = 600) => { await pick(`${slot}_${kind}`); await g.move(x, y); if (slot === 'legs') await shot(); await g.click(x, y); await g.wait(250) }
try {
  await g.scene('menu'); await g.press('Играть'); await g.scene('room'); await g.click(1440, 90)
  const slots = ['mane', 'tail', 'horn', 'eyes', 'legs', 'heart']
  await g.run(`(()=>{const r=${R};r.g.flags.box=true;r.g.tray=${JSON.stringify(kind === 'player' ? ['item_knife'] : slots.map(s => s + '_' + kind))};r.commit();r.world.x=-1280})()`)
  await g.click(2240 - 1280, 780); await g.wait(200); ok('bench opens', await g.run(`!!${R}.bench`)); await shot()
  if (kind === 'player') {
    const spots = { mane: [750, 442], tail: [1400, 617], horn: [588, 382], eyes: [554, 485], legs: [710, 772], heart: [702, 651] }
    for (const s of slots) { await pick('item_knife'); await g.move(...spots[s]); await g.wait(80); if (s === 'heart') await shot(); await g.click(...spots[s]); await g.wait(3100) }
    ok('six parts cut, knife stays', (await st()).tray.length === 7); await shot()
    await pick('item_knife'); await g.click(...spots.eyes); await g.wait(400); ok('no second eye', (await st()).tray.length === 7)
  }
  await place('horn', 60, 60); ok('past the unicorn it stays in the tray', !(await st()).parts.horn)
  await place('horn', 1500, 800); ok('any order, any spot', JSON.stringify((await st()).parts) === JSON.stringify({ horn: { id: 'horn_' + kind } }))
  await place('legs', 700, 500); ok('legs stand it up', await g.run(`${R}.bench.doll.body.y===0`))
  const still = await g.run(`(()=>{const f=l=>l.map(o=>o.list?f(o.list):[o.x,o.y,o.angle,o.scaleX]);window.pose=()=>JSON.stringify(f([${R}.bench.doll.root]));return window.pose()})()`)
  await g.move(300, 300); await g.wait(700); ok('stands still', await g.run(`window.pose()`) === still)
  await place('eyes', 400, 300); await place('tail', 1400, 400); await shot(); await place('mane', 900, 700)
  let s = await st(); ok('five on', Object.keys(s.parts).length === 5)
  ok('saved', JSON.stringify(s) === JSON.stringify(await g.run(`host.load('game')`)))
  await g.click(1850, 70); await g.wait(200); ok('bench closes', !await g.run(`${R}.bench`)); await shot()
  await g.run(`void ${R}.scene.start('menu')`); await g.scene('menu'); await g.press('Продолжить'); await g.scene('room')
  await g.wait(200); await g.click(960, 640); await g.wait(200); ok('opens again after continue', await g.run(`!!${R}.bench && ${R}.bench.doll.body.y===0`))
  await place('heart'); await g.wait(300); await shot()
  // the ending
  const E = `game.scene.getScene('ending')`
  await g.scene('ending')
  ok('right ending', await g.run(`${E}.kind`) === { toy: 'soulless', animal: 'chimera', player: 'unicorn' }[kind])
  ok('trophy kept, game over', await g.run(`host.load('meta').endings.length===1 && !!host.load('meta').last.parts.heart && host.load('game')===null`))
  await g.wait(1200); await shot()
  for (let i = 0; i < 5; i++) { await g.wait(1900); await shot() }
  await g.wait(1200); await shot()
  await g.press('В меню'); await g.scene('menu'); await g.press('Играть'); await g.scene('room'); await g.click(1440, 90); await g.wait(150)
  ok('new game is empty', Object.keys((await st()).parts).length === 0)
  await g.run(`${R}.world.x=-1600`); const tx = { toy: 2560, animal: 2645, player: 2730 }[kind] - 1600
  await g.move(tx, 760); await g.wait(250); ok('trophy on the desk', await g.run(`${R}.tip.visible && ${R}.tip.name.startsWith('name_')`)); await shot()
  if (kind === 'toy') {
    // counting: toy body and head are 2 toys; [parts, expected]
    const cases = [['aaaapp', 'chimera'], ['ttaaap', 'soulless'], ['taaatp', 'soulless'], ['aaattp', 'soulless'], ['taaapa', 'chimera'], ['aaappp', 'unicorn'], ['pppaaa', 'chimera'], ['tpppap', 'unicorn'], ['tpppaa', 'unicorn']]
    for (const [c, want] of cases) {
      const parts = Object.fromEntries(slots.map((s, i) => [s, { id: s + '_' + { t: 'toy', a: 'animal', p: 'player' }[c[i]], dx: 0, dy: 0, a: 0 }]))
      await g.run(`(()=>{game.registry.remove('game');host.save('game',{code:[1,2,3],tray:[],flags:{box:true,letter:true},stool:'home',parts:${JSON.stringify(parts)}});for(const s of game.scene.getScenes(true))s.scene.start('room')})()`)
      await g.wait(150); await g.scene('ending'); const k = await g.run(`${E}.kind`); ok(c + ' = ' + k, k === want)
    }
  }
} catch (e) { bad++; console.log('ERR', kind, e); await shot() }
if (g.errors.length) { bad++; console.log('page errors:', g.errors.slice(0, 8)) }
await g.close(); console.log(kind, bad ? bad + ' problems' : 'all good'); process.exit(bad ? 1 : 0)
