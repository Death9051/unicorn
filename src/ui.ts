// Общие элементы интерфейса.
import Phaser from 'phaser';
import { sfx } from './audio';

export const W = 1920, H = 1080;
export const FONT_PRINT = '"Segoe UI", "Trebuchet MS", Arial, sans-serif';
export const FONT_HAND = '"Segoe Print", "Comic Sans MS", "Caveat", cursive';

export function txt(scene: Phaser.Scene, x: number, y: number, s: string, size = 32, color = '#1e1a1d', opt: Partial<Phaser.Types.GameObjects.Text.TextStyle> = {}): Phaser.GameObjects.Text {
  return scene.add.text(x, y, s, { fontFamily: FONT_PRINT, fontSize: size + 'px', color, align: 'center', ...opt });
}

/** Кнопка из 3 кадров «дрожащей» линии; текст накладывается кодом и дрожит в такт. */
export class Button extends Phaser.GameObjects.Container {
  private img: Phaser.GameObjects.Image;
  private label: Phaser.GameObjects.Text;
  private frame = 0; private hover = false; private enabled = true;
  private timer: Phaser.Time.TimerEvent;
  constructor(scene: Phaser.Scene, x: number, y: number, text: string, onClick: () => void, scale = 1) {
    super(scene, x, y);
    this.img = scene.add.image(0, 0, 'btn0');
    this.label = txt(scene, 0, 0, text, 38).setOrigin(0.5);
    this.add([this.img, this.label]);
    this.setScale(scale);
    this.setSize(420, 110);
    this.setInteractive({ useHandCursor: false });
    this.on('pointerover', () => { if (!this.enabled) return; this.hover = true; this.redraw(); sfx.hover(); Cursor.set('hand'); });
    this.on('pointerout', () => { this.hover = false; this.redraw(); Cursor.set('normal'); });
    this.on('pointerup', () => { if (!this.enabled) return; sfx.click(); Cursor.set('normal'); onClick(); });
    this.timer = scene.time.addEvent({ delay: 125, loop: true, callback: () => { this.frame = (this.frame + 1) % 3; this.redraw(); } });
    this.once('destroy', () => this.timer.remove());
    scene.add.existing(this);
  }
  private redraw(): void {
    this.img.setTexture((this.hover ? 'btnH' : 'btn') + this.frame);
    const off = [[0, 0], [1, -1], [-1, 1]][this.frame];
    this.label.setPosition(off[0], off[1]);
  }
  setEnabled(on: boolean): this { this.enabled = on; this.setAlpha(on ? 1 : 0.45); return this; }
  setText(s: string): this { this.label.setText(s); return this; }
}

export class Slider extends Phaser.GameObjects.Container {
  constructor(scene: Phaser.Scene, x: number, y: number, value: number, onChange: (v: number) => void) {
    super(scene, x, y);
    const track = scene.add.image(0, 0, 'sliderTrack');
    const knob = scene.add.image(-250 + value * 500, 0, 'sliderKnob').setInteractive({ draggable: true });
    this.add([track, knob]);
    scene.input.setDraggable(knob);
    knob.on('drag', (_p: Phaser.Input.Pointer, dx: number) => {
      const nx = Phaser.Math.Clamp(dx, -250, 250); knob.x = nx; onChange((nx + 250) / 500);
    });
    knob.on('pointerover', () => Cursor.set('hand')); knob.on('pointerout', () => Cursor.set('normal'));
    scene.add.existing(this);
  }
}

export class Toggle extends Phaser.GameObjects.Image {
  value: boolean;
  constructor(scene: Phaser.Scene, x: number, y: number, value: boolean, onChange: (v: boolean, t: Toggle) => void) {
    super(scene, x, y, value ? 'toggleOn' : 'toggleOff');
    this.value = value;
    this.setInteractive();
    this.on('pointerup', () => { this.value = !this.value; this.setTexture(this.value ? 'toggleOn' : 'toggleOff'); sfx.click(); onChange(this.value, this); });
    this.on('pointerover', () => Cursor.set('hand')); this.on('pointerout', () => Cursor.set('normal'));
    scene.add.existing(this);
  }
}

/** Собственный курсор: обычный, рука, «держу», поворот. Поддерживает дрожание (отданная рука). */
export const Cursor = {
  img: null as Phaser.GameObjects.Image | null,
  kind: 'normal' as 'normal' | 'hand' | 'hold' | 'turn',
  flip: false,
  shake: 0,
  attach(scene: Phaser.Scene): void {
    scene.input.setDefaultCursor('none');
    this.img = scene.add.image(0, 0, 'cur_normal').setOrigin(0.1, 0.06).setDepth(100000).setScrollFactor(0);
    this.set(this.kind === 'turn' ? 'normal' : this.kind);
    const fn = () => {
      const p = scene.input.activePointer; if (!this.img) return;
      const j = this.shake ? (Math.random() - 0.5) * this.shake : 0;
      this.img.setPosition(p.x + j, p.y + j * 0.7);
    };
    scene.events.on('update', fn);
    scene.events.once('shutdown', () => { scene.events.off('update', fn); this.img = null; });
  },
  set(kind: 'normal' | 'hand' | 'hold' | 'turn', flip = false): void {
    this.kind = kind; this.flip = flip;
    if (!this.img) return;
    this.img.setTexture('cur_' + kind).setFlipX(flip);
    this.img.setOrigin(kind === 'turn' ? (flip ? 0.06 : 0.94) : 0.1, kind === 'turn' ? 0.5 : 0.06);
  },
};

/** Затемнение во весь экран (для оверлеев и переходов). */
export function dim(scene: Phaser.Scene, alpha = 0.7, depth = 5000): Phaser.GameObjects.Rectangle {
  return scene.add.rectangle(0, 0, W, H, 0x000000, alpha).setOrigin(0).setScrollFactor(0).setDepth(depth).setInteractive();
}

export function fadeTo(scene: Phaser.Scene, key: string, data?: object, ms = 600): void {
  scene.cameras.main.fadeOut(ms, 0, 0, 0);
  scene.cameras.main.once('camerafadeoutcomplete', () => scene.scene.start(key, data));
}
