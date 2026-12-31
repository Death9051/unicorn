// Общие элементы интерфейса на нарисованной графике.
import Phaser from 'phaser';
import { sfx } from './audio';
import { box } from './art';

export const W = 1920, H = 1080;
export const FONT_PRINT = '"Segoe UI", "Trebuchet MS", Arial, sans-serif';
export const FONT_HAND = '"Segoe Print", "Comic Sans MS", "Caveat", cursive';

export function txt(scene: Phaser.Scene, x: number, y: number, s: string, size = 32, color = '#1e1a1d', opt: Partial<Phaser.Types.GameObjects.Text.TextStyle> = {}): Phaser.GameObjects.Text {
  return scene.add.text(x, y, s, { fontFamily: FONT_PRINT, fontSize: size + 'px', color, align: 'center', ...opt });
}

/** Картинка слоя в своём месте холста 1920×1080. */
export function place(scene: Phaser.Scene, key: string, dx = 0, dy = 0): Phaser.GameObjects.Image {
  const b = box(key);
  return scene.add.image(b.x + dx, b.y + dy, key).setOrigin(0);
}

/** Кнопка: 3 кадра «дрожащей» белой линии; при наведении — серые кадры, сдвинутые на 8 px. Текст дрожит в такт. */
export class Button extends Phaser.GameObjects.Container {
  private img: Phaser.GameObjects.Image;
  private label: Phaser.GameObjects.Text;
  private frame = 0; private hover = false; private enabled = true;
  private timer: Phaser.Time.TimerEvent;
  constructor(scene: Phaser.Scene, x: number, y: number, text: string, onClick: () => void, scale = 1) {
    super(scene, x, y);
    this.img = scene.add.image(0, 0, 'button_idle_01');
    this.label = txt(scene, 0, 0, text, 40, '#ffffff', { fontFamily: FONT_HAND }).setOrigin(0.5);
    this.add([this.img, this.label]);
    this.setScale(scale);
    this.setSize(430, 120);
    this.setInteractive();
    this.on('pointerover', () => { if (!this.enabled) return; this.hover = true; this.redraw(); sfx.hover(); Cursor.set('hand'); });
    this.on('pointerout', () => { this.hover = false; this.redraw(); Cursor.set('normal'); });
    this.on('pointerup', () => { if (!this.enabled) return; sfx.click(); Cursor.set('normal'); onClick(); });
    this.timer = scene.time.addEvent({ delay: 125, loop: true, callback: () => { this.frame = (this.frame + 1) % 3; this.redraw(); } });
    this.once('destroy', () => this.timer.remove());
    scene.add.existing(this);
    this.redraw();
  }
  private redraw(): void {
    const n = '0' + (this.frame + 1);
    this.img.setTexture((this.hover ? 'button_hover_' : 'button_idle_') + n);
    const sh = this.hover ? [8, -8] : [0, 0];
    const off = [[0, 0], [1, -1], [-1, 1]][this.frame];
    this.img.setPosition(sh[0], sh[1]);
    this.label.setPosition(sh[0] + off[0], sh[1] + off[1]).setColor(this.hover ? '#a8a8a8' : '#ffffff');
  }
  setEnabled(on: boolean): this { this.enabled = on; this.setAlpha(on ? 1 : 0.4); return this; }
}

export class Slider extends Phaser.GameObjects.Container {
  constructor(scene: Phaser.Scene, x: number, y: number, value: number, onChange: (v: number) => void) {
    super(scene, x, y);
    const track = scene.add.image(0, 0, 'slider_track');
    const half = track.width / 2 - 20;
    const knob = scene.add.image(-half + value * half * 2, 0, 'slider_knob').setInteractive({ draggable: true });
    this.add([track, knob]);
    scene.input.setDraggable(knob);
    knob.on('drag', (_p: Phaser.Input.Pointer, dx: number) => { const nx = Phaser.Math.Clamp(dx, -half, half); knob.x = nx; onChange((nx + half) / (half * 2)); });
    knob.on('pointerover', () => Cursor.set('hand')); knob.on('pointerout', () => Cursor.set('normal'));
    scene.add.existing(this);
  }
}

