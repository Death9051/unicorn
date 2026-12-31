import Phaser from 'phaser'
import { H, W, cursor, put } from './ui'
import { Doll, LYING, nextSlot, partSprite, slotOf } from './doll'
import { sfx } from './sound'
import { closeup } from './closeups'
import type { Slot } from './state'
import type { Room } from './room'

const OFF = { x: -300, y: -168 } // where the unicorn's canvas lies on this screen
/** Places of the body the knife can be used on, on the unicorn's canvas. */
const SPOTS: [Slot, number, number][] = [
  ['mane', 1050, 385], ['tail', 1700, 560], ['horn', 888, 325], ['eyes', 854, 428], ['legs', 1010, 715], ['legs', 1560, 715], ['heart', 1002, 594]]

/** The assembly screen: the unicorn full size and perfectly still, the tray below stays usable. */
export class Bench {
  doll: Doll
  private box: Phaser.GameObjects.Container
  private ring: Phaser.GameObjects.Graphics
  private cross: Phaser.GameObjects.Image
  private busy = false

  constructor(private r: Room) {
    this.doll = new Doll(r, r.g)
    this.doll.root.setPosition(OFF.x, OFF.y)
    this.ring = r.add.graphics()
    const shade = r.add.ellipse(1310 + OFF.x, 1050 + OFF.y, 1010, 70, 0x5a3820, 0.45)
    this.box = r.add.container(0, 0, [put(r, 'build_bg'), shade, this.doll.root, this.ring]).setDepth(10)
    this.cross = closeup.closer(r, 1850, 70, () => r.closeBench()).setDepth(16) // above the darkness of the lost eye
  }
  destroy() { this.box.destroy(); this.cross.destroy() }

  /** Full-size part following the cursor. */
  carry(id: string) { return partSprite(this.r, id) }

  /** Anywhere on the unicorn or close to it; no aiming needed. */
  private over(p: { x: number; y: number }) { return p.x > 230 && p.x < 1600 && p.y > (this.r.g.parts.legs ? 20 : 180) && p.y < 895 }

  /** The place the knife would take: the nearest one that is still whole. */
  private spot(p: { x: number; y: number }) {
    const g = this.r.g
    if (!this.over(p)) return null
    let best: { slot: Slot; x: number; y: number } | null = null, min = Infinity
    for (const [slot, sx, sy] of SPOTS) {
      if (g.parts[slot] || g.flags['cut_' + slot]) continue
      const x = sx + OFF.x, y = sy + OFF.y + this.doll.body.y, d = Math.hypot(p.x - x, p.y - y)
      if (d < min) { min = d; best = { slot, x, y } }
    }
    return best
  }

  update(time: number, p: Phaser.Input.Pointer) {
    this.ring.clear()
    if (this.r.heldId !== 'item_knife' || this.busy) return
    const s = this.spot(p)
    if (!s) return
    this.ring.lineStyle(7, 0xb3242f)
    for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5 + time / 2500; this.ring.beginPath(); this.ring.arc(s.x, s.y, 82, a, a + 0.34); this.ring.strokePath() }
  }

  /** Lets go of an item over the unicorn. */
  use(id: string, p: { x: number; y: number }) {
    if (this.busy) return
    if (id === 'item_knife') return this.cut(p)
    if (this.over(p)) this.attach(id)
  }
  /** A part goes to its own place by itself, always straight, in any order. */
  attach(id: string) {
    const slot = slotOf(id), g = this.r.g
    if (this.busy) return
    if (!slot || g.parts[slot]) return sfx(this.r, 'item_wrong')
    g.parts[slot] = { id }
    g.tray = g.tray.filter(x => x !== id)
    this.doll.redraw(); this.doll.body.y = g.parts.legs ? 0 : LYING
    sfx(this.r, 'part_sewn')
    this.r.commit()
    if (!nextSlot(g)) { this.busy = true; this.r.finish() }
  }

  /** The moment itself is never shown: darkness, a sound, and the part is in the tray. */
  private cut(p: { x: number; y: number }) {
    const s = this.spot(p)
    if (!s) return
    this.busy = true
    const dark = this.r.add.rectangle(0, 0, W, H, 0x000000).setOrigin(0).setDepth(980).setAlpha(0).setInteractive()
    cursor(this.r, 'default')
    this.r.tweens.add({ targets: dark, alpha: 1, duration: 500, onComplete: () => {
      this.r.g.flags['cut_' + s.slot] = true; this.r.effects()
      this.r.give(s.slot + '_player')
      this.r.time.delayedCall(350, () => sfx(this.r, 'knife'))
      this.r.time.delayedCall(1500, () => {
        this.busy = false
        this.r.tweens.add({ targets: dark, alpha: 0, duration: 700, onComplete: () => dark.destroy() })
      })
    } })
  }
  get locked() { return this.busy }
}
