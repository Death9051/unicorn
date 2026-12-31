import Phaser from 'phaser'
import { A, HAND, H, PRINT, ShakyCursor, W, button, closeDialog, cursor, dialog, easy, follow, icon, label, put, speech } from './ui'
import { T, t, type TextKey } from './texts'
import { loadGame, meta, newGame, saveGame, saveMeta, type Ending, type Game } from './state'
import { setLoops, sfx } from './sound'
import { closeup, newHint } from './closeups'
import { Bench } from './bench'
import { Doll, LYING, nextSlot, slotOf } from './doll'

const PANO = 4480
const UNI = { x: 1640, y: 436, k: 0.46 } // the small unicorn on the desk

/** Where each item can be used; a held item snaps to these from a distance. */
const TARGETS: Record<string, string[]> = {
  item_comb: ['cat', 'mannequin'], item_scarf: ['mannequin'], item_cheese: ['trap'], item_screwdriver: ['goat', 'clock'], item_net: ['fish'],
  item_feet_raw: ['microwave'], item_key: ['cage'], item_knife: ['unicorn'], stool: ['treeTop', 'tree', 'goat', 'chair', 'dresser', 'desk'],
}
const SNAP = 95, REACH = 42, REACH_OVER = 32 // px: held item to its target; pointer to a small item over nothing / over another object

interface Thing { name: string; img: Phaser.GameObjects.Image; show: () => boolean; pad: number }
const tableIcon: Record<string, string> = { legs_toy: 'legs_toy_front', legs_animal: 'legs_animal_front', legs_player: 'legs_player_front' }
export const iconKey = (id: string) => tableIcon[id] ?? id

export class Room extends Phaser.Scene {
  g!: Game
  private world!: Phaser.GameObjects.Container
  private things: Thing[] = []
  private trayBox!: Phaser.GameObjects.Container
  private speech!: Phaser.GameObjects.Container
  private tip!: Phaser.GameObjects.Container
  private held: { id: string; img: Phaser.GameObjects.Image | Phaser.GameObjects.Container; from: Phaser.Math.Vector2 } | null = null
  private cageAt = 0
  private drawer = 0
  private fridge = false
  private seen = new Set<string>()
  private keys!: Record<string, Phaser.Input.Keyboard.Key>
  private bench: Bench | null = null
  private doll!: Doll
  private downArrow!: Phaser.GameObjects.Image
  private tray!: Phaser.GameObjects.Image
  private shaky: ShakyCursor | null = null
  private dark: Phaser.GameObjects.Graphics | null = null
  private breath: Phaser.Tweens.Tween | null = null
  private nextDrip = 0
  private idle = 0
  private hintAt = 0
  private leaving = false
  get heldId() { return this.held?.id }
  overlay: Phaser.GameObjects.Container | null = null

  constructor() { super('room') }

  create() {
    // the running game comes first: if the disk refuses to save, the file there is old
    this.g = (this.registry.get('game') as Game | undefined) ?? loadGame() ?? newGame()
    this.registry.set('game', this.g)
    if (!nextSlot(this.g)) { this.scene.start('ending'); return } // closed the game right after the heart
    this.things = []; this.held = null; this.overlay = null; this.bench = null; this.drawer = 0; this.fridge = false; this.seen.clear()
    this.shaky = null; this.dark = null; this.breath = null; this.leaving = false; this.idle = 0; this.hintAt = Phaser.Math.Between(30, 50) * 1000
    if (this.g.flags.cooking) { this.g.flags.cooked = true; delete this.g.flags.cooking }
    if (this.g.flags.baited) { this.g.flags.caught = true; delete this.g.flags.baited }
    cursor(this, 'default')
    this.world = this.add.container((this.registry.get('panX') as number | undefined) ?? -1280, 0)
    this.build()
    this.hud()
    this.effects()
    this.keys = this.input.keyboard!.addKeys('LEFT,RIGHT,A,D') as typeof this.keys
    this.input.keyboard!.on('keydown-ESC', () => this.leaving || closeDialog(this) ? undefined : this.overlay ? this.closeOverlay() : this.bench ? this.closeBench() : this.pause())
    this.input.on('pointerdown', this.down, this)
    this.input.on('pointerup', this.up, this)
    this.refresh()
    if (!this.g.flags.letter) this.letter()
    if (import.meta.env.DEV) console.log('code', this.g.code)
  }

