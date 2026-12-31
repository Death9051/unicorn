import Phaser from 'phaser';
import { Button, Cursor, txt, W, H, FONT_HAND, fadeTo, place } from '../ui';
import { t, ENDINGS, TROPHY_GOT, TX } from '../i18n';
import { Ending, Placed, Slot, profile, saveProfile, clearRun } from '../state';
import { UnicornView } from '../unicorn';
import { sfx, stopAllLoops, startDrone } from '../audio';
import { chimeraEat } from './Polyanka';

export class EndingScene extends Phaser.Scene {
  constructor() { super('Ending'); }

  create(data: { ending: Ending; placed: Partial<Record<Slot, Placed>> }): void {
    stopAllLoops();
    const e = data.ending;
    const isNew = !profile.trophies[e];
    profile.trophies[e] = true;
    profile.polyanka = { ending: e, placed: data.placed };
    profile.unicornLeft = false;
    if (profile.authorStage === 0) profile.authorStage = 1;
    saveProfile();
    clearRun();

    this.cameras.main.fadeIn(1500);
    startDrone(e === 'soulless' ? 1 : 6);
    let u: UnicornView;
    if (e === 'soulless') {
      place(this, 'ending_soulless');
      u = new UnicornView(this, 265, 190, data.placed, 0.56, true);
    } else if (e === 'chimera') {
      // сцена полянки «Химеры» крупнее: верхний левый угол кадра (150, 96), масштаб 1,15
      const k = 1.15, root = this.add.container(-150 * k, -96 * k).setScale(k);
      root.add(place(this, 'glade_hands'));
      const hand = place(this, 'hand_01'); root.add(hand);
      u = new UnicornView(this, -100, -60, data.placed, 1, false); root.add(u);
      root.add(place(this, 'glade_hands_front'));
      u.life = 1;
      chimeraEat(this, u, hand);
    } else {
      place(this, 'ending_unicorn_back');
      u = new UnicornView(this, W - 214, 60, data.placed, 1, false);
      u.scaleX = -1; u.life = 0.7;
      place(this, 'ending_unicorn_front');
    }
    const upd = () => u.tick(this.time.now);
    this.events.on('update', upd);
    this.events.once('shutdown', () => this.events.off('update', upd));

    const band = this.add.rectangle(0, H - 250, W, 250, 0x000000, 0.55).setOrigin(0);
    const title = txt(this, W / 2, H - 200, t(ENDINGS[e].title), 80, '#ffffff', { fontFamily: FONT_HAND }).setOrigin(0.5).setStroke('#1e1a1d', 8);
    const line = txt(this, W / 2, H - 110, t(ENDINGS[e].text), 40, '#ffffff', { fontFamily: FONT_HAND }).setOrigin(0.5);
    [band, title, line].forEach(o => o.setAlpha(0));
    this.tweens.add({ targets: [band, title, line], alpha: 1, delay: 1500, duration: 1200 });

    this.time.delayedCall(3500, () => {
      if (isNew) {
        const plate = this.add.image(W / 2, 120, 'trophy_banner').setAlpha(0);
        const pt = txt(this, W / 2 + 30, 116, t(TROPHY_GOT), 34, '#1e1a1d', { fontFamily: FONT_HAND }).setOrigin(0.5).setAlpha(0);
        const fig = this.add.image(W / 2 - 232, 120, 'trophy_' + e).setScale(0.62).setAlpha(0); // фигурка в кружке плашки
        this.tweens.add({ targets: [plate, pt, fig], alpha: 1, duration: 600 });
        sfx.pick();
      }
      new Button(this, W - 230, H - 140, t(TX.toMenu), () => fadeTo(this, 'Menu', undefined, 800), 0.65);
    });
    if (e !== 'soulless') this.time.addEvent({ delay: 1400, loop: true, callback: () => sfx.heartbeat() });
    Cursor.attach(this);
  }
}
