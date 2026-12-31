import Phaser from 'phaser';
import { Button, Cursor, txt, W, H, FONT_HAND, fadeTo } from '../ui';
import { t, ENDINGS, TROPHY_GOT, TX } from '../i18n';
import { Ending, Placed, Slot, profile, saveProfile, clearRun } from '../state';
import { UnicornView } from '../unicorn';
import { sfx, stopAllLoops, startDrone } from '../audio';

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
    const bg = e === 'soulless' ? 0x1f2a3a : e === 'chimera' ? 0x2a1d18 : 0x2a0d12;
    this.add.rectangle(0, 0, W, H, bg).setOrigin(0);
    startDrone(e === 'soulless' ? 1 : 6);

    const u = new UnicornView(this, W / 2 - 330 * 1.1 - 380, 160, data.placed, 1.1);
    u.life = e === 'soulless' ? 0 : e === 'chimera' ? 1 : 0.7;
    if (e === 'unicorn') u.headTurn = 12;
    const upd = () => {
      const p = this.input.activePointer;
      u.tick(this.time.now, { x: (p.x - u.x) / 1.1, y: (p.y - u.y) / 1.1 });
    };
    this.events.on('update', upd);
    this.events.once('shutdown', () => this.events.off('update', upd));

    const tx = W / 2 + 420;
    txt(this, tx, 260, t(ENDINGS[e].title), 96, '#f3e9d2', { fontFamily: FONT_HAND }).setOrigin(0.5).setStroke('#1e1a1d', 8);
    txt(this, tx, 420, t(ENDINGS[e].text), 36, '#f3e9d2', { fontFamily: FONT_HAND, wordWrap: { width: 760 }, lineSpacing: 10 }).setOrigin(0.5, 0);

    this.time.delayedCall(2500, () => {
      if (isNew) {
        const plate = this.add.image(tx, 780, 'trophyPlate').setAlpha(0);
        const pt = txt(this, tx + 40, 780, t(TROPHY_GOT), 34).setOrigin(0.5).setAlpha(0);
        const ic = this.add.image(tx - 230, 775, 'p_trophy_' + e).setAlpha(0);
        this.tweens.add({ targets: [plate, pt, ic], alpha: 1, duration: 600 });
        sfx.pick();
      }
      new Button(this, tx, 930, t(TX.toMenu), () => fadeTo(this, 'Menu', undefined, 800), 0.8);
    });
    if (e !== 'soulless') this.time.addEvent({ delay: 1400, loop: true, callback: () => sfx.heartbeat() });
    Cursor.attach(this);
  }
}