  // ---------- the panorama ----------
  private thing(name: string, key: string, show: () => boolean = () => true, o: { x?: number; y?: number; k?: number; a?: number; pad?: number } = {}) {
    const b = A[key]
    const img = this.add.image(o.x ?? b.x + b.w / 2, o.y ?? b.y + b.h / 2, key).setScale(o.k ?? 1).setAngle(o.a ?? 0)
    this.world.add(img)
    this.things.push({ name, img, show, pad: o.pad ?? -1 })
    return img
  }

  private build() {
    const f = this.g.flags, no = (k: string) => () => !f[k], yes = (k: string) => () => !!f[k]
    this.world.add([put(this, 'bg_room'), put(this, 'bg_shadows')])
    // left
    this.thing('tree', 'tree')
    this.thing('treeTop', 'tree_top', no('treeTop'), { pad: 14 })
    this.thing('tree', 'tree_cut', yes('branch'))
    this.thing('yarn', 'item_yarn', no('yarn'), { x: 1580, y: 748, k: 0.34, pad: 6 })
    this.thing('goat', 'goat')
    this.thing('goat', 'goat_horn', no('goat'))
    this.thing('box', 'box', no('box'))
    this.thing('box', 'box_open', yes('box'))
    this.thing('box', 'box_tag')
    this.digit(1252, 822, this.g.code[1], 0.8)
    this.thing('chair', 'armchair')
    this.thing('cat', 'cat', no('cat'))
    this.thing('cat', 'cat_combed', yes('cat'))
    this.thing('comb', 'item_comb', no('comb'), { x: 760, y: 602, k: 0.36, a: 60, pad: 6 })
    // centre
    this.thing('clock', 'clock', no('clock'))
    this.thing('clock', 'clock_empty', yes('clock'))
    this.thing('clock', 'clock_hour', no('clock')); this.thing('clock', 'clock_minute', no('clock'))
    this.thing('net', 'item_net', no('net'), { x: 2058, y: 372, k: 0.62, a: -20, pad: 4 })
    this.thing('fish', 'aquarium')
    this.thing('fish', 'fish_01')
    this.thing('fish', 'fish_02', no('fish')); this.thing('fish', 'fish_02_blind', yes('fish'))
    this.thing('key', 'item_key', () => !!f.food && !f.key, { x: 1765, y: 508, k: 0.3, a: 90, pad: 10 })
    this.thing('food', 'fish_food', no('food'), { pad: 6 }); this.thing('food', 'fish_food', yes('food'), { x: 1722, y: 492, pad: 2 })
    this.thing('cage', 'cage', no('cage')); this.thing('cage', 'cage_open', yes('cage'))
    this.thing('cage', 'canary', no('cage'))
    this.cageAt = this.things.length - 1
    // right
    this.thing('dresser', 'dresser')
    for (const n of [1, 2, 3]) this.thing('drawer' + n, 'drawer_' + n, () => this.drawer === n)
    this.thing('microwave', 'microwave', () => !f.cooking && (!f.cooked || !!f.legsAnimal))
    this.thing('microwave', 'microwave_on', yes('cooking'))
    this.thing('microwave', 'microwave_open', () => !!f.cooked && !f.legsAnimal)
    this.thing('microwave', 'legs_animal_front', () => !!f.cooked && !f.legsAnimal, { x: 2920, y: 432, k: 0.16 })
    this.thing('fridge', 'fridge', () => !this.fridge); this.thing('fridge', 'fridge_open', () => this.fridge)
    this.thing('fridge', 'magnet', () => !this.fridge)
    this.digit(3283, 385, this.g.code[0], 0.62, () => !this.fridge)
    this.thing('cheese', 'item_cheese', () => this.fridge && !f.cheese, { x: 3325, y: 520, k: 0.27, pad: 6 })
    this.thing('feet', 'item_feet_raw', () => this.fridge && !f.feet, { x: 3320, y: 632, k: 0.3, pad: 6 })
    this.thing('door', 'door')
    this.thing('scarf', 'scarf_hook', no('scarf'), { pad: 6 })
    this.thing('mannequin', 'mannequin')
    this.thing('mannequin', 'mannequin_face_' + this.g.code[2])
    this.thing('mannequin', 'mannequin_scarf', () => !!f.scarfOn && !f.maneToy)
    this.thing('trap', 'trap', () => !f.caught || !!f.tailAnimal, { pad: 8 })
    this.thing('trap', 'item_cheese', yes('baited'), { x: 2990, y: 735, k: 0.12 })
    this.thing('trap', 'trap_rat', () => !!f.caught && !f.tailAnimal, { pad: 6 })
    this.thing('stool', 'stool', () => this.g.stool === 'home')
    this.thing('stool', 'stool', () => this.g.stool === 'tree', { x: 1530, y: 742 })
    this.thing('stool', 'stool', () => this.g.stool === 'goat', { x: 655, y: 880 })
    // desk
    this.thing('desk', 'desk'); this.thing('desk', 'desk_clutter')
    this.thing('manual', 'desk_manual')
    for (const e of ['soulless', 'chimera', 'unicorn']) this.thing('trophy_' + e, 'trophy_' + e, () => meta.endings.includes(e as Ending))
    this.thing('lamp', 'lamp')
    this.doll = new Doll(this, this.g)
    this.doll.root.setPosition(UNI.x, UNI.y).setScale(UNI.k)
    this.world.add(this.doll.root)
    // invisible copies that only catch clicks, lying and standing
    for (const lying of [true, false]) for (const k of ['stand', 'body_toy', 'head_toy']) {
      const b = A[k], dy = lying && k !== 'stand' ? LYING : 0
      this.thing('unicorn', k, () => !!f.box && lying === !this.g.parts.legs, { x: UNI.x + (b.x + b.w / 2) * UNI.k, y: UNI.y + (b.y + b.h / 2 + dy) * UNI.k, k: UNI.k }).setAlpha(0)
    }
  }
  private digit(x: number, y: number, d: number, k: number, show = () => true) {
    this.thing('digit', 'digit_' + d, show, { x, y, k })
  }

