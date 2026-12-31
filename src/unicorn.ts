// Единорог из слоёв («бумажная кукла») и его «жизнь».
import Phaser from 'phaser';
import { ANCHOR, U_SIZE } from './art';
import { Placed, Slot, partKind } from './state';

/** Порядок слоёв снизу вверх. */
const LAYER_ORDER: Slot[] = ['tail', 'legs', 'body', 'heart', 'mane', 'head', 'eyes', 'horn'];
const HEAD_SLOTS: Slot[] = ['mane', 'head', 'eyes', 'horn'];
export const NECK = { x: 235, y: 290 };
export const HIND = { x: 400, y: 545 };

export class UnicornView extends Phaser.GameObjects.Container {
  layers: Partial<Record<Slot, Phaser.GameObjects.Image>> = {};
  headGroup: Phaser.GameObjects.Container;
  bodyGroup: Phaser.GameObjects.Container;
  phase: Record<string, number> = {};
  /** 0..1 — насколько сильно «живёт» (растёт с каждой деталью). */
  life = 0;
  headTurn = 0;

  constructor(scene: Phaser.Scene, x: number, y: number, placed: Partial<Record<Slot, Placed>>, scale = 1) {
    super(scene, x, y);
    // Тело — вокруг задних ног (для вставания), голова — вокруг шеи.
    this.bodyGroup = scene.add.container(HIND.x, HIND.y);
    this.headGroup = scene.add.container(NECK.x - HIND.x, NECK.y - HIND.y);
    this.add(this.bodyGroup);
    for (const s of LAYER_ORDER) {
      if (s === 'mane') this.bodyGroup.add(this.headGroup);
      const p = placed[s]; if (p) this.addLayer(s, p);
    }
    if (!this.headGroup.parentContainer) this.bodyGroup.add(this.headGroup);
    this.setScale(scale);
    this.setSize(U_SIZE, U_SIZE);
    scene.add.existing(this);
  }

  addLayer(slot: Slot, p: Placed): Phaser.GameObjects.Image {
    const a = ANCHOR[slot];
    const inHead = HEAD_SLOTS.includes(slot);
    const ox = inHead ? NECK.x : HIND.x, oy = inHead ? NECK.y : HIND.y;
    const img = this.scene.add.image(a.x - ox + p.dx, a.y - oy + p.dy, 'u_' + p.part)
      .setOrigin(a.x / U_SIZE, a.y / U_SIZE).setAngle(p.rot);
    img.setData('base', { x: img.x, y: img.y, rot: p.rot, kind: partKind(p.part) });
    this.layers[slot] = img;
    this.phase[slot] = Math.random() * Math.PI * 2;
    const group = inHead ? this.headGroup : this.bodyGroup;
    img.setData('slot', slot);
    group.add(img);
    const key = (o: Phaser.GameObjects.GameObject): number => o === this.headGroup ? LAYER_ORDER.indexOf('mane') - 0.5 : LAYER_ORDER.indexOf(o.getData('slot') as Slot);
    group.list.sort((x, y) => key(x) - key(y));
    return img;
  }

  /** Точка крепления слота в мировых координатах сцены (без кривизны). */
  anchorWorld(slot: Slot): Phaser.Math.Vector2 {
    const a = ANCHOR[slot];
    const m = this.getWorldTransformMatrix();
    const p = m.transformPoint(a.x, a.y);
    return new Phaser.Math.Vector2(p.x, p.y);
  }

  /** «Жизнь»: животные части шевелятся сами, части игрока тянутся к курсору, игрушки неподвижны. */
  tick(time: number, pointerLocal?: { x: number; y: number }): void {
    const L = this.life;
    for (const [slot, img] of Object.entries(this.layers) as [Slot, Phaser.GameObjects.Image][]) {
      const b = img.getData('base') as { x: number; y: number; rot: number; kind: string };
      const ph = this.phase[slot];
      if (b.kind === 'animal') {
        img.setAngle(b.rot + Math.sin(time / 260 + ph) * (1 + 3 * L));
        img.setPosition(b.x + Math.sin(time / 190 + ph) * (0.5 + 2 * L), b.y + Math.cos(time / 230 + ph) * (0.5 + 2 * L));
      } else if (b.kind === 'player' && pointerLocal) {
        const a = ANCHOR[slot];
        const dx = pointerLocal.x - a.x, dy = pointerLocal.y - a.y;
        const want = Phaser.Math.Clamp(Math.atan2(dy, dx) * 180 / Math.PI / 30, -4, 4) * (0.5 + L);
        img.setAngle(Phaser.Math.Linear(img.angle, b.rot + want, 0.05));
      } else {
        img.setAngle(b.rot); img.setPosition(b.x, b.y);
      }
    }
    // Общее искажение: дыхание всего тела.
    const br = Math.sin(time / 700) * 0.006 * (1 + 3 * L);
    this.bodyGroup.setScale(1 + br, 1 - br * 0.6);
    this.headGroup.setAngle(this.headTurn + Math.sin(time / 1100) * L * 2);
  }
}
