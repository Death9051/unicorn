import Phaser from 'phaser';
import { Button, Cursor, Slider, Toggle, txt, W, H, FONT_HAND, fadeTo } from '../ui';
import { t, TX } from '../i18n';
import { profile, saveProfile } from '../state';
import { applyVolumes, sfx } from '../audio';
import { SYMBOL_SHAKE } from '../art';

export class SettingsScene extends Phaser.Scene {
  constructor() { super('Settings'); }

  create(): void {
    this.cameras.main.fadeIn(300);
    this.add.rectangle(0, 0, W, H, 0x000000).setOrigin(0);
    this.add.image(W / 2, H / 2 - 40, 'settings_panel');
    txt(this, W / 2, 230, t(TX.menuSettings), 56, '#ffffff', { fontFamily: FONT_HAND }).setOrigin(0.5);

    const lx = 520, cx = 1160;
    const row = (i: number) => 340 + i * 105;
    const label = (i: number, s: string) => txt(this, lx, row(i), s, 36, '#ffffff', { fontFamily: FONT_HAND, align: 'left' }).setOrigin(0, 0.5);

    label(0, t(TX.setMusic)); new Slider(this, cx, row(0), profile.volMusic, v => { profile.volMusic = v; applyVolumes(); saveProfile(); });
    label(1, t(TX.setSfx)); new Slider(this, cx, row(1), profile.volSfx, v => { profile.volSfx = v; applyVolumes(); saveProfile(); });
    label(2, t(TX.setFlicker)); new Toggle(this, cx, row(2), profile.flicker, v => { profile.flicker = v; saveProfile(); });

    // Фальшивая настройка: ничего не делает, после 4 переключений тумблер отваливается. Рядом — символ для «Автора».
    label(3, t(TX.setShake));
    this.add.image(cx + 170, row(3), SYMBOL_SHAKE).setScale(0.32);
    this.add.image(cx, row(3), 'toggle_socket');
    const fallenAt = { x: cx + 380, y: H - 50 };
    if (profile.shakeFallen) {
      this.add.image(fallenAt.x, fallenAt.y, 'toggle_off').setAngle(-104);
    } else {
      new Toggle(this, cx, row(3), profile.shakeFake, (v, tg) => {
        profile.shakeFake = v; profile.shakeToggles++;
        if (profile.shakeToggles >= 4) {
          profile.shakeFallen = true; tg.disableInteractive(); Cursor.set('normal');
          this.tweens.add({ targets: tg, angle: -104, x: fallenAt.x, duration: 700, ease: 'Quad.easeIn' });
          this.tweens.add({ targets: tg, y: fallenAt.y, duration: 700, ease: 'Bounce.easeOut' });
          sfx.fall();
        }
        saveProfile();
      });
    }

    label(4, t(TX.setLang));
    new Button(this, cx, row(4), t(TX.langName), () => {
      profile.lang = profile.lang === 'ru' ? 'ua' : 'ru'; profile.langChosen = true; saveProfile();
      this.scene.restart();
    }, 0.7);

    new Button(this, W / 2, 960, t(TX.back), () => fadeTo(this, 'Menu', undefined, 300), 0.75);
    this.input.keyboard?.on('keydown-ESC', () => fadeTo(this, 'Menu', undefined, 300));
    Cursor.attach(this);
  }
}