  /** Redraws the room from the saved state. */
  refresh() {
    for (const th of this.things) th.img.setVisible(th.show())
    this.doll.redraw()
    this.doll.body.y = this.g.parts.legs ? 0 : LYING
    this.doll.root.setVisible(!!this.g.flags.box)
    this.drawTray()
  }
  commit() {
    this.refresh()
    if (!saveGame(this.g) && !this.overlay) dialog(this, t('saveError'), [[t('back'), () => {}]])
  }
  set(flag: string) { this.g.flags[flag] = true; this.commit() }

  /** The topmost object whose drawn pixels are at a point. */
  private exact(x: number, y: number): string | null {
    for (let i = this.things.length - 1; i >= 0; i--) {
      const { img, name } = this.things[i]
      if (i === this.cageAt && x > 2590 && x < 2708 && y > 285 && y < 480) return 'cage' // clicks between the bars count too
      if (!img.visible || name === 'digit' || name === 'lamp' || this.idleThing(name)) continue
      const w = img.displayWidth / 2, h = img.displayHeight / 2, v = new Phaser.Math.Vector2(x - img.x, y - img.y).rotate(-img.rotation)
      if (Math.abs(v.x) >= w || Math.abs(v.y) >= h) continue
      if (this.textures.getPixelAlpha(Math.floor((v.x + w) / img.scaleX), Math.floor((v.y + h) / img.scaleY), img.texture.key)! > 40) return name
    }
    return x > 35 && x < 626 && y > 35 && y < 713 ? 'window' : null
  }
  /** Things that are only decoration right now. */
  private idleThing(name: string) {
    const f = this.g.flags
    return name === 'food' && !!f.food || name === 'trap' && !(f.caught && !f.tailAnimal) && this.held?.id !== 'item_cheese'
  }
  /** Distance to the frame of a thing, 0 inside it. */
  private far(th: Thing, x: number, y: number) {
    const b = th.img.getBounds(), l = b.x - this.world.x
    return Math.hypot(Math.max(l - x, 0, x - l - b.width), Math.max(b.y - y, 0, y - b.y - b.height))
  }
  private nearest(list: Thing[], x: number, y: number, max: number) {
    let best: string | null = null
    for (const th of list) { const d = this.far(th, x, y); if (d <= max && (best === null || d < max)) { best = th.name; max = d } }
    return best
  }
  /** What the pointer means: no need to hit the drawing itself. */
  private at(p: { x: number; y: number }): string | null {
    const x = p.x - this.world.x, y = p.y, hit = this.exact(x, y)
    const seen = this.things.filter(th => th.img.visible && !this.idleThing(th.name))
    if (this.held) {
      const to = TARGETS[this.held.id] ?? (slotOf(this.held.id) ? ['unicorn'] : [])
      if (hit && to.includes(hit)) return hit
      return this.nearest(seen.filter(th => to.includes(th.name)), x, y, SNAP) ?? hit
    }
    const small = seen.filter(th => th.pad >= 0)
    if (hit && small.some(th => th.name === hit)) return hit
    if (hit?.startsWith('trophy')) return hit
    const over = hit && this.actionable(hit)
    const near = this.nearest(small, x, y, over ? REACH_OVER : REACH)
    if (near || over) return near ?? hit
    for (const r of [14, 28]) for (let a = 0; a < 12; a++) { // a miss by a finger's width still counts
      const n = this.exact(x + Math.cos(a * Math.PI / 6) * r, y + Math.sin(a * Math.PI / 6) * r)
      if (n && n !== 'window' && this.actionable(n)) return n
    }
    return hit
  }

