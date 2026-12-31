import Phaser from 'phaser'
import '@fontsource/shantell-sans/cyrillic-500.css'
import '@fontsource/shantell-sans/latin-500.css'
import '@fontsource/caveat/cyrillic-600.css'
import '@fontsource/caveat/latin-600.css'
import { A, HAND, PRINT, makeCursors, W, H, label } from './ui'
import { audioFile, loops, oneShots } from './sound'
import { Menu, Settings } from './menu'
import { Room } from './room'
import { Ending } from './ending'
import { Glade } from './glade'
import { Author } from './author'

class Boot extends Phaser.Scene {
  constructor() { super('boot') }
  preload() {
    const bar = this.add.rectangle(W / 2 - 300, H / 2, 0, 8, 0xffffff).setOrigin(0, 0.5)
    this.load.on('progress', (v: number) => { bar.width = 600 * v })
    for (const [k, b] of Object.entries(A)) if (b.w) this.load.image(k, `art/${k}.png`)
    this.load.image('author_portrait', 'author.webp')
    for (const k of [...Object.keys(loops), ...oneShots]) this.load.audio(k, audioFile(k))
  }
  create() {
    makeCursors(this)
    const sample = 'Юнікорн Їжак ґ work'
    Promise.all([document.fonts.load(`500 40px ${PRINT}`, sample), document.fonts.load(`600 40px ${HAND}`, sample)])
      .then(() => this.scene.start('menu'), e => label(this, W / 2, 700, String(e), 24))
  }
}

const game = new Phaser.Game({
  type: Phaser.AUTO, parent: 'game', width: W, height: H, backgroundColor: '#000000',
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
  scene: [Boot, Menu, Settings, Room, Ending, Glade, Author], banner: false,
})
game.canvas.addEventListener('contextmenu', e => e.preventDefault())
;(window as unknown as { game: Phaser.Game }).game = game
