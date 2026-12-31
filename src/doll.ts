import Phaser from 'phaser'
import { A } from './ui'
import type { Game, Slot } from './state'

/** Order of the manual. It is only advice: parts are attached in any order. */
export const ORDER: Slot[] = ['mane', 'tail', 'horn', 'eyes', 'legs', 'heart']
export const LYING = 225 // without legs the body lies on the stand, this much lower
export const slotOf = (id: string): Slot | null => {
  const m = /^(mane|tail|horn|eyes|legs|heart)_(toy|animal|player)$/.exec(id)
  return m ? m[1] as Slot : null
}
/** First place still empty; null when the unicorn is complete. */
export const nextSlot = (g: Game): Slot | null => ORDER.find(s => !g.parts[s]) ?? null
/** Pictures of a part: legs are drawn as two layers. */
export const layersOf = (id: string) => slotOf(id) === 'legs' ? [id + '_back', id + '_front'] : [id]
/** Centre of a part on the unicorn's own 1920x1080 canvas. */
export function centre(id: string) {
  const b = layersOf(id).map(k => A[k])
  const x0 = Math.min(...b.map(o => o.x)), y0 = Math.min(...b.map(o => o.y))
  const x1 = Math.max(...b.map(o => o.x + o.w)), y1 = Math.max(...b.map(o => o.y + o.h))
  return { x: (x0 + x1) / 2, y: (y0 + y1) / 2 }
}
/** A part as one object with its centre at (0, 0), full size. */
export function partSprite(s: Phaser.Scene, id: string) {
  const c = centre(id)
  return s.add.container(0, 0, layersOf(id).map(k => s.add.image(A[k].x + A[k].w / 2 - c.x, A[k].y + A[k].h / 2 - c.y, k)))
}

/** The unicorn as assembled so far. Coordinates inside are those of unicorn.pcraft. */
export class Doll {
  root: Phaser.GameObjects.Container
  body: Phaser.GameObjects.Container
  head: Phaser.GameObjects.Container
  private made = new Map<Slot, Phaser.GameObjects.Image[]>()
  private jaw!: Phaser.GameObjects.Image
  private open!: Phaser.GameObjects.Image
  private phase = Math.random() * 1000

  constructor(private s: Phaser.Scene, private g: Pick<Game, 'parts'>, stand = true) {
    this.root = s.add.container(0, 0)
    this.body = s.add.container(0, g.parts.legs ? 0 : LYING)
    this.head = s.add.container(A.pivot_neck.x, A.pivot_neck.y)
    if (stand) this.root.add(this.img('stand'))
    this.root.add(this.body)
    this.redraw()
  }
  private img(k: string) { return this.s.add.image(A[k].x + A[k].w / 2, A[k].y + A[k].h / 2, k) }

  redraw() {
    this.head.removeAll(true)
    this.body.remove(this.head)
    this.body.removeAll(true)
    this.made.clear()
    const add = (to: Phaser.GameObjects.Container, slot: Slot, which = 0) => {
      const p = this.g.parts[slot]
      if (!p) return
      const im = this.img(layersOf(p.id)[which])
      im.setData('x', im.x).setData('y', im.y)
      to.add(im)
      this.made.set(slot, [...(this.made.get(slot) ?? []), im])
    }
    add(this.body, 'legs', 0)
    add(this.body, 'tail')
    this.body.add(this.img('heart_cavity'))
    add(this.body, 'heart')
    this.body.add(this.img('body_toy'))
    add(this.body, 'legs', 1)
    for (const k of ['head_toy_ear_back', 'head_toy', 'head_toy_jaw']) this.head.add(this.img(k))
    this.jaw = this.head.last as Phaser.GameObjects.Image
    this.head.add(this.open = this.img('mouth_bite_01').setVisible(false))
    add(this.head, 'mane'); add(this.head, 'eyes'); add(this.head, 'horn')
    for (const o of this.head.list as Phaser.GameObjects.Image[]) {
      o.x -= A.pivot_neck.x; o.y -= A.pivot_neck.y
      if (o.getData('x') !== undefined) o.setData('x', o.x).setData('y', o.y)
    }
    this.body.add(this.head)
  }

  /** Shows a drawn frame of the open mouth instead of the jaw; null closes it. */
  mouth(key: string | null) {
    this.jaw.setVisible(!key); this.open.setVisible(!!key)
    if (key) this.open.setTexture(key).setPosition(A[key].x + A[key].w / 2 - A.pivot_neck.x, A[key].y + A[key].h / 2 - A.pivot_neck.y)
  }

