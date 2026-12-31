import Phaser from 'phaser'
import { A, HAND, W, button, cursor, icon, label, put } from './ui'
import { t } from './texts'
import { AUTHOR_TIME, meta, saveMeta } from './state'
import { setLoops, sfx } from './sound'

// glade, settings, logo
const ANSWER = [2, 3, 1], POOL = [4, 2, 7, 1, 6, 3, 8, 5]

/** The author's page behind two puzzles: a lock with three symbols, then a time to set on the clock of the workshop. */
export class Author extends Phaser.Scene {
  constructor() { super('author') }
  create() {
    cursor(this, 'default')
    setLoops(this, ['music_menu'])
    if (meta.author === 0) this.lock(); else if (meta.author === 1) this.time_(); else this.page()
    const back = () => this.scene.start('menu')
    button(this, W / 2, 1000, t('back'), back, 0.72)
    this.input.keyboard!.once('keydown-ESC', back)
  }

  private lock() {
    put(this, 'author_lock', 0, -60)
    const chosen: number[] = []
    let sel = 0
    const cells = ANSWER.map((_, i) => {
      const x = 620 + i * 340, y = 452
      const cell = this.add.image(x, y, 'author_cell').setInteractive()
      const sign = this.add.image(x, y, 'symbol_01').setScale(0.45).setVisible(false)
      const hint = this.add.text(x, 537, t(`lock${i + 1}` as 'lock1'), { fontFamily: HAND, fontSize: 33, color: '#ffffff', align: 'center', wordWrap: { width: 330 }, lineSpacing: -6, padding: { x: 4, y: 2 } }).setOrigin(0.5, 0)
      cell.on('pointerdown', () => { sel = i; sfx(this, 'ui_click'); draw() })
      this.hand(cell)
      return { cell, sign, hint }
    })
    const draw = () => cells.forEach(({ cell, sign }, i) => {
      cell.setScale(i === sel ? 1.08 : 1).setTint(i === sel ? 0xffffff : 0x8c8c8c)
      sign.setVisible(!!chosen[i]); if (chosen[i]) sign.setTexture('symbol_0' + chosen[i])
    })
    const pk = this.add.image(W / 2, 712, 'author_picker').setScale(1, 0.72)
    let done = false
    POOL.forEach((s, i) => {
      const x = W / 2 + (i - 3.5) * 106, im = icon(this, 'symbol_0' + s, x, pk.y, 92)
      const z = this.add.zone(x, pk.y, 106, 150).setInteractive()
      z.on('pointerover', () => { im.setScale(0.42); cursor(this, 'hand') }); z.on('pointerout', () => { im.setScale(0.36); cursor(this, 'default') })
      z.on('pointerdown', () => {
        if (done) return
        chosen[sel] = s; sel = (sel + 1) % 3; draw(); sfx(this, 'safe_click')
        if (![0, 1, 2].every(k => chosen[k])) return
        if (ANSWER.every((a, k) => a === chosen[k])) {
          done = true; meta.author = 1; saveMeta(); sfx(this, 'safe_open')
          this.time.delayedCall(700, () => this.cameras.main.fadeOut(500).once('camerafadeoutcomplete', () => this.scene.restart()))
        } else { sfx(this, 'safe_wrong'); this.cameras.main.shake(180, 0.004) }
      })
    })
    draw()
  }

  private time_() {
    put(this, 'author_clock', 0, -60)
    const hand = (k: string, step: number) => { const b = A[k]; this.add.image(960, 480, k).setOrigin((960 - b.x) / b.w, (540 - b.y) / b.h).setAngle(step * 30) }
    hand('author_clock_hour', AUTHOR_TIME.hour); hand('author_clock_minute', AUTHOR_TIME.minute)
  }

  private page() {
    put(this, 'author_page', 0, -10)
    // the drawn page has four lines; only the name is needed
    for (const y of [380, 640, 770]) this.add.rectangle(1320, y, 880, 40, 0x000000)
    this.add.image(490, 530, 'author_portrait').setDisplaySize(534, 534)
    label(this, 1320, 440, 'Death 9051', 120, '#ffffff', HAND)
  }
  private hand(o: Phaser.GameObjects.GameObject) { o.on('pointerover', () => cursor(this, 'hand')); o.on('pointerout', () => cursor(this, 'default')) }
}
