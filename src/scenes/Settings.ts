import Phaser from 'phaser';
import { Button, Cursor, Slider, Toggle, txt, W, H, fadeTo } from '../ui';
import { t, TX } from '../i18n';
import { profile, saveProfile } from '../state';
import { applyVolumes, sfx } from '../audio';
import { SYMBOL_SHAKE } from '../art';

export class SettingsScene extends Phaser.Scene {
  constructor() { super('Settings'); }

  create(): void {
    this.cameras.main.fadeIn(300);
    this.add.rectangle(0, 0, W, H, 0x151c27).setOrigin(0);
    this.add.image(W / 2, H / 2, 'panelSettings');
    txt(this, W / 2, 210, t(TX.menuSettings), 56).setOrigin(0.5);

    const lx = 560, cx = 1180;
    const row = (i: number) => 330 + i * 110;
    const label = (i: number, s: string) => txt(this, lx, row(i), s, 34, '#1e1a1d', { align: 'left' }).setOrigin(0, 0.5);

    label(0, t(TX.setMusic)); new Slider(this, cx, row(0), profile.volMusic, v => { profile.volMusic = v; applyVolumes(); saveProfile(); });
    label(1, t(TX.setSfx)); new Slider(this, cx, row(1), profile.volSfx, v => { profile.volSfx = v; applyVolumes(); saveProfile(); });
    label(2, t(TX.setFlicker)); new Toggle(this, cx, row(2), profile.flicker, v => { profile.flicker = v; saveProfile(); });

    // Фальшивая настройка: ничего не делает, после 3–4 переключений тумблер отваливается.
    label(3, t(TX.setShake));
    this.add.image(cx + 120, row(3), 'sym_' + SYMBOL_SHAKE).setScale(0.38).setAlpha(0.85);
    if (profile.shakeFallen) {
      this.add.image(cx, row(3), 'socket');
      this.add.image(cx + 330, H - 60, 'toggleOff').setAngle(-104);
    } else {
      this.add.image(cx, row(3), 'socket');
      new Toggle(this, cx, row(3), profile.shakeFake, (v, tg) => {
        profile.shakeFake = v; profile.shakeToggles++;
        if (profile.shakeToggles >= 4) {
          profile.shakeFallen = true; tg.disableInteractive(); Cursor.set('normal');
          this.tweens.add({ targets: tg, angle: -104, x: cx + 330, duration: 700, ease: 'Quad.easeIn' });
          this.tweens.add({ targets: tg, y: H - 60, duration: 700, ease: 'Bounce.easeOut' });
          sfx.fall();
        }
        saveProfile();
      });
    }

    label(4, t(TX.setLang));
    const langBtn = new Button(this, cx, row(4), t(TX.langName), () => {
      profile.lang = profile.lang === 'ru' ? 'ua' : 'ru'; profile.langChosen = true; saveProfile();
      this.scene.restart();
    }, 0.75);
    void langBtn;

    new Button(this, W / 2, 900, t(TX.back), () => fadeTo(this, 'Menu', undefined, 300), 0.8);
    this.input.keyboard?.on('keydown-ESC', () => fadeTo(this, 'Menu', undefined, 300));
    Cursor.attach(this);
  }
}
