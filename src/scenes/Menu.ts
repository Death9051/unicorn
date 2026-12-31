import Phaser from 'phaser';
import { Button, Cursor, txt, W, H, FONT_HAND, dim, fadeTo } from '../ui';
import { t, TX } from '../i18n';
import { profile, hasRun, startNewRun, native, isElectron, anyEnding, saveOk, saveProfile } from '../state';
import { startDrone, stopAllLoops, unlockAudio } from '../audio';
import { SYMBOL_LOGO, COL } from '../art';

export class MenuScene extends Phaser.Scene {
  constructor() { super('Menu'); }

  create(): void {
    stopAllLoops();
    this.cameras.main.fadeIn(400);
    this.input.once('pointerdown', () => unlockAudio());
    startDrone(0);
    if (profile.authorStage === 0 && anyEnding()) { profile.authorStage = 1; saveProfile(); }

    // Фон-заглушка
    const g = this.add.graphics();
    g.fillGradientStyle(0x1f2a3a, 0x1f2a3a, 0x0e131b, 0x0e131b, 1); g.fillRect(0, 0, W, H);
    for (let i = 0; i < 40; i++) { g.fillStyle(0xffe3a3, 0.05 + Math.random() * 0.1); g.fillCircle(Math.random() * W, Math.random() * H * 0.6, 1 + Math.random() * 2); }

    // Логотип: текст, а в букве «О» спрятан символ для «Автора».
    const title = t(TX.title);
    const logo = txt(this, W / 2, 200, title, 150, '#f3e9d2', { fontFamily: FONT_HAND }).setOrigin(0.5);
    logo.setStroke('#1e1a1d', 10);
    const iO = title.indexOf('О');
    if (iO >= 0) {
      const tmp = txt(this, 0, -500, title.slice(0, iO), 150, '#000', { fontFamily: FONT_HAND });
      const tmpO = txt(this, 0, -500, 'О', 150, '#000', { fontFamily: FONT_HAND });
      const x = logo.x - logo.width / 2 + tmp.width + tmpO.width / 2;
      tmp.destroy(); tmpO.destroy();
      this.add.image(x, 205, 'sym_' + SYMBOL_LOGO).setScale(0.32).setTint(COL.accent).setAlpha(0.9);
    }

    const items: [string, () => void, boolean][] = [];
    if (hasRun()) items.push([t(TX.menuContinue), () => fadeTo(this, 'Game'), true]);
    items.push([t(TX.menuNew), () => this.newGame(), true]);
    items.push([t(TX.menuPolyanka), () => fadeTo(this, 'Polyanka'), true]);
    if (profile.authorStage > 0) items.push([t(TX.menuAuthor), () => fadeTo(this, 'Author'), true]);
    else items.push([t(TX.menuAuthor), () => { /* закрыто */ }, false]);
    items.push([t(TX.menuSettings), () => fadeTo(this, 'Settings'), true]);
    items.push([t(TX.menuExit), () => this.exit(), true]);

    const y0 = 420, gap = 105;
    items.forEach(([label, fn, on], i) => {
      const b = new Button(this, W / 2, y0 + i * gap, label, fn, 0.85);
      if (!on) { b.setEnabled(false); this.add.image(W / 2 + 200, y0 + i * gap, 'lock').setScale(0.7); }
    });

    if (!saveOk) txt(this, W / 2, H - 50, t(TX.saveError), 24, '#ffb3b3').setOrigin(0.5);
    Cursor.attach(this);
  }

  private newGame(): void {
    if (!hasRun()) { startNewRun(); fadeTo(this, 'Game'); return; }
    // Подтверждение
    const d = dim(this, 0.6);
    const panel = this.add.image(W / 2, H / 2, 'panelSmall').setDepth(5001);
    const q = txt(this, W / 2, H / 2 - 80, t(TX.newGameConfirm), 34, '#1e1a1d', { wordWrap: { width: 680 } }).setOrigin(0.5).setDepth(5001);
    const close = () => { [d, panel, q, yes, no].forEach(o => o.destroy()); };
    const yes = new Button(this, W / 2 - 170, H / 2 + 100, t(TX.yes), () => { close(); startNewRun(); fadeTo(this, 'Game'); }, 0.7).setDepth(5002);
    const no = new Button(this, W / 2 + 170, H / 2 + 100, t(TX.no), close, 0.7).setDepth(5002);
  }

  private exit(): void {
    if (isElectron) void native.quit();
    else this.cameras.main.fadeOut(400);
  }
}