export class Toggle extends Phaser.GameObjects.Image {
  value: boolean;
  constructor(scene: Phaser.Scene, x: number, y: number, value: boolean, onChange: (v: boolean, t: Toggle) => void) {
    super(scene, x, y, value ? 'toggle_on' : 'toggle_off');
    this.value = value;
    this.setInteractive();
    this.on('pointerup', () => { this.value = !this.value; this.setTexture(this.value ? 'toggle_on' : 'toggle_off'); sfx.click(); onChange(this.value, this); });
    this.on('pointerover', () => Cursor.set('hand')); this.on('pointerout', () => Cursor.set('normal'));
    scene.add.existing(this);
  }
}

type CursorKind = 'normal' | 'hand' | 'hold' | 'turn';
const CUR: Record<CursorKind, { key: string; pivot: string }> = {
  normal: { key: 'cursor_default', pivot: 'pivot_cursor_default' },
  hand: { key: 'cursor_hand', pivot: 'pivot_cursor_hand' },
  hold: { key: 'cursor_grab', pivot: 'pivot_cursor_grab' },
  turn: { key: 'cursor_turn', pivot: 'pivot_cursor_turn' },
};

/** Нарисованный курсор с точкой клика из файла. Дрожит, если отдана рука. */
export const Cursor = {
  img: null as Phaser.GameObjects.Image | null,
  kind: 'normal' as CursorKind,
  shake: 0,
  attach(scene: Phaser.Scene): void {
    scene.input.setDefaultCursor('none');
    this.img = scene.add.image(0, 0, 'cursor_default').setDepth(100000).setScrollFactor(0);
    this.set(this.kind === 'turn' ? 'normal' : this.kind);
    const fn = () => {
      const p = scene.input.activePointer; if (!this.img) return;
      const j = this.shake ? (Math.random() - 0.5) * this.shake : 0;
      this.img.setPosition(p.x + j, p.y + j * 0.7);
    };
    scene.events.on('update', fn);
    scene.events.once('shutdown', () => { scene.events.off('update', fn); this.img = null; });
  },
  set(kind: CursorKind, flip = false): void {
    this.kind = kind;
    if (!this.img) return;
    const c = CUR[kind], b = box(c.key), p = box(c.pivot);
    let ox = (p.cx - b.x) / b.w; const oy = (p.cy - b.y) / b.h;
    if (flip) ox = 1 - ox;
    this.img.setTexture(c.key).setFlipX(flip).setOrigin(ox, oy);
  },
};

/** Подсказка при наведении: края + растянутая середина. */
export class Tooltip extends Phaser.GameObjects.Container {
  private l: Phaser.GameObjects.Image; private m: Phaser.GameObjects.Image; private r: Phaser.GameObjects.Image; private t: Phaser.GameObjects.Text;
  constructor(scene: Phaser.Scene) {
    super(scene, 0, 0);
    this.l = scene.add.image(0, 0, 'tooltip_left').setOrigin(0, 0.5);
    this.m = scene.add.image(0, 0, 'tooltip_mid').setOrigin(0, 0.5);
    this.r = scene.add.image(0, 0, 'tooltip_right').setOrigin(0, 0.5);
    this.t = txt(scene, 0, 0, '', 26, '#1e1a1d', { fontFamily: FONT_HAND }).setOrigin(0, 0.5);
    this.add([this.l, this.m, this.r, this.t]);
    this.setScrollFactor(0).setDepth(3500).setVisible(false);
    scene.add.existing(this);
  }
  show(s: string): void {
    this.t.setText(s);
    const lw = this.l.width, w = Math.max(40, this.t.width + 10);
    this.m.setPosition(lw, 0).setDisplaySize(w, this.m.height);
    this.r.setPosition(lw + w, 0);
    this.t.setPosition(lw + 5, -2);
    this.setVisible(true);
  }
  hide(): void { this.setVisible(false); }
}

/** Затемнение во весь экран (для оверлеев и переходов). */
export function dim(scene: Phaser.Scene, alpha = 0.7, depth = 5000): Phaser.GameObjects.Rectangle {
  return scene.add.rectangle(0, 0, W, H, 0x000000, alpha).setOrigin(0).setScrollFactor(0).setDepth(depth).setInteractive();
}

export function fadeTo(scene: Phaser.Scene, key: string, data?: object, ms = 600): void {
  scene.cameras.main.fadeOut(ms, 0, 0, 0);
  scene.cameras.main.once('camerafadeoutcomplete', () => scene.scene.start(key, data));
}
