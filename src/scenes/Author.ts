import Phaser from 'phaser';
import { Button, Cursor, txt, W, H, FONT_HAND, fadeTo } from '../ui';
import { t, TX, AUTHOR } from '../i18n';
import { profile, saveProfile, AUTHOR_TIME } from '../state';
import { sfx, stopAllLoops } from '../audio';
import { COL, SYMBOLS, SYMBOL_POLY, SYMBOL_SHAKE, SYMBOL_LOGO } from '../art';

export class AuthorScene extends Phaser.Scene {
  constructor() { super('Author'); }

  create(): void {
    stopAllLoops();
    this.cameras.main.fadeIn(400);
    this.add.rectangle(0, 0, W, H, 0x151c27).setOrigin(0);
    new Button(this, 200, 90, t(TX.back), () => fadeTo(this, 'Menu', undefined, 300), 0.7);
    this.input.keyboard?.on('keydown-ESC', () => fadeTo(this, 'Menu', undefined, 300));
    if (profile.authorStage <= 1) this.lock();
    else if (profile.authorStage === 2) this.clockHint();
    else this.author();
    Cursor.attach(this);
  }

  /** Этап 1: замок из трёх символов. */
  private lock(): void {
    this.add.image(W / 2, H / 2 + 20, 'panelBig');
    txt(this, W / 2, 170, t(AUTHOR.lockTitle), 54, '#1e1a1d', { fontFamily: FONT_HAND }).setOrigin(0.5);
    const answer = [SYMBOL_POLY, SYMBOL_SHAKE, SYMBOL_LOGO];
    const hints = [AUTHOR.hintPoly, AUTHOR.hintShake, AUTHOR.hintLogo];
    const chosen: (string | null)[] = [null, null, null];
    let sel = 0;
    const cells: Phaser.GameObjects.Image[] = [], shown: Phaser.GameObjects.Image[] = [];
    answer.forEach((_a, i) => {
      const x = W / 2 + (i - 1) * 420, y = 400;
      const c = this.add.image(x, y, 'symCell').setInteractive();
      c.on('pointerup', () => { sel = i; refresh(); sfx.click(); });
      c.on('pointerover', () => Cursor.set('hand')); c.on('pointerout', () => Cursor.set('normal'));
      cells.push(c);
      shown.push(this.add.image(x, y, 'sym_spiral').setVisible(false).setScale(1));
      txt(this, x, y + 110, t(hints[i]), 28, '#1e1a1d', { fontFamily: FONT_HAND, wordWrap: { width: 380 } }).setOrigin(0.5, 0);
    });
    const refresh = () => {
      cells.forEach((c, i) => c.setTint(i === sel ? COL.lamp : 0xffffff));
      shown.forEach((s, i) => { if (chosen[i]) s.setTexture('sym_' + chosen[i]).setVisible(true); else s.setVisible(false); });
    };
    // Набор символов (3 настоящих и обманки), порядок постоянный
    const pool = [...SYMBOLS].sort((a, b) => (a.charCodeAt(1) * 7) % 11 - (b.charCodeAt(1) * 7) % 11);
    pool.forEach((s, i) => {
      const x = W / 2 + (i - (pool.length - 1) / 2) * 150, y = 790;
      const im = this.add.image(x, y, 'sym_' + s).setScale(0.9).setInteractive();
      im.on('pointerup', () => { chosen[sel] = s; sel = (sel + 1) % 3; refresh(); sfx.click(); check(); });
      im.on('pointerover', () => { im.setScale(1); Cursor.set('hand'); }); im.on('pointerout', () => { im.setScale(0.9); Cursor.set('normal'); });
    });
    const msg = txt(this, W / 2, 920, '', 32, '#9c1d24', { fontFamily: FONT_HAND }).setOrigin(0.5);
    const check = () => {
      if (chosen.some(c => !c)) return;
      if (chosen.every((c, i) => c === answer[i])) {
        sfx.attach(); profile.authorStage = 2; saveProfile();
        this.time.delayedCall(700, () => this.scene.restart());
      } else { sfx.wrong(); msg.setText(t(AUTHOR.wrong)); this.time.delayedCall(1500, () => msg.setText('')); }
    };
    refresh();
  }

  /** Этап 2: циферблат с нужным временем (выставить на часах в мастерской). */
  private clockHint(): void {
    const cx = W / 2, cy = H / 2 + 20, R = 300;
    const g = this.add.graphics();
    g.fillStyle(COL.paper, 1); g.fillCircle(cx, cy, R); g.lineStyle(16, COL.stickD, 1); g.strokeCircle(cx, cy, R);
    for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2 - Math.PI / 2; g.lineStyle(i % 3 ? 5 : 10, COL.ink, 1); g.lineBetween(cx + Math.cos(a) * (R - 46), cy + Math.sin(a) * (R - 46), cx + Math.cos(a) * (R - 14), cy + Math.sin(a) * (R - 14)); }
    const ah = (AUTHOR_TIME.hour % 12) / 12 * Math.PI * 2 - Math.PI / 2, am = (AUTHOR_TIME.minute / 60) * Math.PI * 2 - Math.PI / 2;
    g.lineStyle(20, COL.ink, 1); g.lineBetween(cx, cy, cx + Math.cos(ah) * 160, cy + Math.sin(ah) * 160);
    g.lineStyle(12, COL.accent, 1); g.lineBetween(cx, cy, cx + Math.cos(am) * 245, cy + Math.sin(am) * 245);
    g.fillStyle(COL.ink, 1); g.fillCircle(cx, cy, 16);
  }

  /** Этап 3: экран автора (заглушка). */
  private author(): void {
    this.add.image(W / 2, H / 2 + 20, 'panelBig');
    txt(this, W / 2, 260, t(AUTHOR.authorTitle), 80, '#1e1a1d', { fontFamily: FONT_HAND }).setOrigin(0.5);
    txt(this, W / 2, 480, t(AUTHOR.authorText), 40, '#1e1a1d', { wordWrap: { width: 1100 } }).setOrigin(0.5);
  }
}
