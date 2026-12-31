// Единорог из нарисованных слоёв (art/unicorn.pcraft, холст 1920×1080) и его «жизнь».
import Phaser from 'phaser';
import { box } from './art';
import { Placed, Slot, partKind } from './state';

/** Порядок слоёв снизу вверх — как в файле художника. */
const ORDER = ['stand', 'legs_player_back', 'legs_animal_back', 'legs_toy_back', 'tail_player', 'tail_animal', 'tail_toy',
  'heart_cavity', 'heart_player', 'heart_animal', 'heart_toy', 'body_toy', 'legs_player_front', 'legs_animal_front', 'legs_toy_front',
  'head_toy_ear_back', 'head_toy', 'head_toy_jaw', 'mane_player', 'mane_animal', 'mane_toy',
  'mouth_chew_02', 'mouth_chew_01', 'mouth_bite_02', 'mouth_bite_01', 'eyes_player', 'eyes_animal', 'eyes_toy',
  'horn_player', 'horn_animal', 'horn_toy'];
const HEAD_SLOTS: Slot[] = ['head', 'mane', 'eyes', 'horn'];
const MOUTH = ['mouth_bite_01', 'mouth_bite_02', 'mouth_chew_01', 'mouth_chew_02'];

export function layersOf(slot: Slot, part: string): string[] {
  const k = partKind(part);
  if (slot === 'body') return ['heart_cavity', 'body_toy'];
  if (slot === 'head') return ['head_toy_ear_back', 'head_toy', 'head_toy_jaw'];
  if (slot === 'legs') return [`legs_${k}_back`, `legs_${k}_front`];
  return [part];
}

/** Точка крепления слота (центр его рисунка) в холсте единорога. */
export function anchorOf(slot: Slot, part?: string): { x: number; y: number } {
  const ks = layersOf(slot, part ?? `${slot}_toy`).filter(k => k !== 'heart_cavity');
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  for (const k of ks) { const b = box(k); x0 = Math.min(x0, b.x); y0 = Math.min(y0, b.y); x1 = Math.max(x1, b.x + b.w); y1 = Math.max(y1, b.y + b.h); }
  return { x: (x0 + x1) / 2, y: (y0 + y1) / 2 };
}

const NECK = (() => { const b = box('pivot_neck'); return { x: b.cx, y: b.cy }; })();
export const HIND = { x: 1600, y: 1030 };

export class UnicornView extends Phaser.GameObjects.Container {
  bodyGroup: Phaser.GameObjects.Container;
  headGroup: Phaser.GameObjects.Container;
  layers: Partial<Record<Slot, Phaser.GameObjects.Image[]>> = {};
  mouth: Phaser.GameObjects.Image[] = [];
  phase: Record<string, number> = {};
  /** 0..1 — насколько сильно «живёт» (растёт с каждой деталью). */
  life = 0;
  headTurn = 0;

  constructor(scene: Phaser.Scene, x: number, y: number, placed: Partial<Record<Slot, Placed>>, scale = 1, stand = true) {
    super(scene, x, y);
    this.bodyGroup = scene.add.container(HIND.x, HIND.y);
    this.headGroup = scene.add.container(NECK.x - HIND.x, NECK.y - HIND.y);
    this.headGroup.setData('key', 'head_toy_ear_back');
    this.bodyGroup.add(this.headGroup);
    this.add(this.bodyGroup);
    if (stand) {
      const b = box('stand');
      const st = scene.add.image(b.x, b.y, 'stand').setOrigin(0);
      this.addAt(st, 0);
    }
    for (const [s, p] of Object.entries(placed) as [Slot, Placed][]) if (p) this.addLayer(s, p);
    this.setScale(scale);
    scene.add.existing(this);
  }

