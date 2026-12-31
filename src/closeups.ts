import Phaser from 'phaser'
import { A, HAND, PRINT, W, cursor, easy, icon, label, put } from './ui'
import { t, type TextKey } from './texts'
import { ORDER } from './doll'
import { AUTHOR_TIME, saveGame, settings } from './state'
import { sfx } from './sound'
import type { Room } from './room'

type C = Phaser.GameObjects.Container
type Ev = Phaser.Types.Input.EventData

/** Clickable rectangle inside a close-up. */
function zone(r: Room, c: C, x: number, y: number, w: number, h: number, fn: () => void) {
  const z = r.add.zone(x, y, w, h).setOrigin(0).setInteractive()
  z.on('pointerover', () => cursor(r, 'hand')); z.on('pointerout', () => cursor(r, 'default'))
  z.on('pointerdown', (_p: unknown, _x: number, _y: number, e: Ev) => { e.stopPropagation(); fn() })
  c.add(z)
  return z
}
const closer = (r: Room, x: number, y: number, fn = () => r.closeOverlay()) => {
  const b = easy(r.add.image(x, y, 'button_close'))
  b.on('pointerover', () => cursor(r, 'hand')); b.on('pointerout', () => cursor(r, 'default'))
  b.on('pointerdown', (_p: unknown, _x: number, _y: number, e: Ev) => { e.stopPropagation(); sfx(r, 'ui_click'); cursor(r, 'default'); fn() })
  return b
}
const frame = (r: Room, c: C) => c.add([put(r, 'closeup_frame'), closer(r, 1690, 110)])

function desk(r: Room) {
  const f = r.g.flags, open = [false, false, !!f.safe]
  r.open(c => {
    c.add(put(r, 'closeup_desk'))
    const drawers = [1, 2, 3].map(n => put(r, 'closeup_drawer_' + n))
    const chisel = icon(r, 'item_chisel', 590, 405, 170), screw = icon(r, 'item_screwdriver', 975, 395, 170)
    c.add([...drawers, chisel, screw])
    const draw = () => {
      drawers.forEach((d, i) => d.setVisible(open[i]))
      chisel.setVisible(open[0] && !f.chisel); screw.setVisible(open[1] && !f.screwdriver)
    }
    const toggle = (i: number) => { open[i] = !open[i]; sfx(r, 'drawer'); draw() }
    zone(r, c, 309, 259, 411, 384, () => { if (open[0] && !f.chisel) { f.chisel = true; r.give('item_chisel'); draw() } else toggle(0) })
    zone(r, c, 753, 259, 411, 384, () => { if (open[1] && !f.screwdriver) { f.screwdriver = true; r.give('item_screwdriver'); draw() } else toggle(1) })
    zone(r, c, 1200, 259, 409, 384, () => open[2] ? safe(r) : toggle(2))
    draw(); frame(r, c)
    const up = r.add.image(1785, 975, 'cursor_turn').setAngle(-90).setScale(1.7)
    c.add(up); zone(r, c, 1690, 880, 190, 190, () => r.closeOverlay())
  })
}

function safe(r: Room) {
  const f = r.g.flags, dial = r.g.dial
  r.open(c => {
    if (f.safe) {
      c.add(put(r, 'closeup_safe_open'))
      if (!f.knife) {
        const k = icon(r, 'item_knife', 955, 610, 330); c.add(k)
        zone(r, c, 560, 380, 800, 440, () => { if (f.knife) return; f.knife = true; k.destroy(); r.give('item_knife'); r.closeOverlay(); r.say('knife') })
      }
      return void frame(r, c)
    }
    c.add(put(r, 'closeup_safe'))
    const imgs = [0, 1, 2].map(i => { const d = r.add.image(708 + i * 250, 548, 'safe_digit_1'); c.add(d); return d })
    const draw = () => imgs.forEach((d, i) => d.setTexture('safe_digit_' + dial[i]))
    const turn = (i: number, by: number) => { dial[i] = (dial[i] - 1 + by + 9) % 9 + 1; saveGame(r.g); sfx(r, 'safe_click'); draw() }
    draw()
    for (const i of [0, 1, 2]) { zone(r, c, 590 + i * 250, 370, 236, 178, () => turn(i, 1)); zone(r, c, 590 + i * 250, 548, 236, 142, () => turn(i, -1)) }
    zone(r, c, 690, 692, 540, 150, () => {
      if (dial.every((d, i) => d === r.g.code[i])) { sfx(r, 'safe_open'); r.set('safe'); safe(r) }
      else { sfx(r, 'safe_wrong'); r.tweens.add({ targets: imgs, x: '+=6', duration: 50, yoyo: true, repeat: 2 }) }
    })
    frame(r, c)
  })
}

