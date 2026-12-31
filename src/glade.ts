import Phaser from 'phaser'
import { HAND, cursor, menuButton, put } from './ui'
import { t } from './texts'
import { host, meta, saveMeta, settings } from './state'
import { Doll } from './doll'
import { eatHands } from './ending'
import { setLoops, sfx } from './sound'

const HIP = { x: 1580, y: 720 } // the unicorn turns around its hind legs when it stands up
const CORNER = { x: 1893, y: -6 } // the edge under the close button of a window
/** Turn of the body, of the head and of both arms, how upright (0..1), size and place on the screen. */
const POSE = {
  start: { a: 0, head: 0, near: 0, far: 0, up: 0, k: 1 },
  up: { a: 84, head: -66, near: -80, far: -50, up: 1, k: 0.76, x: 2060, y: 175 },
  lean: { a: 94, head: -78, k: 0.94, x: 2480, y: 130 },
}

/** The last assembled unicorn lives here. */
export class Glade extends Phaser.Scene {
  private doll: Doll | null = null
  private mode: 'empty' | 'soulless' | 'chimera' | 'unicorn' | 'gone' = 'empty'
  private escaping = false
  private jerk = { x: 0, y: 0, a: 0, k: 1 }
  constructor() { super('glade') }

  create() {
    cursor(this, 'default')
    this.doll = null; this.escaping = false; this.jerk = { x: 0, y: 0, a: 0, k: 1 }
    const last = meta.last
    this.mode = !last ? 'empty' : last.kind === 'unicorn' && meta.gone ? 'gone' : last.kind
    const hands = this.mode === 'chimera'
    put(this, hands ? 'glade_hands' : 'glade_grass')
    if (this.mode === 'empty' || this.mode === 'gone') {
      put(this, 'glade_sign')
      const text = this.add.text(326, 642, t(this.mode === 'gone' ? 'signGone' : 'signEmpty'),
        { fontFamily: HAND, fontSize: 64, color: '#3a2415', align: 'center', padding: { x: 8, y: 6 }, wordWrap: { width: 380 } }).setOrigin(0.5).setAngle(-1.5)
      text.setScale(Math.min(1, 370 / text.width))
      // the horseshoe is a clue for "Author"; it hides in whatever is here now
      if (this.mode === 'gone') this.mark(490, 712, 0.16, 0x7a4b28)
      else this.mark(1235, 905, 0.24, 0x4c8a4a)
    } else {
      this.doll = new Doll(this, last!, false)
      this.doll.root.setPosition(-100, -60)
      this.doll.body.add(this.mark(1330, 690, 0.2, 0xd2c1a4))
    }
    let hand: Phaser.GameObjects.Image | null = null
    if (hands) hand = put(this, 'hand_01')
    const front = put(this, hands ? 'glade_hands_front' : 'glade_grass_front')
    const back = menuButton(this, 1690, 985, t('back'), () => this.leave())
    this.input.keyboard!.on('keydown-ESC', () => { if (!this.escaping) this.leave() })
    this.cameras.main.fadeIn(500)

    if (hands) {
      setLoops(this, ['music_creepy', 'amb_wind'])
      this.time.delayedCall(1500, () => eatHands(this, this.doll!, hand!))
      this.twitch()
      this.tweens.add({ targets: front, y: front.y + 9, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' })
    } else setLoops(this, ['music_glade', 'glade_birds'])
    if (this.mode === 'unicorn') this.time.delayedCall(6500, () => this.escape(back))
  }
  private mark(x: number, y: number, k: number, tint: number) { return this.add.image(x, y, 'symbol_02').setScale(k).setTint(tint) }
  private leave() { this.scene.start('menu') }

  update(time: number) {
    if (!this.doll) return
    const p = this.input.activePointer
    if (this.mode === 'chimera') {
      const r = this.doll.root, j = this.jerk
      r.setPosition(-100 + j.x + Math.random() * 3, -60 + j.y + Math.random() * 3 + (1 - j.k) * 1030).setScale(1, j.k).setAngle(j.a)
    }
    if (this.mode !== 'soulless') this.doll.animate(time, this.escaping ? { x: -800, y: 0 } : { x: p.x - 940, y: p.y - 405 })
  }

  /** The Chimera is never quite still: now and then its whole shape jumps. */
  private twitch() {
    if (!settings.flashing) return
    this.time.delayedCall(Phaser.Math.Between(700, 2600), () => {
      const n = Phaser.Math.Between(2, 5)
      for (let i = 0; i <= n; i++) this.time.delayedCall(i * 55, () => {
        const f = Phaser.Math.FloatBetween
        this.jerk = i === n ? { x: 0, y: 0, a: 0, k: 1 } : { x: f(-26, 26), y: f(-6, 6), a: f(-1.4, 1.4), k: f(0.9, 1.09) }
      })
      this.twitch()
    })
  }

  /** The only scare of the game: it notices the player, stands up, reaches the corner and closes the window. */
  private escape(back: Phaser.GameObjects.Container) {
    const doll = this.doll!, root = doll.root
    const tween = (targets: object, duration: number, to: object, ease = 'Sine.easeInOut') =>
      new Promise<void>(done => this.tweens.add({ targets, duration, ease, ...to, onComplete: () => done() }))
    const pause = (ms: number) => new Promise<void>(done => this.time.delayedCall(ms, done))
    const run = async () => {
      setLoops(this, [])
      await tween(doll.head, 900, { angle: 7 })
      await pause(1300)
      this.escaping = true; back.destroy(); cursor(this, 'default')
      // turns to the other side like a paper figure
      sfx(this, 'step')
      const mid = 1260
      const flip = { k: 1 }
      await tween(flip, 420, { k: -1, onUpdate: () => root.setScale(flip.k, 1).setX(-100 + mid - mid * flip.k) })
      await tween(doll.head, 500, { angle: 0 })
      await pause(500)
      setLoops(this, ['heartbeat'])
      // stands up straight on two legs, like a person: the front legs hang down as arms, the face stays level
      doll.splitHindLegs(); doll.splitArms()
      const p = { ...POSE.start, x: root.x, y: root.y }
      const show = () => {
        doll.rear(p.a, HIP); root.setScale(-p.k, p.k).setPosition(p.x, p.y); doll.head.setAngle(p.head)
        doll.upright(p.up)
        doll.setArm(0, p.near, p.up * 130); doll.setArm(1, p.far, p.up * 40)
      }
      await tween(p, 1700, { ...POSE.up, onUpdate: show }, 'Cubic.easeInOut')
      await pause(900)
      sfx(this, 'growl'); doll.mouth('mouth_bite_02')
      this.cameras.main.shake(500, 0.004)
      await pause(700)
      // the screen turns into a window, and there is a cross in its corner now
      meta.gone = true; saveMeta()
      sfx(this, 'glass'); host.windowed()
      await pause(1100)
      // leans in and stretches the arm until it is pressed against the edge right under the cross
      const arm = { t: 0 }, near = p.near
      this.tweens.add({ targets: p, duration: 1500, ease: 'Cubic.easeIn', ...POSE.lean })
      await tween(arm, 1500, { t: 1, onUpdate: () => { show(); doll.reach(CORNER, arm.t, near, 130) } }, 'Cubic.easeIn')
      sfx(this, 'glass'); this.cameras.main.shake(140, 0.006)
      setLoops(this, [])
      await pause(350)
      host.quit()
    }
    void run()
  }
}