  private sortGroup(g: Phaser.GameObjects.Container): void {
    const key = (o: Phaser.GameObjects.GameObject) => ORDER.indexOf(o.getData('key') as string) - (o === this.headGroup ? 0.5 : 0);
    g.list.sort((a, b) => key(a) - key(b));
  }

  addLayer(slot: Slot, p: Placed): Phaser.GameObjects.Image[] {
    const inHead = HEAD_SLOTS.includes(slot);
    const g = inHead ? this.headGroup : this.bodyGroup;
    const ox = inHead ? NECK.x : HIND.x, oy = inHead ? NECK.y : HIND.y;
    const a = anchorOf(slot, p.part);
    const imgs: Phaser.GameObjects.Image[] = [];
    for (const k of layersOf(slot, p.part)) {
      const b = box(k);
      const img = this.scene.add.image(a.x - ox + p.dx, a.y - oy + p.dy, k)
        .setOrigin((a.x - b.x) / b.w, (a.y - b.y) / b.h).setAngle(p.rot);
      img.setData('key', k);
      img.setData('base', { x: img.x, y: img.y, rot: p.rot, kind: k === 'heart_cavity' ? 'toy' : partKind(p.part) });
      g.add(img); imgs.push(img);
    }
    this.layers[slot] = imgs;
    this.phase[slot] = Math.random() * Math.PI * 2;
    if (slot === 'head') {
      for (const k of MOUTH) {
        const b = box(k);
        const m = this.scene.add.image(a.x - ox + p.dx, a.y - oy + p.dy, k).setOrigin((a.x - b.x) / b.w, (a.y - b.y) / b.h).setAngle(p.rot).setVisible(false);
        m.setData('key', k); g.add(m); this.mouth.push(m);
      }
    }
    this.sortGroup(g);
    return imgs;
  }

  /** Пасть: null — закрыта, иначе кадр mouth_bite_01…mouth_chew_02. */
  setMouth(frame: string | null): void {
    const jaw = this.layers.head?.find(i => i.getData('key') === 'head_toy_jaw');
    for (const m of this.mouth) m.setVisible(m.getData('key') === frame);
    jaw?.setVisible(frame === null);
  }

  /** Точка крепления слота в мировых координатах (без кривизны). */
  anchorWorld(slot: Slot): Phaser.Math.Vector2 {
    const a = anchorOf(slot);
    const p = this.getWorldTransformMatrix().transformPoint(a.x, a.y);
    return new Phaser.Math.Vector2(p.x, p.y);
  }

  /** «Жизнь»: животные части шевелятся сами, части игрока тянутся к курсору, игрушки неподвижны. */
  tick(time: number, pointerLocal?: { x: number; y: number }): void {
    const L = this.life;
    for (const [slot, imgs] of Object.entries(this.layers) as [Slot, Phaser.GameObjects.Image[]][]) {
      for (const img of imgs) {
        const b = img.getData('base') as { x: number; y: number; rot: number; kind: string };
        const ph = this.phase[slot];
        if (b.kind === 'animal') {
          img.setAngle(b.rot + Math.sin(time / 260 + ph) * (0.6 + 2.4 * L));
          img.setPosition(b.x + Math.sin(time / 190 + ph) * (0.5 + 3 * L), b.y + Math.cos(time / 230 + ph) * (0.5 + 3 * L));
        } else if (b.kind === 'player' && pointerLocal) {
          const a = anchorOf(slot);
          const want = Phaser.Math.Clamp(Math.atan2(pointerLocal.y - a.y, pointerLocal.x - a.x) * 180 / Math.PI / 40, -3, 3) * (0.5 + L);
          img.setAngle(Phaser.Math.Linear(img.angle, b.rot + want, 0.05));
        }
      }
    }
    const br = Math.sin(time / 700) * 0.006 * (1 + 3 * L);
    this.bodyGroup.setScale(1 + br, 1 - br * 0.6);
    this.headGroup.setAngle(this.headTurn + Math.sin(time / 1100) * L * 2);
  }
}