function knit(r: Room, done: () => void) {
  r.open(c => {
    c.add(put(r, 'closeup_table'))
    let shown = put(r, 'closeup_knit_1'); c.add(shown)
    c.add(put(r, 'closeup_frame'))
    sfx(r, 'knit')
    const step = (n: number) => r.time.delayedCall(1300, () => {
      if (r.overlay !== c) return
      if (n > 3) { r.closeOverlay(); return }
      shown.destroy(); shown = put(r, 'closeup_knit_' + n); c.addAt(shown, 2); step(n + 1)
    })
    step(2)
  })
  r.events.once('overlayclosed', done) // Esc only skips the picture, the tail is still knitted
}

const BARK = { x: 380, y: 490, w: 1100, h: 120, cell: 20 }
function carve(r: Room, done: () => void) {
  let finished = false
  r.open(c => {
    c.add([put(r, 'closeup_table'), put(r, 'closeup_carve_3')])
    const src = r.textures.get('closeup_carve_1').getSourceImage() as HTMLImageElement
    if (r.textures.exists('bark')) r.textures.remove('bark')
    const tex = r.textures.createCanvas('bark', src.width, src.height)!
    tex.draw(0, 0, src)
    const at = put(r, 'closeup_carve_1').setTexture('bark')
    const tool = icon(r, 'item_chisel', 1300, 800, 200)
    c.add([at, tool]); frame(r, c)
    const cols = BARK.w / BARK.cell, left = new Set(Array.from({ length: cols * (BARK.h / BARK.cell) }, (_, i) => i)), all = left.size
    const g = tex.context
    let last: { x: number; y: number } | null = null, sound = 0
    const area = r.add.zone(250, 130, 1420, 820).setOrigin(0).setInteractive()
    c.addAt(area, 1)
    const rub = (p: Phaser.Input.Pointer) => {
      tool.setPosition(p.x + 50, p.y - 50)
      if (finished || !p.isDown) { last = null; return }
      const from = last ?? p
      g.globalCompositeOperation = 'destination-out'; g.lineCap = 'round'; g.lineWidth = 64; g.beginPath()
      g.moveTo(from.x - at.x, from.y - at.y); g.lineTo(p.x - at.x + 0.01, p.y - at.y); g.stroke(); tex.refresh()
      const n = Math.ceil(Math.hypot(p.x - from.x, p.y - from.y) / 15) + 1
      for (let i = 0; i <= n; i++) {
        const x = from.x + (p.x - from.x) * i / n, y = from.y + (p.y - from.y) * i / n
        for (const k of left) {
          const cx = BARK.x + (k % cols + 0.5) * BARK.cell, cy = BARK.y + (Math.floor(k / cols) + 0.5) * BARK.cell
          if (Math.hypot(cx - x, cy - y) < 34) left.delete(k)
        }
      }
      last = { x: p.x, y: p.y }
      if (r.time.now > sound) { sfx(r, 'chisel'); sound = r.time.now + 900 }
      if (left.size > all * 0.1) return
      finished = true
      r.tweens.add({ targets: at, alpha: 0, duration: 400 })
      r.time.delayedCall(1300, () => { if (r.overlay === c) r.closeOverlay() })
    }
    area.on('pointermove', rub); area.on('pointerdown', (p: Phaser.Input.Pointer, _x: number, _y: number, e: Ev) => { e.stopPropagation(); rub(p) })
  })
  r.events.once('overlayclosed', () => { if (finished) done() })
}

/** The clock up close, once "Author" has shown which time to set. */
function clock(r: Room) {
  r.open(c => {
    const at = { hour: 0, minute: 0 }
    const hand = (k: string) => { const b = A[k]; return r.add.image(960, 540, k).setOrigin((960 - b.x) / b.w, (540 - b.y) / b.h) }
    const hour = hand('closeup_clock_hour'), minute = hand('closeup_clock_minute')
    c.add([put(r, 'closeup_wall'), put(r, 'closeup_clock'), hour, minute])
    const z = zone(r, c, 560, 140, 800, 800, () => {})
    let which: 'hour' | 'minute' | null = null
    const turn = (p: Phaser.Input.Pointer) => {
      if (!which) return
      const n = (Math.round(Phaser.Math.RadToDeg(Math.atan2(p.y - 540, p.x - 960)) / 30) + 15) % 12
      if (n !== at[which]) { at[which] = n; sfx(r, 'safe_click') }
      hour.setAngle(at.hour * 30); minute.setAngle(at.minute * 30)
    }
    // takes the hand whose tip is closer
    const far = (p: Phaser.Input.Pointer, n: number, len: number) => Math.hypot(p.x - 960 - Math.sin(n * Math.PI / 6) * len, p.y - 540 + Math.cos(n * Math.PI / 6) * len)
    z.on('pointerdown', (p: Phaser.Input.Pointer) => { which = far(p, at.hour, 150) < far(p, at.minute, 250) ? 'hour' : 'minute' })
    z.on('pointermove', (p: Phaser.Input.Pointer) => { if (p.isDown) turn(p); else which = null })
    z.on('pointerup', () => { which = null; if (at.hour === AUTHOR_TIME.hour && at.minute === AUTHOR_TIME.minute) r.knock() })
    c.add([put(r, 'closeup_frame'), closer(r, 1690, 110)])
  })
}