  /** From now on the hind legs stand still while the body turns; the doll must not be redrawn after this. */
  splitHindLegs() { this.root.addAt(this.made.get('legs')![0], 0) }
  /** For a body that stands upright (k = 0..1): the hind legs go under it, the tail hangs down behind the back. */
  upright(k: number) {
    const l = this.made.get('legs')![0]; l.setPosition(l.getData('x') + k * 120, l.getData('y') + k * 120)
    const tail = this.made.get('tail')![0], a = -104 * k, root = { x: 25 - tail.width / 2, y: 20 - tail.height / 2 }
    const v = new Phaser.Math.Vector2(root.x, root.y).rotate(Phaser.Math.DegToRad(a)), x = tail.getData('x') + root.x, y = tail.getData('y') + root.y
    tail.setAngle(a).setPosition(x + (1655 - x) * k - v.x, y + (475 - y) * k - v.y)
  }
  /** Turns the body around the hip, nose up. */
  rear(angle: number, hip: { x: number; y: number }) {
    const v = new Phaser.Math.Vector2(-hip.x, -hip.y).rotate(Phaser.Math.DegToRad(angle))
    this.body.setAngle(angle).setPosition(hip.x + v.x, hip.y + v.y)
  }
  private arms: { arm: Phaser.GameObjects.Image; hand: Phaser.GameObjects.Image; x: number; y: number; wrist: number }[] = []
  /** The front legs become two arms, near and far, each turning around its own shoulder; the hand is a separate piece, so that a stretched arm keeps its hand. */
  splitArms() {
    const both = this.made.get('legs')![1], w = both.width, h = both.height, key = both.texture.key
    // where each leg starts (in widths of the picture), the column between them and the row of the wrist
    const [near, far, cut, row] = { legs_toy: [0.2, 0.79, 115, 300], legs_animal: [0.39, 0.8, 176, 318], legs_player: [0.39, 0.79, 187, 262] }[this.g.parts.legs!.id]!
    this.arms = [near, far].map((hip, i) => {
      const x = both.getData('x') + (hip - 0.5) * w, y = both.getData('y') - h / 2 + 15, cx = i ? cut : 0, cw = i ? w - cut : cut
      return {
        x, y, wrist: row - 15,
        arm: this.s.add.image(x, y, key).setOrigin(hip, 15 / h).setCrop(cx, 0, cw, row),
        hand: this.s.add.image(x, y, key).setOrigin(hip, row / h).setCrop(cx, row - 2, cw, h - row + 2),
      }
    })
    this.body.addAt(this.arms[0].arm, this.body.getIndex(both) + 1); this.body.addAt(this.arms[0].hand, this.body.getIndex(both) + 2)
    const torso = this.body.list.find(o => (o as Phaser.GameObjects.Image).texture?.key === 'body_toy')!
    this.body.addAt(this.arms[1].arm, this.body.getIndex(torso)); this.body.addAt(this.arms[1].hand, this.body.getIndex(torso)) // the far arm is behind the body
    both.setVisible(false)
  }
  /** Turns arm i (0 near, 1 far) relative to the body; side moves the shoulder from the belly to the flank. */
  setArm(i: number, angle: number, side: number, long = 1) {
    const { arm, hand, x, y, wrist } = this.arms[i], a = Phaser.Math.DegToRad(angle)
    arm.setPosition(x + side * 0.55, y - side).setRotation(a).setScale(1, long)
    hand.setPosition(arm.x - Math.sin(a) * wrist * long, arm.y + Math.cos(a) * wrist * long).setRotation(a)
  }
  /** Stretches the near arm from where it hangs until the hand is at a point of the screen; t = 0..1. */
  reach(to: { x: number; y: number }, t: number, from: number, side: number) {
    const { arm: l, wrist } = this.arms[0], foot = (0.17 - l.originX) * l.width, rest = l.height - 40 - wrist
    this.setArm(0, from, side)
    const p = this.body.getWorldTransformMatrix().applyInverse(to.x, to.y)
    const long = Math.sqrt(Math.max((p.x - l.x) ** 2 + (p.y - l.y) ** 2 - foot * foot, 1))
    const turn = Phaser.Math.RadToDeg(Math.atan2(p.y - l.y, p.x - l.x) - Math.atan2(long, foot))
    this.setArm(0, from + Phaser.Math.Angle.WrapDegrees(turn - from) * t, side, 1 + ((long - rest) / wrist - 1) * t)
  }

  /** Toy parts stay still, animal parts live their own life, the player's parts answer to the player. */
  animate(time: number, look?: { x: number; y: number }) {
    const p = this.g.parts, now = time + this.phase
    const heart = this.made.get('heart')?.[0]
    if (heart && p.heart!.id !== 'heart_toy') {
      const period = p.heart!.id === 'heart_animal' ? 330 : 900, k = (now % period) / period
      heart.setScale(1 + 0.09 * Math.max(0, Math.sin(k * Math.PI * 4)) * (k < 0.5 ? 1 : 0))
    }
    const tail = this.made.get('tail')?.[0]
    if (tail && p.tail!.id === 'tail_animal' && !this.arms.length) {
      const a = Math.sin(now / 700) * 4 * Math.max(0, Math.sin(now / 2300)), top = tail.height / 2
      tail.setAngle(a).setX(tail.getData('x') - Math.sin(Phaser.Math.DegToRad(a)) * top)
    }
    const eye = this.made.get('eyes')?.[0]
    if (eye && look && p.eyes!.id === 'eyes_player') {
      const v = new Phaser.Math.Vector2(look.x - eye.getData('x'), look.y - eye.getData('y')).limit(5)
      eye.setPosition(eye.getData('x') + v.x, eye.getData('y') + v.y)
    } else if (eye && p.eyes!.id === 'eyes_animal') {
      const j = Math.floor(now / 1700)
      eye.setPosition(eye.getData('x') + (j * 37 % 7 - 3), eye.getData('y') + (j * 53 % 5 - 2))
    }
  }
}