  private actionable(name: string | null) {
    return !!name && !['desk', 'chair'].includes(name) && !name.startsWith('trophy')
  }

  // ---------- input ----------
  update(_t: number, dt: number) {
    if (!nextSlot(this.g) && !this.bench) return
    const p = this.input.activePointer
    this.shaky?.update(p, dt)
    if (this.held) { if (this.shaky) follow(this.held.img, p, dt, 0.007, 4); else this.held.img.setPosition(p.x, p.y) }
    if (this.g.flags.cut_mane && _t > this.nextDrip) this.drip(_t)
    if (this.overlay || this.leaving) return
    this.idle = p.isDown ? 0 : this.idle + dt
    if (this.idle > this.hintAt) { this.idle = 0; this.hintAt = Phaser.Math.Between(30, 50) * 1000; this.hint() }
    if (this.bench) {
      this.bench.update(_t, p)
      if (!this.input.hitTestPointer(p).length) cursor(this, this.held ? 'grab' : 'default')
      return
    }
    this.doll.animate(_t)
    let v = 0
    if (this.keys.LEFT.isDown || this.keys.A.isDown) v = 1
    if (this.keys.RIGHT.isDown || this.keys.D.isDown) v = -1
    let edge = 0
    if (!v && p.moveTime) { if (p.x < 70) edge = 1; else if (p.x > W - 60) edge = -1; v = edge }
    const min = W - PANO
    const nx = Phaser.Math.Clamp(this.world.x + v * dt * 1.35, min, 0)
    const moved = nx !== this.world.x
    this.world.x = nx; this.registry.set('panX', nx)
    if (edge && moved) { cursor(this, edge > 0 ? 'left' : 'right'); return }
    if (this.input.hitTestPointer(p).length) return
    const over = this.at(p)
    if (over?.startsWith('trophy_')) this.showTip(over.replace('trophy', 'name') as TextKey, p.x, 660)
    else this.tip.setVisible(false)
    cursor(this, this.held ? 'grab' : this.actionable(over) ? 'hand' : 'default')
  }

  private down(p: Phaser.Input.Pointer) {
    if (this.overlay) return
    if (p.rightButtonDown()) { this.drop(); return }
    if (this.bench) { if (this.held) { const id = this.held.id; this.drop(); this.bench.use(id, p) } return }
    const name = this.at(p)
    if (this.held) { const id = this.held.id; this.drop(); this.use(id, name) }
    else if (name) this.click(name, p)
  }
  /** Drag and drop works too: releasing far from where the item was picked up uses it. */
  private up(p: Phaser.Input.Pointer) {
    if (!this.held || this.overlay) return
    if (this.held.from.distance(p) < 40) return
    const id = this.held.id
    const other = this.trayAt(p)
    this.drop()
    if (other) this.combine(id, other)
    else if (this.bench) this.bench.use(id, p)
    else if (p.y < 890) this.use(id, this.at(p))
  }

  // ---------- what the objects do ----------
  private once(key: TextKey) { const first = !this.seen.has(key); this.seen.add(key); if (first) this.say(key); return first }

