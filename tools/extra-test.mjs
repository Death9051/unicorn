// node tools/extra-test.mjs hit|effects|hints|author [screenshot folder]
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { launch } from './drive.mjs'
const [what, out] = process.argv.slice(2)
const home = mkdtempSync(join(tmpdir(), 'uw-test-')); mkdirSync(join(home, 'save'))
const save = (n, d) => writeFileSync(join(home, 'save', n + '.json'), JSON.stringify(d))
const game = o => save('game', { code: [1, 2, 3], parts: {}, tray: [], flags: { letter: true, box: true }, stool: 'home', ...o })
save('settings', { lang: process.argv[4] ?? 'ru' })
if (what === 'hit') game({ tray: ['item_scarf', 'item_screwdriver'] })
if (what === 'effects') game({ tray: ['mane_player', 'tail_player', 'horn_player', 'eyes_player', 'legs_player', 'heart_player', 'item_knife'] })
if (what === 'hints') game({ parts: { mane: { id: 'mane_toy' }, horn: { id: 'horn_toy' }, eyes: { id: 'eyes_toy' } }, tray: ['item_knife'], flags: { letter: true, box: true, knife: true } })
if (what === 'author') { game({}); save('meta', { endings: ['chimera'], last: null, gone: false }) }
const g = await launch({ port: 9470 + ['hit', 'effects', 'hints', 'author'].indexOf(what), home })
const R = `game.scene.getScene('room')`
let bad = 0, n = 0
const ok = (s, v, more = '') => { if (!v) bad++; console.log(v ? 'ok  ' : 'FAIL', what, s, v ? '' : more) }
const shot = () => out && g.shot(`${out}/${what}${String(++n).padStart(2, '0')}.png`)
const st = () => g.run(`JSON.parse(JSON.stringify(${R}.g))`)
const pan = x => g.run(`(()=>{const w=${R}.world;w.x=Math.min(0,Math.max(-2560,960-${x}));return w.x})()`)
const at = async (x, y) => { const w = await pan(x); await g.click(x + w, y); await g.wait(120) }
const pick = async id => { await g.wait(450); await g.click(await g.run(`${R}.slots.find(s=>s.id==='${id}').x`), 975); await g.wait(120) }
try {
  await g.scene('menu')
  if (what !== 'author') { await g.press(process.argv[4] === 'ua' ? 'Продовжити' : 'Продолжить'); await g.scene('room') }
  if (what === 'hit') {
    // every small item is taken by a click clearly beside its picture
    const beside = async (name, id, dx, dy) => {
      const b = await g.run(`(()=>{const r=${R},b=r.things.filter(t=>t.name==='${name}'&&t.img.visible).pop().img.getBounds();return [b.centerX-r.world.x,b.centerY,b.width/2,b.height/2]})()`)
      await at(b[0] + dx * (b[2] + 24), b[1] + dy * (b[3] + 24)); ok(`${id} from beside`, (await st()).tray.includes(id), (await st()).tray.join(' '))
    }
    await beside('comb', 'item_comb', 0, -1); await beside('yarn', 'item_yarn', 0, 1); await beside('net', 'item_net', 1, 0); await beside('scarf', 'item_scarf', -1, 0)
    await at(1745, 480); ok('food moved', (await st()).flags.food); await beside('key', 'item_key', 0, 1)
    await at(3300, 300); await beside('cheese', 'item_cheese', 1, 0); await beside('feet', 'item_feet_raw', 0, 1)
    // held items reach their target from a distance
    await at(3200, 250)
    const use = async (id, x, y, flag) => { const w = await pan(x); await pick(id); await g.click(x + w, y); await g.wait(150); ok(`${id} near its target`, (await st()).flags[flag], JSON.stringify(await st())) }
    await use('item_screwdriver', 2160, 340, 'clock'); await use('item_key', 2740, 380, 'cage'); await use('item_cheese', 2990, 830, 'baited'); await use('item_comb', 960, 520, 'cat')
    await use('item_scarf', 3436, 240, 'scarfOn'); await use('item_net', 1900, 350, 'fish')
    await at(2990, 60); await g.wait(3800); await at(2920, 690); ok('rat tail from beside', (await st()).tray.includes('tail_animal'))
    ok('screwdriver waits for the goat', (await st()).tray.includes('item_screwdriver'))
    await at(2240, 230); ok('clock is not taken twice', (await st()).tray.filter(x => x === 'heart_toy').length === 1)
    // the safe keeps its digits
    await g.click(1785, 975); await g.wait(200); await g.click(1400, 450); await g.wait(150); await g.click(1400, 450); await g.wait(200)
    await g.click(660, 390); await g.click(1010, 480); await g.click(1200, 670); await shot()
    ok('safe digits', JSON.stringify((await st()).dial) === '[2,2,9]', JSON.stringify((await st()).dial)); await g.click(1690, 110); await g.wait(150)
    ok('digits are in the save', JSON.stringify(await g.run(`host.load('game').dial`)) === '[2,2,9]')
  }
  if (what === 'effects') {
    ok('heart is heard', await g.run(`game.sound.getAllPlaying().some(s=>s.key==='heartbeat')`))
    await g.run(`(()=>{const r=${R};for(const s of ['mane','tail','horn','eyes','legs','heart'])r.g.flags['cut_'+s]=true;r.commit();r.effects()})()`)
    ok('heart is silent, breath is heard', await g.run(`(()=>{const k=game.sound.getAllPlaying().map(s=>s.key);return !k.includes('heartbeat')&&k.includes('breath')})()`))
    await g.move(700, 500); await g.wait(4500); await shot()
    ok('own cursor', await g.run(`game.canvas.style.cursor`) === 'none')
    await pick('eyes_player'); await g.move(1000, 600); await g.wait(500); await shot(); await g.click(1000, 780); await g.wait(400)
    ok('part used on the unicorn in the room goes on', !!(await st()).parts.eyes, JSON.stringify(await st())); await shot()
    await g.click(1850, 70); await g.wait(200); await g.click(400, 860); await g.wait(300); await g.click(960, 500); await g.wait(300); await shot(); await g.click(1790, 120); await g.wait(200)
    await g.run(`${R}.input.keyboard.emit('keydown-ESC')`); await g.wait(200); await shot(); await g.press('В меню'); await g.press('Да'); await g.scene('menu')
    ok('real cursor is back', (await g.run(`game.canvas.style.cursor`)).startsWith('url')); await shot()
    await g.press('Продолжить'); await g.scene('room'); ok('effects stay after continue', await g.run(`!!${R}.shaky&&!!${R}.dark&&!!${R}.breath`))
  }
  if (what === 'hints') {
    const wait = () => g.run(`void(${R}.idle=1e9)`).then(() => g.wait(200))
    ok('no hints at first', !Object.keys((await st()).hints).length)
    for (let i = 0; i < 9; i++) await wait()
    const h = (await st()).hints; ok('three for each empty place, none for the filled', h.tail === 7 && h.legs === 7 && h.heart === 7 && !h.mane, JSON.stringify(h)); await wait()
    await g.click(400, 860); await g.wait(250); await g.click(960, 500); await g.wait(200); await shot(); await g.click(1300, 500); await g.wait(300); await shot()
    await g.run(`(()=>{const r=${R};r.closeOverlay();r.g.parts={};r.g.hints={mane:7,tail:7,horn:7,eyes:7,legs:7,heart:7};r.commit()})()`)
    await g.click(400, 860); await g.wait(250); await g.click(960, 500); await g.wait(200); await g.click(1300, 500); await g.wait(300); await shot()
  }
  if (what === 'author') {
    await g.press('Автор'); await g.scene('author'); await shot()
    const sym = i => g.click(960 + (i - 3.5) * 106, 712)
    await sym(0); await sym(1); await sym(2); await g.wait(300); ok('wrong symbols', await g.run(`host.load('meta').author!==1`)); await shot()
    await g.click(620, 440); await sym(1); await sym(5); await sym(3); await g.wait(2200); ok('right symbols', await g.run(`host.load('meta').author===1`)); await shot()
    await g.press('Назад'); await g.scene('menu'); await g.press('Продолжить'); await g.scene('room')
    await at(2240, 230); await g.wait(200)
    const drag = async (a, len, b) => { const p = k => [960 + Math.sin(k * Math.PI / 6) * len, 540 - Math.cos(k * Math.PI / 6) * len]; await g.move(...p(a)); await g.mouse('mousePressed', ...p(a), 'left', 1); for (let k = a; k <= b; k++) await g.move(...p(k), 1); await g.mouse('mouseReleased', ...p(b), 'left', 0); await g.wait(120) }
    await drag(0, 250, 8); await shot(); ok('not yet', await g.run(`host.load('meta').author===1`))
    await drag(0, 150, 3); ok('right time opens it', await g.run(`host.load('meta').author===2`)); await g.scene('menu')
    await g.press('Автор'); await g.scene('author'); await g.wait(300); await shot()
    await g.press('Назад'); await g.scene('menu'); ok('back', true)
  }
} catch (e) { bad++; console.log('ERR', what, e); await shot() }
if (g.errors.length) { bad++; console.log('page errors:', g.errors.slice(0, 5)) }
await g.close(); console.log(what, bad ? bad + ' problems' : 'all good'); process.exit(bad ? 1 : 0)
