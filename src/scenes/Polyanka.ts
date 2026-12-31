import Phaser from 'phaser';
import { Button, Cursor, txt, W, H, FONT_HAND, fadeTo } from '../ui';
import { t, TX, POLY } from '../i18n';
import { profile, saveProfileAsync, native, isElectron } from '../state';
import { UnicornView } from '../unicorn';
import { sfx, stopAllLoops, startDrone } from '../audio';
import { COL, SYMBOL_POLY } from '../art';

const GROUND = 930, S = 1.05;

export class PolyankaScene extends Phaser.Scene {
  constructor() { super('Polyanka'); }

  create(): void {
    stopAllLoops();
    this.cameras.main.fadeIn(600);
    const pol = profile.polyanka;
    const present = !!pol && !profile.unicornLeft;
    const hands = present && pol!.ending === 'unicorn';

    // Небо и земля
    const g = this.add.graphics();
    g.fillGradientStyle(0x2b3a52, 0x2b3a52, 0x5a6e9a, 0x5a6e9a, 1); g.fillRect(0, 0, W, GROUND - 120);
    g.fillStyle(hands ? 0x4a3a32 : COL.grassD, 1); g.fillRect(0, GROUND - 140, W, H);
    if (!hands) { for (let i = 0; i < 600; i++) { const x = Math.random() * W, y = GROUND - 130 + Math.random() * 260; g.lineStyle(3, Math.random() < 0.5 ? COL.grass : COL.grassD, 1); g.lineBetween(x, y, x + (Math.random() - 0.5) * 10, y - 14 - Math.random() * 18); } }
    startDrone(hands ? 7 : 1);

    // Поле рук (у «Единорога»)
    const biteHands: Phaser.GameObjects.Image[] = [];
    if (hands) {
      for (let i = 0; i < 90; i++) {
        const x = Math.random() * W, y = GROUND - 120 + Math.random() * 240;
        const h = this.add.image(x, y, 'hand_full').setOrigin(0.5, 1).setScale(0.55 + (y - GROUND + 120) / 600).setDepth(y).setAngle((Math.random() - 0.5) * 20);
        this.tweens.add({ targets: h, angle: h.angle + (Math.random() - 0.5) * 10, duration: 900 + Math.random() * 900, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
      }
    }

    let unicorn: UnicornView | null = null;
    if (present) {
      const ux = W / 2 - 330 * S, uy = GROUND - 548 * S;
      unicorn = new UnicornView(this, ux, uy, pol!.placed, S).setDepth(GROUND + 1);
      unicorn.life = pol!.ending === 'soulless' ? 0 : 1;
      // Символ для «Автора» — на боку единорога
      const sym = this.add.image(0, 0, 'sym_' + SYMBOL_POLY).setScale(0.35).setTint(COL.accent).setAlpha(0.85);
      unicorn.bodyGroup.add(sym); sym.setPosition(360 - 400, 330 - 545);
      if (hands) for (let i = 0; i < 3; i++) {
        const h = this.add.image(ux + (60 - i * 70) * S, GROUND + 10 + i * 18, 'hand_full').setOrigin(0.5, 1).setDepth(GROUND + 2 + i);
        biteHands.push(h);
      }
    } else {
      // Табличка: «Тут пока никого» или «Он ушёл»; символ — на табличке или в траве
      const left = profile.unicornLeft;
      this.add.image(W / 2, GROUND - 40, 'sign').setOrigin(0.5, 1);
      txt(this, W / 2, GROUND - 260, t(left ? POLY.left : POLY.empty), 48, '#1e1a1d', { fontFamily: FONT_HAND }).setOrigin(0.5);
      const sym = this.add.image(left ? W / 2 + 150 : W / 2 + 320, left ? GROUND - 300 : GROUND + 60, 'sym_' + SYMBOL_POLY).setScale(left ? 0.3 : 0.4).setTint(left ? COL.ink : COL.grassD);
      sym.setAlpha(left ? 0.8 : 0.9);
    }

    const back = new Button(this, 200, 90, t(TX.back), () => fadeTo(this, 'Menu', undefined, 400), 0.7);
    this.input.keyboard?.on('keydown-ESC', () => fadeTo(this, 'Menu', undefined, 400));

    if (unicorn) {
      const u = unicorn;
      let follow = true;
      const upd = () => {
        const p = this.input.activePointer;
        if (pol!.ending === 'soulless') return; // просто стоит
        if (follow) u.headTurn = Phaser.Math.Linear(u.headTurn, Phaser.Math.Clamp((p.y - 300) / 40, -10, 14), 0.05);
        if (pol!.ending === 'chimera' && Math.random() < 0.01) { u.x += (Math.random() - 0.5) * 16; this.time.delayedCall(60, () => { u.x = W / 2 - 330 * S; }); }
        u.tick(this.time.now, { x: (p.x - u.x) / S, y: (p.y - u.y) / S });
      };
      this.events.on('update', upd);
      this.events.once('shutdown', () => this.events.off('update', upd));
      if (pol!.ending === 'unicorn') this.leaveSequence(u, biteHands, back, () => { follow = false; });
    }
    Cursor.attach(this);
  }

  /** «Единорог»: три укуса, глядя на игрока, потом встаёт и закрывает игру. */
  private leaveSequence(u: UnicornView, hands: Phaser.GameObjects.Image[], back: Button, stopFollow: () => void): void {
    const tl: [number, () => void][] = [];
    let at = 5000;
    hands.forEach(h => {
      tl.push([at, () => { stopFollow(); this.tweens.add({ targets: u, headTurn: -42, duration: 600, ease: 'Sine.easeIn' }); }]);
      tl.push([at + 650, () => { sfx.crunch(); h.setTexture('hand_stump'); this.cameras.main.shake(120, 0.003); }]);
      tl.push([at + 900, () => this.tweens.add({ targets: u, headTurn: 12, duration: 900, ease: 'Sine.easeOut' })]);
      at += 2600;
    });
    tl.push([at, () => { back.disableInteractive(); this.tweens.add({ targets: u.bodyGroup, angle: 62, duration: 1600, ease: 'Back.easeOut' }); sfx.thud(); }]);
    tl.push([at + 2000, () => this.tweens.add({ targets: u, x: u.x + 520, y: u.y - 260, duration: 1800, ease: 'Sine.easeInOut' })]);
    tl.push([at + 3900, () => { void native.setFullscreen(false); }]);
    tl.push([at + 5200, async () => {
      profile.unicornLeft = true;
      await saveProfileAsync();
      if (isElectron) void native.quit();
      else fadeTo(this, 'Menu', undefined, 600);
    }]);
    for (const [ms, fn] of tl) this.time.delayedCall(ms, fn);
  }
}