/** The manual goes bad as the unicorn grows; nothing else in the room does. */
function manual(r: Room, page = 0) {
  r.open(c => {
    sfx(r, 'paper')
    const ink = '#2a2230'
    const text = (k: TextKey, x: number, y: number, w: number, size = 38) =>
      r.add.text(x, y, t(k), { fontFamily: PRINT, fontSize: size, color: ink, wordWrap: { width: w }, lineSpacing: 6, padding: { x: 2, y: 4 } })
    const n = Object.keys(r.g.parts).length
    // with a sinew gone the pages hang askew
    const sag = () => { if (r.g.flags.cut_tail) { const m = r.add.container(0, 0, c.list.slice(1)); c.add(m); const v = new Phaser.Math.Vector2(960, 540).rotate(0.04); m.setRotation(0.04).setPosition(960 - v.x, 540 - v.y + 14) } }
    if (page === 0) {
      c.add([put(r, 'manual_cover'), label(r, W / 2, 160, t('coverTitle'), 84, '#8e2333'), label(r, W / 2, 245, t('coverSub'), 34, ink),
        label(r, W / 2, 860, t('coverAge'), 34, ink), label(r, W / 2, 915, t('coverWarn'), 30, ink)])
      zone(r, c, 560, 65, 800, 950, () => manual(r, 1))
      c.add(closer(r, 1400, 100))
      return sag()
    }
    c.add([put(r, 'manual_spread'), put(r, 'manual_spread_dirty').setAlpha([0, 0.15, 0.35, 0.6, 0.85, 1][n] ?? 1)])
    const words: Phaser.GameObjects.Text[] = []
    if (page === 1) {
      const a = text('intro1', 240, 190, 620)
      words.push(a, text('intro2', 240, 190 + a.height + 40, 620), text('rules', 1040, 190, 620))
      c.add(words)
    } else {
      c.add(label(r, 545, 180, t('order'), 50, '#8e2333'))
      const steps = ['step1', 'step2', 'step3', 'step4', 'step5', 'step6'] as const
      steps.forEach((k, i) => {
        const x = i < 3 ? 240 : 1040, y = (i < 3 ? 250 : 180) + (i % 3) * 232, slot = ORDER[i]
        const step = text(k, x + 66, y, 620, 30), hints = shownHints(r, slot)
        words.push(step)
        c.add([r.add.text(x, y - 8, i + 1 + '.', { fontFamily: HAND, fontSize: 60, color: '#b3242f', padding: { x: 4, y: 4 } }), step])
        if (!hints.length) return
        const h = r.add.text(x + 66, y + step.height - 6, hints.map(v => t(`hint_${slot}_${v}`)).join('\n'), { fontFamily: HAND, fontSize: 36, color: '#8e2333', wordWrap: { width: 620 }, lineSpacing: -9, padding: { x: 2, y: 4 } })
        h.setScale(Math.min(1, (226 - step.height) / h.height)); words.push(h); c.add(h)
      })
    }
    zone(r, c, 170, 80, 780, 920, () => manual(r, page - 1))
    if (page < 2) zone(r, c, 970, 80, 780, 920, () => manual(r, page + 1))
    c.add(closer(r, 1790, 100))
    if (n >= 3 && settings.flashing) { // the letters cannot keep still any more
      const home = words.map(w => [w.x, w.y])
      const timer = r.time.addEvent({ delay: 90, loop: true, callback: () => words.forEach((w, i) => w.setPosition(home[i][0] + (Math.random() - 0.5) * (n - 1), home[i][1] + (Math.random() - 0.5) * (n - 1))) })
      c.once('destroy', () => timer.remove())
    }
    sag()
  })
}
const KINDS = ['toy', 'animal', 'player'] as const
type Kind = typeof KINDS[number]
export const shownHints = (r: Room, slot: typeof ORDER[number]): readonly Kind[] => KINDS.filter((_, i) => (r.g.hints[slot] ?? 0) & 1 << i)
/** Writes one more hint: for the first empty place, from the toy to the player's own part. True if there was one left. */
export function newHint(r: Room) {
  const g = r.g
  for (const slot of ORDER) if (!g.parts[slot]) for (const [i, k] of KINDS.entries()) {
    const id = `${slot}_${k}`
    if ((g.hints[slot] ?? 0) & 1 << i || g.tray.includes(id) || k === 'player' && !g.flags.knife) continue
    g.hints[slot] = (g.hints[slot] ?? 0) | 1 << i
    return true
  }
  return false
}

export const closeup = { clock, desk, safe, knit, carve, manual, closer }