  private click(name: string, p: Phaser.Input.Pointer) {
    const f = this.g.flags
    const take = (flag: string, id: string, line?: TextKey) => { f[flag] = true; this.give(id, p); if (line) this.say(line) }
    switch (name) {
      case 'cat': return this.say(f.cat ? 'catCombed' : 'cat')
      case 'comb': return take('comb', 'item_comb')
      case 'yarn': return take('yarn', 'item_yarn', 'yarn')
      case 'net': return take('net', 'item_net')
      case 'key': return take('key', 'item_key')
      case 'scarf': return take('scarf', 'item_scarf')
      case 'cheese': return take('cheese', 'item_cheese')
      case 'feet': return take('feet', 'item_feet_raw')
      case 'food': if (!f.food) { sfx(this, 'item_put'); this.set('food') } return
      case 'goat': return this.say(f.goat ? 'goatDone' : this.g.stool === 'goat' ? 'goatScrewed' : 'goatHigh')
      case 'treeTop': return this.g.stool === 'tree' ? take('treeTop', 'horn_toy') : this.say('treeHigh')
      case 'tree': if (!f.branch) take('branch', 'item_branch', 'branch'); return
      case 'box':
        if (f.box) return this.say('boxOpen')
        if (!this.once('box')) { sfx(this, 'box_open'); this.set('box'); this.say('boxOpen') }
        return
      case 'window': return this.say('window')
      case 'clock':
        if (f.clock) return this.say('clockEmpty')
        return meta.author === 1 ? closeup.clock(this) : this.say('clock')
      case 'fish': if (p.y < 505) this.say(f.fish ? 'fishBlind' : 'fish'); return
      case 'cage': return this.say(f.cage ? 'cageEmpty' : 'cage')
      case 'dresser': { this.drawer = p.y < 545 ? 1 : p.y < 632 ? 2 : 3; if (p.y > 465) { sfx(this, 'drawer'); this.refresh() } else this.drawer = 0; return }
      case 'drawer2': if (!f.sewing) { f.sewing = true; this.give('eyes_toy', p); this.give('item_needles', p); return }
      // falls through
      case 'drawer1': case 'drawer3': this.drawer = 0; sfx(this, 'drawer'); this.refresh(); return
      case 'microwave': if (f.cooked && !f.legsAnimal) return take('legsAnimal', 'legs_animal'); if (!f.cooking) this.say('microwave'); return
      case 'fridge': this.fridge = !this.fridge; sfx(this, 'fridge_door'); this.refresh(); return
      case 'mannequin': return this.say('mannequin')
      case 'door': sfx(this, 'safe_wrong'); return this.say('door')
      case 'trap': if (f.caught && !f.tailAnimal) take('tailAnimal', 'tail_animal'); return
      case 'stool': this.g.stool = 'tray'; this.give('stool', p); return
      case 'unicorn': return this.openBench()
      case 'manual': return closeup.manual(this)
    }
  }

  private use(id: string, name: string | null) {
    const f = this.g.flags, p = this.input.activePointer
    const spend = () => { this.g.tray = this.g.tray.filter(x => x !== id) }
    const part = (flag: string, out: string, sound: string) => { sfx(this, sound); f[flag] = true; this.give(out, p) }
    const combDone = () => { if (f.cat && f.maneToy) this.g.tray = this.g.tray.filter(x => x !== 'item_comb') }
    if (!name) return
    if (name === 'unicorn' && (slotOf(id) || id === 'item_knife')) {
      this.openBench()
      if (slotOf(id)) this.bench!.attach(id); else this.take(id, p) // the knife stays in the hand
      return
    }
    const toolDone = () => { if (f.goat && f.clock) spend() }
    switch (`${id}>${name}`) {
      case 'item_comb>cat': if (f.cat) break; part('cat', 'mane_animal', 'comb'); combDone(); this.commit(); return this.say('catCombed')
      case 'item_scarf>mannequin': spend(); sfx(this, 'item_put'); return this.set('scarfOn')
      case 'item_comb>mannequin': if (!f.scarfOn || f.maneToy) break; part('maneToy', 'mane_toy', 'comb'); combDone(); return this.commit()
      case 'item_cheese>trap':
        spend(); sfx(this, 'item_put'); this.set('baited')
        this.time.delayedCall(3500, () => { delete f.baited; sfx(this, 'mousetrap'); this.set('caught') }); return
      case 'stool>tree': case 'stool>treeTop': spend(); this.g.stool = 'tree'; sfx(this, 'item_put'); return this.commit()
      case 'stool>goat': case 'stool>chair': spend(); this.g.stool = 'goat'; sfx(this, 'item_put'); return this.commit()
      case 'stool>dresser': case 'stool>desk': spend(); this.g.stool = 'home'; sfx(this, 'item_put'); return this.commit()
      case 'item_screwdriver>goat':
        if (this.g.stool !== 'goat') return this.say('goatHigh')
        if (f.goat) break
        part('goat', 'horn_animal', 'screw'); toolDone(); return this.commit()
      case 'item_screwdriver>clock':
        if (f.clock) break
        sfx(this, 'screw'); part('clock', 'heart_toy', 'clockwork'); toolDone(); this.commit(); this.effects(); return
      case 'item_net>fish': spend(); part('fish', 'eyes_animal', 'splash'); return this.say('fishBlind')
      case 'item_feet_raw>microwave':
        spend(); sfx(this, 'microwave'); this.set('cooking')
        this.time.delayedCall(4000, () => { delete f.cooking; sfx(this, 'microwave_ding'); this.set('cooked') }); return
      case 'item_key>cage': spend(); sfx(this, 'cage_lock'); part('cage', 'heart_animal', 'canary'); return
    }
    if (this.actionable(name)) sfx(this, 'item_wrong')
  }

