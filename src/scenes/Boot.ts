import Phaser from 'phaser';
import { ATLAS } from '../art';
import { FONT_PRINT } from '../ui';

export class BootScene extends Phaser.Scene {
  constructor() { super('Boot'); }
  preload(): void {
    const bar = this.add.rectangle(960, 540, 4, 8, 0xffffff).setOrigin(0, 0.5);
    this.add.rectangle(960, 540, 604, 14).setStrokeStyle(2, 0xffffff).setOrigin(0.5);
    bar.x = 660;
    this.load.on('progress', (v: number) => { bar.width = 600 * v; });
    for (const k of Object.keys(ATLAS)) this.load.image(k, `assets/art/${k}.png`);
    this.add.text(960, 600, '', { fontFamily: FONT_PRINT });
  }
  create(): void {
    document.title = 'Unicorn work';
    this.scene.start('Menu');
  }
}
