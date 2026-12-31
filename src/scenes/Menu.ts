import Phaser from 'phaser';
import { Button, Cursor, txt, W, H, FONT_HAND, dim, fadeTo, place } from '../ui';
import { t, TX } from '../i18n';
import { profile, hasRun, startNewRun, native, isElectron, anyEnding, saveOk, saveProfile } from '../state';
import { startDrone, stopAllLoops, unlockAudio } from '../audio';
import { has } from '../art';

export class MenuScene extends Phaser.Scene {
  constructor() { super('Menu'); }

  create(): void {
    stopAllLoops();
    this.cameras.main.fadeIn(400);
    this.input.once('pointerdown', () => unlockAudio());
    startDrone(0);
    if (profile.authorStage === 0 && anyEnding()) { profile.authorStage = 1; saveProfile(); }

    this.add.rectangle(0, 0, W, H, 0x000000).setOrigin(0);
    if (has('menu_bg')) place(this, 'menu_bg'); // фон меню — сплошной чёрный, слой пустой
    place(this, 'logo', 0, -40); // звёздочка над «i» — символ для «Автора»

    const items: [string, () => void, boolean][] = [];
    if (hasRun()) items.push([t(TX.menuContinue), () => fadeTo(this, 'Game'), true]);
    items.push([t(TX.menuNew), () => this.newGame(), true]);
    items.push([t(TX.menuPolyanka), () => fadeTo(this, 'Polyanka'), true]);
    items.push([t(TX.menuAuthor), () => fadeTo(this, 'Author'), profile.authorStage > 0]);
    items.push([t(TX.menuSettings), () => fadeTo(this, 'Settings'), true]);
    items.push([t(TX.menuExit), () => this.exit(), true]);

    const gap = 112, y0 = 470 + (6 - items.length) * gap / 2;
    items.forEach(([label, fn, on], i) => {
      const b = new Button(this, W / 2, y0 + i * gap, label, fn, 0.85);
      if (!on) { b.setEnabled(false); this.add.image(W / 2 + 230, y0 + i * gap, 'lock_author'); }
    });

    if (!saveOk) txt(this, W / 2, H - 40, t(TX.saveError), 26, '#ffb3b3').setOrigin(0.5);
    Cursor.attach(this);
  }

  private newGame(): void {
    if (!hasRun()) { startNewRun(); fadeTo(this, 'Game'); return; }
    const d = dim(this, 0.6);
    const panel = this.add.image(W / 2, H / 2, 'dialog_panel').setDepth(5001);
    const q = txt(this, W / 2, H / 2 - 80, t(TX.newGameConfirm), 44, '#ffffff', { fontFamily: FONT_HAND }).setOrigin(0.5).setDepth(5001);
    const close = () => { [d, panel, q, yes, no].forEach(o => o.destroy()); };
    const yes = new Button(this, W / 2 - 180, H / 2 + 90, t(TX.yes), () => { close(); startNewRun(); fadeTo(this, 'Game'); }, 0.7).setDepth(5002);
    const no = new Button(this, W / 2 + 180, H / 2 + 90, t(TX.no), close, 0.7).setDepth(5002);
  }

  private exit(): void {
    if (isElectron) void native.quit();
    else this.cameras.main.fadeOut(400);
  }
}