  private combine(a: string, b: string) {
    const pair = [a, b].sort().join('+')
    const spend = () => { this.g.tray = this.g.tray.filter(x => x !== a && x !== b) }
    if (pair === 'item_needles+item_yarn') closeup.knit(this, () => { spend(); this.give('tail_toy') })
    else if (pair === 'item_branch+item_chisel') closeup.carve(this, () => { spend(); this.give('legs_toy') })
    else if (a !== b) sfx(this, 'item_wrong')
  }

  // ---------- tray ----------
  give(id: string, from?: { x: number; y: number }) {
    this.g.tray.push(id); this.commit(); sfx(this, 'item_take')
    const target = this.trayBox.list.find(o => o.name === id) as Phaser.GameObjects.Image | undefined
    if (!target || !from) return
    target.setVisible(false)
    const fly = icon(this, iconKey(id), from.x, from.y, 130).setDepth(900)
    const to = this.trayBox.getWorldTransformMatrix().transformPoint(target.x, target.y)
    this.tweens.add({ targets: fly, x: to.x, y: to.y, duration: 380, ease: 'Cubic.easeIn', onComplete: () => { fly.destroy(); if (target.active) target.setVisible(this.held?.id !== id) } })
  }

  private slots: { id: string; x: number; r: number }[] = []
  private drawTray() {
    this.trayBox.removeAll(true); this.tip.setVisible(false)
    const n = this.g.tray.length, step = Math.min(122, 1390 / Math.max(n, 1))
    this.slots = this.g.tray.map((id, i) => ({ id, x: 270 + step * (i + 0.5), r: step / 2 }))
    for (const { id, x } of this.slots) {
      const img = icon(this, iconKey(id), x - 960, 0, Math.min(step - 8, 112)).setName(id)
      this.trayBox.add(img)
      img.setVisible(this.held?.id !== id)
    }
  }
  private trayAt(p: { x: number; y: number }) { return p.y < 885 || p.y > 1065 ? undefined : this.slots.find(s => Math.abs(s.x - p.x) <= s.r)?.id }

  private drop() {
    if (!this.held) return
    this.held.img.destroy(); this.held = null; this.drawTray()
  }

  // ---------- fixed interface ----------
  private hud() {
    const tray = this.tray = put(this, 'tray').setDepth(20).setInteractive()
    tray.setPosition(tray.x + tray.width / 2, tray.y + tray.height / 2).setOrigin(0.5)
    this.trayBox = this.add.container(960, 975).setDepth(21)
    tray.on('pointermove', (p: Phaser.Input.Pointer) => {
      const id = this.trayAt(p)
      cursor(this, this.held ? 'grab' : id ? 'hand' : 'default')
      if (id && id !== this.held?.id) this.showTip(id as TextKey, this.slots.find(s => s.id === id)!.x)
      else this.tip.setVisible(false)
    })
    tray.on('pointerout', () => this.tip.setVisible(false))
    tray.on('pointerdown', (p: Phaser.Input.Pointer, _x: number, _y: number, e: Phaser.Types.Input.EventData) => {
      e.stopPropagation()
      const id = this.trayAt(p)
      if (this.held) { const a = this.held.id; this.drop(); if (id && !p.rightButtonDown()) this.combine(a, id); return }
      if (!id || p.rightButtonDown()) return
      if (this.bench?.locked) return
      this.take(id, p)
    })
    const down = easy(this.add.image(1785, 975, 'cursor_turn').setAngle(90).setScale(1.7).setDepth(20), 38)
    this.downArrow = down
    down.on('pointerover', () => cursor(this, 'hand'))
    down.on('pointerdown', (_p: unknown, _x: number, _y: number, e: Phaser.Types.Input.EventData) => { e.stopPropagation(); this.drop(); closeup.desk(this) })
    this.speech = this.add.container(W / 2, 830).setDepth(960).setAlpha(0)
    this.tip = this.add.container(0, 0).setDepth(970).setVisible(false)
  }

