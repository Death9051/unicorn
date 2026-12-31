// Rare situations: Esc over a question, a new game after an old one, the disk refusing to save, a damaged save.
// node tools/edge-test.mjs esc|fresh|disk|damaged
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { launch } from './drive.mjs'

const what = process.argv[2], port = 9460 + ['esc', 'fresh', 'disk', 'damaged'].indexOf(what)
const home = mkdtempSync(join(tmpdir(), 'uw-edge-')), save = join(home, 'save')
mkdirSync(save)
const part = id => ({ id, dx: 0, dy: 0, a: 0 })
const five = { mane: part('mane_toy'), tail: part('tail_toy'), horn: part('horn_toy'), eyes: part('eyes_toy'), legs: part('legs_toy') }
const put = (name, data) => writeFileSync(join(save, name + '.json'), typeof data === 'string' ? data : JSON.stringify(data))
put('settings', { lang: 'ru' })
put('game', what === 'damaged' ? '{"code":[1,' : { code: [1, 2, 3], parts: what === 'disk' ? five : {}, tray: ['heart_toy'], flags: { letter: true, box: true }, stool: 'home' })
if (what === 'damaged') put('meta', 'oops')

const g = await launch({ port, home })
let bad = 0
const ok = (name, v) => { console.log(v ? 'ok  ' : 'FAIL', name); if (!v) bad++ }
const esc = async () => { for (const type of ['keyDown', 'keyUp']) await g.key(type, 'Escape', 27); await g.wait(200) }
const has = text => g.run(`(()=>{const f=l=>l.some(o=>o.type==='Text'&&o.text===${JSON.stringify(text)}||o.list&&f(o.list));return game.scene.getScenes(true).some(s=>f(s.children.list))})()`)
try {
  await g.scene('menu')
  if (what === 'esc') {
    await g.press('Продолжить'); await g.scene('room')
    await esc(); ok('Esc opens the pause', await has('Пауза'))
    await g.press('В меню'); ok('question is shown', await has('Покинуть мастерскую?'))
    await esc(); ok('Esc takes back only the question', !await has('Покинуть мастерскую?') && await has('Пауза'))
    await esc(); ok('Esc closes the pause', !await has('Пауза') && !await has('Покинуть мастерскую?'))
  }
  if (what === 'fresh') {
    await g.press('Продолжить'); await g.scene('room')
    await g.run(`void(game.registry.set('panX', 0), game.scene.getScene('room').world.x = 0)`)
    await g.wait(200); await esc(); await g.press('В меню'); await g.press('Да'); await g.scene('menu')
    await g.press('Играть'); await g.press('Да'); await g.scene('room')
    ok('new game starts at the desk', await g.run(`game.scene.getScene('room').world.x`) === -1280)
    ok('new game is empty', await g.run(`game.scene.getScene('room').g.tray.length`) === 0)
  }
  if (what === 'disk') {
    await g.press('Продолжить'); await g.scene('room')
    mkdirSync(join(save, 'game.json.tmp')) // from now on nothing can be written
    await g.run(`void(()=>{const r=game.scene.getScene('room');r.g.parts.heart={id:'heart_toy',dx:0,dy:0,a:0};r.g.tray=[];r.commit()})()`)
    ok('player is told', await has('Ошибка сохранения,\nперенесите игру в другое место.'))
    await g.run(`void game.scene.getScene('room').finish()`)
    await g.scene('ending'); await g.wait(1000)
    ok('ending is reached all the same', await g.run(`game.scene.getScene('ending').kind`) === 'soulless')
  }
  if (what === 'damaged') {
    ok('no game to continue', !await has('Продолжить'))
    await g.press('Полянка'); await g.scene('glade'); ok('glade opens', await has('Тут пока никого'))
    await g.press('Назад'); await g.scene('menu'); await g.press('Играть'); await g.scene('room')
    ok('new game starts', await g.run(`!!game.scene.getScene('room').g`))
  }
} catch (e) { console.log('ERR ', e.message); bad++ }
ok('no errors in the console', !g.errors.length); if (g.errors.length) console.log(g.errors.slice(0, 3).join('\n'))
await g.close()
rmSync(home, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 })
console.log(what, bad ? `${bad} BAD` : 'all good'); process.exit(bad ? 1 : 0)
