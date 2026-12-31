import Phaser from 'phaser'
import art from '../public/art/art.json'
import { sfx } from './sound'

export interface Box { x: number; y: number; w: number; h: number }
export const A = art as Record<string, Box>
export const W = 1920, H = 1080
export const PRINT = '"Shantell Sans"', HAND = 'Caveat'

/** Image placed where it was drawn on its own canvas. */
export const put = (s: Phaser.Scene, key: string, dx = 0, dy = 0) => s.add.image(A[key].x + dx, A[key].y + dy, key).setOrigin(0)
/** Image centred at a point and fitted into a square. */
export function icon(s: Phaser.Scene, key: string, x: number, y: number, size: number) {
  const i = s.add.image(x, y, key)
  return i.setScale(Math.min(size / i.width, size / i.height))
}
export const label = (s: Phaser.Scene, x: number, y: number, text: string, size: number, color = '#ffffff', font = PRINT) =>
  s.add.text(x, y, text, { fontFamily: font, fontSize: size, color, align: 'center', padding: { x: 6, y: 6 } }).setOrigin(0.5)

/** Sofia's words on a dark plate. */
export function speech(s: Phaser.Scene, text: string, y: number, size = 42) {
  const tx = label(s, 0, 0, text, size)
  const bg = s.add.graphics().fillStyle(0x1e1a1d, 0.86).fillRoundedRect(-tx.width / 2 - 26, -tx.height / 2 - 6, tx.width + 52, tx.height + 12, 20)
  return s.add.container(W / 2, y, [bg, tx])
}

const cursors: Record<string, string> = {}
export function makeCursors(s: Phaser.Scene) {
  const make = (name: string, key: string, flip = false) => {
    const c = document.createElement('canvas'); c.width = c.height = 64
    const g = c.getContext('2d')!
    if (flip) { g.translate(64, 0); g.scale(-1, 1) }
    g.drawImage(s.textures.get(key).getSourceImage() as HTMLImageElement, 0, 0)
    const p = A['pivot_' + key]
    const px = p.x - A[key].x
    cursors[name] = `url(${c.toDataURL()}) ${flip ? 63 - px : px} ${p.y - A[key].y}, auto`
  }
  make('default', 'cursor_default'); make('hand', 'cursor_hand'); make('grab', 'cursor_grab')
  make('right', 'cursor_turn'); make('left', 'cursor_turn', true)
}
let current = '', hidden = false
export function cursor(s: Phaser.Scene, name: string) {
  if (current !== name) { current = name; if (!hidden) s.input.manager.canvas.style.cursor = cursors[name] }
}
/** The drawn cursor that trembles and lags after the hand is given away; the real one is hidden meanwhile. */
export class ShakyCursor {
  private img: Phaser.GameObjects.Image
  constructor(s: Phaser.Scene) {
    hidden = true; s.input.manager.canvas.style.cursor = 'none'
    this.img = s.add.image(-99, -99, 'cursor_default').setDepth(3000)
    s.events.once('shutdown', () => { hidden = false; s.input.manager.canvas.style.cursor = cursors[current] })
  }
  update(p: Phaser.Input.Pointer, dt: number) {
    const flip = current === 'left', key = 'cursor_' + (flip || current === 'right' ? 'turn' : current), o = A['pivot_' + key], b = A[key]
    const ox = (o.x - b.x) / 64
    this.img.setTexture(key).setFlipX(flip).setOrigin(flip ? 1 - ox : ox, (o.y - b.y) / 64)
    follow(this.img, p, dt, 0.022, 3)
  }
}
/** Drags a picture behind the pointer with a lag and a tremble. */
export function follow(o: { x: number; y: number; setPosition(x: number, y: number): unknown }, p: { x: number; y: number }, dt: number, speed: number, shake: number) {
  const k = 1 - Math.exp(-dt * speed), r = () => (Math.random() - 0.5) * 2 * shake
  o.setPosition(o.x + (p.x - o.x) * k + r(), o.y + (p.y - o.y) * k + r())
}
/** Makes a small picture clickable well beyond its edges. */
export const easy = <T extends Phaser.GameObjects.Image>(o: T, more = 32) => {
  const m = more / o.scaleX
  o.setInteractive(new Phaser.Geom.Rectangle(-m, -m, o.width + 2 * m, o.height + 2 * m), Phaser.Geom.Rectangle.Contains)
  return o
}

/** Hand-drawn wobbling button of the menus. */
export function button(s: Phaser.Scene, x: number, y: number, text: string, onClick: () => void, scale = 0.82, lock = false) {
  const img = s.add.image(0, 0, 'button_idle_01')
  const tx = label(s, 0, 0, text, 50)
  if (tx.width > 390) tx.setScale(390 / tx.width)
  const c = s.add.container(x, y, [img, tx]).setScale(scale).setSize(440, 132)
  if (lock) { tx.setX(-34); c.add(icon(s, 'lock_author', 150, -2, 62)) }
  let over = false, frame = 0
  const draw = () => {
    img.setTexture(`button_${over ? 'hover' : 'idle'}_0${frame + 1}`)
    tx.setColor(over ? '#a8a8a8' : '#ffffff').setPosition((lock ? -34 : 0) + (over ? 8 : 0), over ? -8 : 0)
  }
  const timer = s.time.addEvent({ delay: 170, loop: true, callback: () => { frame = (frame + 1) % 3; draw() } })
  c.once('destroy', () => timer.remove())
  c.setInteractive()
  c.on('pointerover', () => { over = true; draw(); cursor(s, 'hand') })
  c.on('pointerout', () => { over = false; draw(); cursor(s, 'default') })
  c.on('pointerdown', (_p: unknown, _x: unknown, _y: unknown, e: Phaser.Types.Input.EventData) => {
    e.stopPropagation(); sfx(s, 'ui_click')
    if (lock) { s.tweens.add({ targets: c, x: x + 9, duration: 45, yoyo: true, repeat: 3, onComplete: () => c.setX(x) }); return }
    onClick()
  })
  return c
}

/** The same button on a dark plate, readable over a picture. */
export const menuButton = (s: Phaser.Scene, x: number, y: number, text: string, fn: () => void) =>
  s.add.container(0, 0, [s.add.rectangle(x, y, 344, 92, 0x000000, 0.86), button(s, x, y, text, fn)])

/** Small yes/no (or message) window; swallows clicks behind it. */
export function dialog(s: Phaser.Scene, text: string, buttons: [string, () => void][]) {
  const c = s.add.container(0, 0).setDepth(1000).setScrollFactor(0).setName('dialog')
  const dim = s.add.rectangle(0, 0, W, H, 0x000000, 0.7).setOrigin(0).setInteractive()
  dim.on('pointerdown', (_p: unknown, _x: unknown, _y: unknown, e: Phaser.Types.Input.EventData) => e.stopPropagation())
  const tx = label(s, W / 2, buttons.length ? 460 : 540, text, 48)
  tx.setScale(Math.min(1, 680 / tx.width))
  c.add([dim, put(s, 'dialog_panel'), tx])
  buttons.forEach(([name, fn], i) =>
    c.add(button(s, W / 2 + (i - (buttons.length - 1) / 2) * 350, 640, name, () => { c.destroy(); cursor(s, 'default'); fn() }, 0.7)))
  return c
}
/** Esc answers "no" to an open question; false if there is none. */
export function closeDialog(s: Phaser.Scene) {
  const c = s.children.getByName('dialog')
  if (c) { c.destroy(); cursor(s, 'default') }
  return !!c
}