  /** Picks an item of the tray up into the hand. */
  private take(id: string, p: { x: number; y: number }) {
    const img = this.bench && slotOf(id) ? this.bench.carry(id).setPosition(p.x, p.y) : icon(this, iconKey(id), p.x, p.y, 130)
    this.held = { id, img: img.setDepth(950), from: new Phaser.Math.Vector2(p.x, p.y) }
    this.drawTray(); cursor(this, 'grab')
  }

  // ---------- what giving a part of oneself away does ----------
  /** Works from the moment the part is cut off. The room itself never changes, only what the player sees, hears and holds. */
  effects() {
    const f = this.g.flags
    setLoops(this, ['music_room', 'amb_wind', ...(f.clock ? [] : ['amb_clock']), ...(f.cut_heart ? [] : ['heartbeat']), ...(f.cut_horn ? ['breath'] : [])])
    if (f.cut_tail) { this.tray.setRotation(0.022); this.trayBox.setRotation(0.022).setY(981); this.tray.y = A.tray.y + A.tray.h / 2 + 6 }
    if (f.cut_horn && !this.breath) this.breath = this.tweens.add({ targets: this.cameras.main, zoom: 1.014, duration: 1900, hold: 200, yoyo: true, repeat: -1, repeatDelay: 500, ease: 'Sine.easeInOut' })
    if (f.cut_eyes && !this.dark) { // one eye less; the tray and the windows stay readable
      const g = this.dark = this.add.graphics().setDepth(15)
      g.fillGradientStyle(0, 0, 0, 0, 0, 0.93, 0, 0.93).fillRect(W * 0.5, 0, W * 0.12, H).fillStyle(0, 0.93).fillRect(W * 0.62, 0, W * 0.38 + 20, H)
    }
    if (f.cut_legs && !this.shaky) this.shaky = new ShakyCursor(this)
    if (f.cut_mane && !this.nextDrip) this.nextDrip = this.time.now + 2500
  }
  private drip(now: number) {
    this.nextDrip = now + Phaser.Math.Between(9000, 17000)
    const b = this.add.image(Phaser.Math.Between(300, W - 300), 0, Math.random() < 0.5 ? 'blood_drip_01' : 'blood_drip_02').setOrigin(0.5, 0).setDepth(965).setFlipX(Math.random() < 0.5)
    b.setScale(1, 0.02)
    this.tweens.add({ targets: b, scaleY: 1, duration: 3200, ease: 'Sine.easeOut' })
    this.tweens.add({ targets: b, alpha: 0, delay: 5000, duration: 1500, onComplete: () => b.destroy() })
  }
  /** The player has done nothing for a while: a new line appears in the manual. */
  private hint() {
    if (!this.g.flags.letter || !newHint(this)) return
    this.commit(); sfx(this, 'paper')
    const m = this.things.find(th => th.name === 'manual')!.img
    this.tweens.add({ targets: m, angle: 1.2, duration: 70, yoyo: true, repeat: 3, onComplete: () => m.setAngle(0) })
  }
  /** The right time is set: somebody knocks, and the game goes back to the menu, where "Author" is open now. */
  knock() {
    this.closeOverlay(); this.leaving = true; this.tip.setVisible(false); cursor(this, 'default')
    this.add.rectangle(0, 0, W, H, 0, 0).setOrigin(0).setDepth(2000).setInteractive().on('pointerdown', (_p: unknown, _x: number, _y: number, e: Phaser.Types.Input.EventData) => e.stopPropagation())
    meta.author = 2; saveMeta(); setLoops(this, [])
    this.time.delayedCall(900, () => sfx(this, 'door_knock'))
    this.time.delayedCall(3200, () => { this.cameras.main.fadeOut(900); this.cameras.main.once('camerafadeoutcomplete', () => this.scene.start('menu')) })
  }

