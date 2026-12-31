import Phaser from 'phaser'
import { button, cursor, dialog, label, put, W } from './ui'
import { t } from './texts'
import { host, loadGame, meta, newGame, saveGame, saveSettings, settings } from './state'
import { applyVolume, setLoops, sfx } from './sound'

export class Menu extends Phaser.Scene {
  constructor() { super('menu') }
  create() {
    cursor(this, 'default')
    setLoops(this, ['music_menu'])
    put(this, 'menu_bg'); put(this, 'logo', 0, -30)
    this.registry.remove('game') // the menu always goes by what is on the disk
    const saved = loadGame()
    const start = () => {
      const g = newGame()
      saveGame(g); this.registry.set('game', g); this.registry.remove('panX')
      this.scene.start('room')
    }
    const items: [string, () => void, boolean?][] = [[t('play'), () => saved ? dialog(this, t('askNew'), [[t('yes'), start], [t('no'), () => {}]]) : start()]]
    if (saved) items.unshift([t('resume'), () => this.scene.start('room')])
    items.push([t('glade'), () => this.scene.start('glade')])
    items.push([t('author'), () => this.scene.start('author'), !meta.endings.length]) // opens after the first ending
    items.push([t('settings'), () => this.scene.start('settings', { from: 'menu' })])
    items.push([t('quit'), () => host.quit()])
    const step = 106, top = 1010 - (items.length - 1) * step
    items.forEach(([name, fn, lock], i) => button(this, W / 2, top + i * step, name, fn, 0.72, lock))
    if (!host.writable()) dialog(this, t('saveError'), [[t('quit'), () => host.quit()]])
  }
}

export class Settings extends Phaser.Scene {
  private from = 'menu'
  constructor() { super('settings') }
  init(d: { from?: string }) { this.from = d.from ?? 'menu' }
  create() {
    cursor(this, 'default')
    this.add.rectangle(0, 0, W, 1080, 0x000000).setOrigin(0)
    put(this, 'settings_panel', 0, -60)
    label(this, W / 2, 175, t('settings'), 62)
    const name = (y: number, s: string) => label(this, 500, y, s, 42).setOrigin(0, 0.5)
    const slider = (y: number, s: string, key: 'music' | 'sfx') => {
      name(y, s)
      const x0 = 925, len = 500
      this.add.image(x0 - 10, y, 'slider_track').setOrigin(0, 0.5)
      const knob = this.add.image(x0 + settings[key] * len, y, 'slider_knob')
      const zone = this.add.zone(x0 - 30, y, len + 60, 80).setOrigin(0, 0.5).setInteractive()
      const move = (p: Phaser.Input.Pointer) => { settings[key] = Phaser.Math.Clamp((p.x - x0) / len, 0, 1); knob.x = x0 + settings[key] * len; applyVolume() }
      let held = false
      zone.on('pointerdown', (p: Phaser.Input.Pointer) => { held = true; move(p) })
      this.input.on('pointermove', (p: Phaser.Input.Pointer) => { if (held) move(p) })
      this.input.on('pointerup', () => { if (held) { held = false; saveSettings(); if (key === 'sfx') sfx(this, 'item_take') } })
      this.hand(zone)
    }
    slider(290, t('music'), 'music'); slider(390, t('sounds'), 'sfx')

    name(490, t('flashing'))
    const drawFl = () => fl.setTexture(settings.flashing ? 'toggle_on' : 'toggle_off')
    const fl = this.add.image(990, 490, 'toggle_on').setInteractive()
    drawFl()
    fl.on('pointerdown', () => { settings.flashing = !settings.flashing; saveSettings(); sfx(this, 'ui_click'); drawFl() })
    this.hand(fl)

    // The shake switch is a fake: it does nothing and finally falls off. The spiral is a clue for "Author".
    name(590, t('shake'))
    this.add.image(1150, 590, 'symbol_03').setScale(0.2)
    const socket = this.add.image(990, 590, 'toggle_socket').setVisible(false)
    const sh = this.add.image(990, 590, settings.shake ? 'toggle_on' : 'toggle_off')
    const fallen = () => { socket.setVisible(true); sh.setPosition(1330, 1035).setAngle(24).disableInteractive() }
    if (settings.shakeClicks >= 4) fallen()
    else {
      sh.setInteractive(); this.hand(sh)
      sh.on('pointerdown', () => {
        settings.shake = !settings.shake; settings.shakeClicks++; saveSettings()
        sh.setTexture(settings.shake ? 'toggle_on' : 'toggle_off'); sfx(this, 'ui_click')
        if (settings.shakeClicks < 4) return
        socket.setVisible(true); sh.disableInteractive(); cursor(this, 'default'); sfx(this, 'switch_break')
        this.tweens.add({ targets: sh, y: 1035, duration: 700, ease: 'Bounce.easeOut' })
        this.tweens.add({ targets: sh, x: 1330, angle: 24, duration: 700 })
      })
    }

    name(690, t('language'))
    button(this, 1050, 690, t('langName'), () => { settings.lang = settings.lang === 'ua' ? 'ru' : 'ua'; saveSettings(); this.scene.restart({ from: this.from }) }, 0.62)
    const back = () => this.scene.start(this.from)
    button(this, W / 2, 940, t('back'), back)
    this.input.keyboard!.once('keydown-ESC', back)
  }
  private hand(o: Phaser.GameObjects.GameObject) { o.on('pointerover', () => cursor(this, 'hand')); o.on('pointerout', () => cursor(this, 'default')) }
}
