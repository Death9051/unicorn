import Phaser from 'phaser';
import { Button, Cursor, txt, W, H, FONT_HAND, fadeTo, place } from '../ui';
import { t, TX, AUTHOR } from '../i18n';
import { profile, saveProfile, AUTHOR_TIME } from '../state';
import { sfx, stopAllLoops } from '../audio';
import { SYMBOLS, SYMBOL_POLY, SYMBOL_SHAKE, SYMBOL_LOGO, box } from '../art';

export class AuthorScene extends Phaser.Scene {
  constructor() { super('Author'); }

  create(): void {
    stopAllLoops();
    this.cameras.main.fadeIn(400);
    this.add.rectangle(0, 0, W, H, 0x000000).setOrigin(0);
    if (profile.authorStage <= 1) this.lock();
    else if (profile.authorStage === 2) this.clockHint();
    else this.author();
    new Button(this, 190, 80, t(TX.back), () => fadeTo(this, 'Menu', undefined, 300), 0.6);
    this.input.keyboard?.on('keydown-ESC', () => fadeTo(this, 'Menu', undefined, 300));
    Cursor.attach(this);
  }

  /** Этап 1: замок из трёх символов (полянка, настройки, логотип). */
  private lock(): void {
    place(this, 'author_lock', 0, -60);
    const answer = [SYMBOL_POLY, SYMBOL_SHAKE, SYMBOL_LOGO];
    const hints = [AUTHOR.hintPoly, AUTHOR.hintShake, AUTHOR.hintLogo];
    const chosen: (string | null)[] = [null, null, null];
    let sel = 0;
    const cells: Phaser.GameObjects.Image[] = [], shown: Phaser.GameObjects.Image[] = [];
    answer.forEach((_a, i) => {
      const x = W / 2 + (i - 1) * 300, y = 440;
      const c = this.add.image(x, y, 'author_cell').setInteractive();
      c.on('pointerup', () => { sel = i; refresh(); sfx.click(); });
      c.on('pointerover', () => Cursor.set('hand')); c.on('pointerout', () => Cursor.set('normal'));
      cells.push(c);
      shown.push(this.add.image(x, y, SYMBOL_POLY).setScale(0.6).setVisible(false));
      txt(this, x, y + 110, t(hints[i]), 26, '#ffffff', { fontFamily: FONT_HAND, wordWrap: { width: 280 } }).setOrigin(0.5, 0);
    });
    const refresh = () => {
      cells.forEach((c, i) => c.setTint(i === sel ? 0xffe3a3 : 0xffffff));
      shown.forEach((s, i) => { if (chosen[i]) s.setTexture(chosen[i]!).setVisible(true); else s.setVisible(false); });
    };
    const pk = box('author_picker');
    this.add.image(W / 2, 900, 'author_picker');
    const pool = [SYMBOLS[3], SYMBOLS[1], SYMBOLS[6], SYMBOLS[0], SYMBOLS[5], SYMBOLS[2], SYMBOLS[7], SYMBOLS[4]];
    pool.forEach((s, i) => {
      const x = W / 2 - pk.w / 2 + 60 + i * ((pk.w - 120) / 7), y = 900;
      const im = this.add.image(x, y, s).setScale(0.42).setInteractive();
      im.on('pointerup', () => { chosen[sel] = s; sel = (sel + 1) % 3; refresh(); sfx.click(); check(); });
      im.on('pointerover', () => { im.setScale(0.48); Cursor.set('hand'); }); im.on('pointerout', () => { im.setScale(0.42); Cursor.set('normal'); });
    });
    const msg = txt(this, W / 2, 1030, '', 30, '#ff8a8a', { fontFamily: FONT_HAND }).setOrigin(0.5);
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
    place(this, 'author_clock');
    const hb = box('author_clock_hour'), mb = box('author_clock_minute');
    const c = { x: 960, y: 540 };
    const hand = (key: string, b: typeof hb, deg: number) => this.add.image(c.x, c.y, key).setOrigin((c.x - b.x) / b.w, (c.y - b.y) / b.h).setAngle(deg);
    hand('author_clock_hour', hb, (AUTHOR_TIME.hour % 12) * 30); // часовая — ровно на цифре, как её выставлять в мастерской
    hand('author_clock_minute', mb, AUTHOR_TIME.minute * 6);
  }

  /** Этап 3: экран автора. */
  private author(): void {
    place(this, 'author_page');
    txt(this, 1340, 460, AUTHOR.authorName, 72, '#ffffff', { fontFamily: FONT_HAND }).setOrigin(0, 0.5);
  }
}