  private showTip(key: TextKey, x: number, y = 860) {
    if (this.tip.visible && this.tip.name === key) return
    this.tip.removeAll(true)
    const tx = this.add.text(0, 0, t(key), { fontFamily: PRINT, fontSize: 30, color: '#2a2230' }).setOrigin(0.5)
    const w = Math.max(tx.width, 20)
    const left = this.add.image(-w / 2, 0, 'tooltip_left').setOrigin(1, 0.5), right = this.add.image(w / 2, 0, 'tooltip_right').setOrigin(0, 0.5)
    const mid = this.add.image(0, 0, 'tooltip_mid').setDisplaySize(w + 2, 70)
    this.tip.add([mid, left, right, tx]).setName(key).setVisible(true)
    this.tip.setPosition(Phaser.Math.Clamp(x, w / 2 + 40, W - w / 2 - 40), y)
  }

  say(key: TextKey) {
    this.speech.removeAll(true)
    this.speech.add(speech(this, t(key), 0).setX(0))
    this.tweens.killTweensOf(this.speech)
    this.speech.setAlpha(1)
    this.tweens.add({ targets: this.speech, alpha: 0, delay: 1800 + T[key][0].length * 45, duration: 350 })
  }

  // ---------- the assembly screen ----------
  private openBench() {
    if (this.bench) return
    this.drop(); this.tweens.killTweensOf(this.speech); this.speech.setAlpha(0)
    this.bench = new Bench(this); this.downArrow.setVisible(false); cursor(this, 'default')
  }
  closeBench() {
    if (!this.bench || this.bench.locked) return
    this.drop(); this.bench.destroy(); this.bench = null
    this.downArrow.setVisible(true); this.refresh()
  }

  /** The heart is in: a moment to look at it, then the ending. */
  finish() {
    this.time.delayedCall(2000, () => {
      this.cameras.main.fadeOut(1300)
      this.cameras.main.once('camerafadeoutcomplete', () => this.scene.start('ending'))
    })
  }

  // ---------- windows over the room ----------
  open(content: (c: Phaser.GameObjects.Container) => void) {
    this.closeOverlay(); this.drop(); this.tip.setVisible(false)
    this.tweens.killTweensOf(this.speech); this.speech.setAlpha(0)
    const c = this.add.container(0, 0).setDepth(940)
    const dim = this.add.rectangle(0, 0, W, H, 0x000000, 0.72).setOrigin(0).setInteractive()
    dim.on('pointermove', () => cursor(this, 'default'))
    dim.on('pointerdown', (_p: unknown, _x: number, _y: number, e: Phaser.Types.Input.EventData) => e.stopPropagation())
    c.add(dim)
    this.overlay = c
    content(c)
    return c
  }
  closeOverlay() {
    if (!this.overlay) return
    const c = this.overlay; this.overlay = null
    c.destroy(); cursor(this, 'default')
    this.events.emit('overlayclosed')
  }
  private pause() {
    this.open(c => {
      c.add([put(this, 'pause_panel'), label(this, W / 2, 285, t('pause'), 66)])
      c.add(button(this, W / 2, 440, t('resume'), () => this.closeOverlay()))
      c.add(button(this, W / 2, 575, t('settings'), () => this.scene.start('settings', { from: 'room' })))
      c.add(button(this, W / 2, 710, t('toMenu'), () => dialog(this, t('askLeave'), [[t('yes'), () => this.scene.start('menu')], [t('no'), () => {}]])))
    })
  }
  private letter() {
    this.open(c => {
      const b = A.letter
      const body = this.add.text(b.x + 85, b.y + 90, t('letter'), { fontFamily: HAND, fontSize: 46, color: '#2a2230', wordWrap: { width: 740 }, lineSpacing: 4 })
      const sign = this.add.text(b.x + 740, body.y + body.height + 40, t('letterSign'), { fontFamily: HAND, fontSize: 50, color: '#2a2230', padding: { x: 8 } }).setOrigin(1, 0)
      c.add([put(this, 'letter'), body, sign])
      c.add(closeup.closer(this, 1440, 90))
    })
    sfx(this, 'paper')
    this.events.once('overlayclosed', () => this.set('letter'))
  }
}
