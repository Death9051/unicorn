import Phaser from 'phaser'
import { A, H, W, cursor, dialog, icon, label, menuButton, put, speech } from './ui'
import { t } from './texts'
import { loadGame, meta, saveGame, saveMeta, type Ending as Kind, type Game } from './state'
import { Doll } from './doll'
import { setLoops, sfx } from './sound'

/** Most parts win; the toy body and head count as toys. A tie goes to the heart, or else to the creepier side. */
export function verdict(g: Game): Kind {
  const n = { toy: 2, animal: 0, player: 0 }
  const kind = (id: string) => id.slice(id.lastIndexOf('_') + 1) as keyof typeof n
  for (const p of Object.values(g.parts)) n[kind(p.id)]++
  const top = Math.max(...Object.values(n))
  const tied = (['player', 'animal', 'toy'] as const).filter(k => n[k] === top)
  const heart = kind(g.parts.heart!.id)
  return ({ toy: 'soulless', animal: 'chimera', player: 'unicorn' } as const)[tied.includes(heart) ? heart : tied[0]]
}

export class Ending extends Phaser.Scene {
  kind!: Kind
  private doll!: Doll
  private look?: { x: number; y: number }
  constructor() { super('ending') }

  create() {
    cursor(this, 'default')
    this.look = undefined
    const g = (this.registry.get('game') as Game | undefined) ?? loadGame()!
    this.kind = verdict(g)
    const first = !meta.endings.includes(this.kind)
    if (first) meta.endings.push(this.kind)
    meta.last = { kind: this.kind, parts: g.parts }
    meta.gone = false
    // the finished game is over: the trophy is written first, only then the save goes away
    const ok = saveMeta() && saveGame(null)
    this.registry.remove('game'); this.registry.remove('panX')

    const stage = this.add.container(0, 0)
    this.doll = new Doll(this, g, this.kind === 'soulless')
    const wait = this[this.kind](stage)
    this.cameras.main.fadeIn(1200)
    this.time.delayedCall(wait, () => speech(this, t(`end_${this.kind}`), 985, 44).setDepth(50))
    this.time.delayedCall(wait + 2600, () => {
      if (first) this.trophy()
      menuButton(this, 1690, 985, t('toMenu'), () => this.leave()).setDepth(60)
      if (!ok) dialog(this, t('saveError'), [[t('back'), () => {}]])
    })
    this.input.keyboard!.once('keydown-ESC', () => this.leave())
  }
  private leave() { this.scene.start('menu') }
  update(time: number) { this.doll.animate(time, this.look) }

  /** One toy on a shelf; then it turns out how many there are. */
  private soulless(stage: Phaser.GameObjects.Container) {
    setLoops(this, ['music_glade'])
    this.doll.root.setPosition(265, 190).setScale(0.56)
    stage.add([put(this, 'ending_soulless'), this.doll.root])
    const k = 2.3, cx = 960, cy = 520
    stage.setScale(k).setPosition(W / 2 - cx * k, H / 2 - cy * k)
    this.tweens.add({ targets: stage, scale: 1, x: 0, y: 0, delay: 2200, duration: 4500, ease: 'Sine.easeInOut' })
    return 7000
  }

  /** The glade of hands, closer: it stays there and eats. */
  private chimera(stage: Phaser.GameObjects.Container) {
    setLoops(this, ['music_creepy', 'amb_wind'])
    this.doll.root.setPosition(-100, -60)
    const hand = put(this, 'hand_01')
    stage.add([put(this, 'glade_hands'), this.doll.root, hand, put(this, 'glade_hands_front')])
    stage.setScale(1.15).setPosition(-150 * 1.15, -96 * 1.15)
    this.time.delayedCall(700, () => sfx(this, 'growl'))
    this.time.delayedCall(2200, () => eatHands(this, this.doll, hand))
    return 7500
  }

  /** Now it is Sofia who stands on the stand. */
  private unicorn(stage: Phaser.GameObjects.Container) {
    setLoops(this, ['music_creepy', 'heartbeat'])
    this.doll.root.setPosition(1706, 560).setScale(-1, 1)
    this.look = { x: -600, y: 120 }
    stage.add([put(this, 'ending_unicorn_back'), this.doll.root, put(this, 'ending_unicorn_front')])
    const k = 1.7, cy = 470
    stage.setScale(k).setPosition(W - W * k, H / 2 - cy * k)
    this.tweens.add({ targets: stage, scale: 1, x: 0, y: 0, delay: 1800, duration: 3200, ease: 'Sine.easeInOut' })
    this.tweens.add({ targets: this.doll.root, y: 60, delay: 3600, duration: 3400, ease: 'Sine.easeOut' })
    this.tweens.add({ targets: this.doll.head, angle: { from: -4, to: 3 }, delay: 5600, duration: 2600, ease: 'Sine.easeInOut' })
    return 8200
  }

  private trophy() {
    sfx(this, 'trophy')
    const c = this.add.container(330, -90, [
      put(this, 'trophy_banner', -W / 2, -500), icon(this, 'trophy_' + this.kind, -202, -2, 76),
      label(this, 25, -20, t('trophy'), 27, '#f3e8d2'), label(this, 25, 16, t(`name_${this.kind}`), 38),
    ]).setDepth(60)
    this.tweens.add({ targets: c, y: 100, duration: 600, ease: 'Back.easeOut' })
  }
}

/** Bites one hand down to a stump, chews, and waits for the next one to grow. Used on the glade too. */
export function eatHands(s: Phaser.Scene, doll: Doll, hand: Phaser.GameObjects.Image, times = Infinity) {
  const frame = (n: number) => { const b = A['hand_0' + n]; hand.setTexture('hand_0' + n).setPosition(b.x, b.y) }
  const nod = (angle: number, duration: number, then: () => void) => s.tweens.add({ targets: doll.head, angle, duration, ease: 'Cubic.easeIn', onComplete: then })
  const chew = (left: number, then: () => void) => {
    if (!left) { doll.mouth(null); return then() }
    doll.mouth(left % 2 ? 'mouth_chew_01' : 'mouth_chew_02')
    if (left % 6 === 0) sfx(s, 'chew')
    s.time.delayedCall(150, () => chew(left - 1, then))
  }
  const bite = (n: number) => {
    doll.mouth('mouth_bite_01')
    s.time.delayedCall(260, () => {
      doll.mouth('mouth_bite_02')
      nod([-9, -16, -26][n], 170, () => {
        sfx(s, 'bite'); doll.mouth('mouth_chew_01'); frame(n + 2)
        s.tweens.add({ targets: hand, x: hand.x + 7, duration: 40, yoyo: true, repeat: 3 })
        nod(0, 420, () => chew(12, () => {
          if (n < 2) return bite(n + 1)
          if (--times <= 0) return
          s.tweens.add({ targets: hand, y: 1100, delay: 700, duration: 900, onComplete: () => {
            frame(1); const y = hand.y; hand.y = 1100
            s.tweens.add({ targets: hand, y, duration: 1500, ease: 'Sine.easeOut', onComplete: () => bite(0) })
          } })
        }))
      })
    })
  }
  bite(0)
}
