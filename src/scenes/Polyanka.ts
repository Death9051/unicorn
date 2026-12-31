import Phaser from 'phaser';
import { Button, Cursor, txt, W, FONT_HAND, fadeTo, place } from '../ui';
import { t, TX, POLY } from '../i18n';
import { profile, saveProfileAsync, native, isElectron, Placed, Slot } from '../state';
import { UnicornView } from '../unicorn';
import { sfx, stopAllLoops, startDrone } from '../audio';
import { COL, SYMBOL_POLY, box } from '../art';

/** Химера ест руку: укус, жевание, рука становится обрубком; потом вырастает новая. */
export function chimeraEat(scene: Phaser.Scene, u: UnicornView, hand: Phaser.GameObjects.Image): void {
  const frames = ['hand_01', 'hand_02', 'hand_03', 'hand_04'];
  let stage = 0;
  const bite = () => {
    scene.tweens.add({ targets: u, headTurn: -10, duration: 500, ease: 'Sine.easeIn' });
    scene.time.delayedCall(450, () => u.setMouth('mouth_bite_01'));
    scene.time.delayedCall(650, () => {
      u.setMouth('mouth_bite_02'); sfx.crunch(); stage++; hand.setTexture(frames[Math.min(stage, 3)]);
      const b = box(frames[Math.min(stage, 3)]); hand.setPosition(b.x, b.y);
    });
    for (let i = 0; i < 4; i++) scene.time.delayedCall(900 + i * 220, () => u.setMouth(i % 2 ? 'mouth_chew_02' : 'mouth_chew_01'));
    scene.time.delayedCall(1800, () => { u.setMouth(null); scene.tweens.add({ targets: u, headTurn: 0, duration: 700 }); });
    scene.time.delayedCall(stage >= 2 ? 5200 : 3000, () => {
      if (stage >= 3) { stage = 0; hand.setTexture('hand_01'); const b = box('hand_01'); hand.setPosition(b.x, b.y); }
      bite();
    });
  };
  scene.time.delayedCall(1500, bite);
}

export function unicornOnGlade(scene: Phaser.Scene, placed: Partial<Record<Slot, Placed>>, parent?: Phaser.GameObjects.Container): UnicornView {
  const u = new UnicornView(scene, -100, -60, placed, 1, false);
  if (parent) parent.add(u);
  return u;
}

export class PolyankaScene extends Phaser.Scene {
  constructor() { super('Polyanka'); }

  create(): void {
    stopAllLoops();
    this.cameras.main.fadeIn(600);
    const pol = profile.polyanka;
    const present = !!pol && !profile.unicornLeft;
    const chimera = present && pol!.ending === 'chimera';

    place(this, chimera ? 'glade_hands' : 'glade_grass');
    startDrone(chimera ? 7 : 1);

    let u: UnicornView | null = null;
    let hand: Phaser.GameObjects.Image | null = null;
    if (present) {
      if (chimera) hand = place(this, 'hand_01');
      u = unicornOnGlade(this, pol!.placed);
      u.life = pol!.ending === 'soulless' ? 0 : 1;
      // символ для «Автора» — на боку единорога, в цвет шерсти
      const sym = this.add.image(0, 0, SYMBOL_POLY).setScale(0.22).setTint(0xd9cbb0).setAlpha(0.9);
      u.bodyGroup.add(sym); sym.setPosition(1420 - 1600, 520 - 1030);
    } else {
      // табличка; символ — на табличке (в цвет дерева) или в траве (в цвет травы)
      const left = profile.unicornLeft;
      const sb = box('glade_sign');
      place(this, 'glade_sign');
      txt(this, sb.cx, sb.y + 95, t(left ? POLY.left : POLY.empty), 46, '#1e1a1d', { fontFamily: FONT_HAND }).setOrigin(0.5);
      if (left) this.add.image(sb.x + sb.w - 70, sb.y + 50, SYMBOL_POLY).setScale(0.18).setTint(0x6b4a2a);
      else this.add.image(1500, 930, SYMBOL_POLY).setScale(0.22).setTint(0x4f8a3a);
    }
    place(this, chimera ? 'glade_hands_front' : 'glade_grass_front');

    const back = new Button(this, 190, 80, t(TX.back), () => fadeTo(this, 'Menu', undefined, 400), 0.6);
    this.input.keyboard?.on('keydown-ESC', () => fadeTo(this, 'Menu', undefined, 400));

    if (u) {
      const uu = u;
      let follow = true;
      const upd = () => {
        if (pol!.ending === 'soulless') return; // просто стоит
        const p = this.input.activePointer;
        if (follow && pol!.ending === 'unicorn') uu.headTurn = Phaser.Math.Linear(uu.headTurn, Phaser.Math.Clamp((p.y - 400) / 60, -6, 8), 0.05);
        if (pol!.ending === 'chimera' && Math.random() < 0.01) { uu.x += (Math.random() - 0.5) * 14; this.time.delayedCall(60, () => { uu.x = -100; }); }
        uu.tick(this.time.now, { x: p.x - uu.x, y: p.y - uu.y });
      };
      this.events.on('update', upd);
      this.events.once('shutdown', () => this.events.off('update', upd));
      if (chimera && hand) chimeraEat(this, uu, hand);
      if (pol!.ending === 'unicorn') this.leave(uu, back, () => { follow = false; });
    }
    Cursor.attach(this);
  }

  /** «Единорог»: смотрит на игрока, встаёт на задние ноги, тянется к углу и закрывает игру. Единственный скример. */
  private leave(u: UnicornView, back: Button, stopFollow: () => void): void {
    const tl: [number, () => void][] = [
      [4500, () => { stopFollow(); back.disableInteractive(); sfx.thud(); this.tweens.add({ targets: u.bodyGroup, angle: 38, duration: 1500, ease: 'Back.easeOut' }); }],
      [6200, () => { sfx.thud(); this.tweens.add({ targets: u, x: u.x + 560, y: u.y - 220, scale: 1.25, duration: 1600, ease: 'Sine.easeIn' }); }],
      [7900, () => { this.cameras.main.shake(250, 0.01); sfx.scare(); void native.setFullscreen(false); }],
      [9200, async () => {
        profile.unicornLeft = true;
        await saveProfileAsync();
        if (isElectron) void native.quit(); else fadeTo(this, 'Menu', undefined, 600);
      }],
    ];
    for (const [ms, fn] of tl) this.time.delayedCall(ms, fn);
    void W; void COL;
  }
}
