// Plays the workshop with real clicks: takes every item, solves every puzzle, checks the save. Screenshots go to argv[2].
import { launch } from './drive.mjs'
const out = process.argv[2]
const g = await launch({ port: 9343 })
let n = 0, bad = 0
const shot = () => out && g.shot(`${out}/p${String(++n).padStart(2, '0')}.png`)
const st = () => g.run(`JSON.parse(JSON.stringify(game.scene.getScene('room').g))`)
const pan = x => g.run(`(()=>{const w=game.scene.getScene('room').world;w.x=Math.min(0,Math.max(-2560,960-${x}));return w.x})()`)
const at = async (x, y) => { const w = await pan(x); await g.click(x + w, y) }
const tray = async id => { const s = await g.run(`game.scene.getScene('room').slots.find(s=>s.id==='${id}')?.x`); if (!s) throw new Error('not in tray: ' + id); await g.wait(420); await g.click(s, 975) }
const on = async (id, x, y) => { const w = await pan(x); await tray(id); await g.click(x + w, y) }
const has = async (what, ...ids) => { const s = await st(); const ok = ids.every(i => i[0] === '-' ? !s.tray.includes(i.slice(1)) : s.tray.includes(i)); if (!ok) bad++; console.log(ok ? 'ok  ' : 'FAIL', what, ok ? '' : s.tray.join(' ')) }
try {
  await g.scene('menu'); await g.press('Играть'); await g.scene('room')
  await g.click(1440, 90); await shot()
  await at(1230, 760); await shot(); await at(1230, 760); await at(1800, 860); await g.wait(500); await shot()
  await g.click(1100, 500); await g.wait(200); await shot(); await g.click(1300, 500); await g.wait(200); await shot(); await g.click(1790, 100)
  await at(760, 602); await has('comb', 'item_comb')
  await at(1580, 750); await has('yarn', 'item_yarn')
  await at(1500, 600); await has('branch', 'item_branch'); await shot()
  await on('item_comb', 960, 660); await has('cat hair', 'mane_animal', 'item_comb')
  await at(2075, 340); await has('net', 'item_net')
  await at(1759, 490); await at(1762, 510); await has('key', 'item_key')
  await on('item_net', 1900, 450); await has('fish eyes', 'eyes_animal', '-item_net'); await shot()
  await on('item_key', 2611, 400); await has('bird heart', 'heart_animal', '-item_key')
  await at(2240, 230); await at(2240, 230); await has('clock needs a tool', '-heart_toy'); await shot()
  await at(2960, 590); await g.wait(150); await shot(); await at(2900, 575); await has('sewing box', 'eyes_toy', 'item_needles')
  await at(2900, 660)
  await at(2750, 660); await has('stool', 'stool')
  await at(3300, 300); await g.wait(150); await shot(); await at(3325, 520); await at(3320, 632); await has('fridge', 'item_cheese', 'item_feet_raw'); await at(3200, 250)
  await on('item_cheese', 2990, 740); await on('item_feet_raw', 2900, 425); await g.wait(600); await shot(); await g.wait(4200); await shot()
  await at(2910, 425); await at(2990, 740); await has('rat tail and chicken legs', 'tail_animal', 'legs_animal')
  await at(4135, 300); await has('scarf', 'item_scarf'); await on('item_scarf', 3436, 400); await g.wait(100); await shot()
  await on('item_comb', 3436, 400); await has('scarf threads', 'mane_toy', '-item_comb'); await shot()
  await on('stool', 1500, 500); await at(1484, 90); await has('tree top', 'horn_toy'); await shot()
  await at(1530, 640); await on('stool', 790, 200); await g.click(1785, 975); await g.wait(200); await shot()
  await g.click(500, 450); await g.wait(150); await g.click(950, 450); await g.wait(150); await shot(); await g.click(500, 450); await g.click(950, 450); await has('drawers', 'item_chisel', 'item_screwdriver')
  await g.click(1400, 450); await g.wait(200); await g.click(1400, 450); await g.wait(200); await g.click(960, 758); await g.wait(350)
  const { code } = await st()
  for (const i of [0, 1, 2]) for (let k = 1; k < code[i]; k++) await g.click(708 + i * 250, 438)
  await shot(); await g.click(960, 758); await g.wait(200); await shot(); await g.click(955, 610); await has('knife', 'item_knife'); await g.wait(200)
  await on('item_screwdriver', 2240, 230); await has('clockwork', 'heart_toy', 'item_screwdriver'); await on('item_screwdriver', 790, 200); await has('goat horn', 'horn_animal', '-item_screwdriver'); await shot()
  await tray('item_needles'); const y = await g.run(`game.scene.getScene('room').slots.find(s=>s.id==='item_yarn').x`); await g.click(y, 975); await g.wait(1500); await shot(); await g.wait(2900); await has('knitted tail', 'tail_toy', '-item_yarn')
  await tray('item_chisel'); await g.click(await g.run(`game.scene.getScene('room').slots.find(s=>s.id==='item_branch').x`), 975); await g.wait(200)
  await g.move(385, 520); await g.mouse('mousePressed', 385, 520, 'left', 1)
  for (const y of [505, 550, 595]) { for (let x = 385; x <= 1480; x += 60) await g.move(x, y, 1); if (y === 505) await shot() }
  await g.mouse('mouseReleased', 1480, 595, 'left', 0); await g.wait(1700); await has('carved legs', 'legs_toy', '-item_chisel')
  await g.wait(500); await pan(2240); await g.move(700, 975); await g.wait(200); await shot()
  await g.move(5, 500); await g.wait(500); const x1 = await g.run(`game.scene.getScene('room').world.x`); console.log(x1 > -1280 ? 'ok   turns left' : 'FAIL turn'); if (x1 <= -1280) bad++
  await g.move(900, 300)
  const before = await st(), saved = await g.run(`host.load('game')`); const same = JSON.stringify(before) === JSON.stringify(saved); if (!same) bad++; console.log(same ? 'ok   saved' : 'FAIL save')
  await g.run(`game.scene.getScene('room').input.keyboard.emit('keydown-ESC')`); await g.wait(200); await shot()
  await g.press('В меню'); await g.wait(200); await shot(); await g.press('Да'); await g.scene('menu'); await shot(); await g.press('Продолжить'); await g.scene('room'); await g.wait(200); await shot()
  await has('continue', ...before.tray)
} catch (e) { bad++; console.log('ERR', e); await shot() }
if (g.errors.length) { bad++; console.log('page errors:', g.errors.slice(0, 8)) }
console.log(bad ? bad + ' problems' : 'all good')
await g.close(); process.exit(bad ? 1 : 0)
