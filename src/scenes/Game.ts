// Мастерская: панорама из нарисованных слоёв, предметы, экран сборки единорога.
import Phaser from 'phaser';
import { Button, Cursor, Tooltip, txt, W, H, FONT_HAND, dim, fadeTo, place } from '../ui';
import { t, TX, NAMES, SAY, STEPS, HINTS } from '../i18n';
import {
  run, startNewRun, saveRun, profile, saveProfile, Run, Slot, ORDER, STEP_SLOTS, KINDS,
  isPart, partSlot, computeEnding, AUTHOR_TIME, native, isElectron,
} from '../state';
import { UnicornView } from '../unicorn';
import { sfx, loop, stopLoop, stopAllLoops, startDrone } from '../audio';
import { ATLAS, ROOM_FILES, box, iconKey } from '../art';

const WORLD_W = 4480;
const DESK = { x: 2245 - 1310 * 0.46, y: 899 - 1004 * 0.46, s: 0.46 };   // единорог на столе
const BUILD = { x: -300, y: -168 };                                      // единорог на экране сборки
const TRAP_MS = 15000, MICRO_MS = 6000;
const ITEM_S = 0.3;                                                      // предметы в комнате
type Rect = [number, number, number, number];

export class GameScene extends Phaser.Scene {
  r!: Run;
  layers: Record<string, Phaser.GameObjects.Image> = {};
  extra: Record<string, Phaser.GameObjects.Image> = {};
  zones: Record<string, Phaser.GameObjects.Zone> = {};
  deskU!: UnicornView;
  buildU: UnicornView | null = null;
  build: Phaser.GameObjects.GameObject[] | null = null;
  tray!: Phaser.GameObjects.Container;
  trayIcons: { id: string; img: Phaser.GameObjects.Image }[] = [];
  msg!: Phaser.GameObjects.Text;
  tip!: Tooltip;
  dark!: Phaser.GameObjects.Rectangle;
  flash!: Phaser.GameObjects.Rectangle;
  overlay: Phaser.GameObjects.GameObject[] | null = null;
  overlayClose: (() => void) | null = null;
  paused = false;
  drag: { id: string; sx: number; sy: number; active: boolean; ghost?: Phaser.GameObjects.Image } | null = null;
  idleMs = 0; idleTarget = 40000;
  nextFlicker = 0; nextDrip = 0;
  finishing = false;
  keys!: Record<string, Phaser.Input.Keyboard.Key>;

  constructor() { super('Game'); }

  get f(): Record<string, boolean> { return this.r.flags; }

  create(): void {
    this.r = run ?? startNewRun();
    if (!this.r.code || this.r.code.length !== 3) this.r.code = [3, 7, 5];
    this.layers = {}; this.extra = {}; this.zones = {}; this.trayIcons = [];
    this.overlay = null; this.overlayClose = null; this.build = null; this.buildU = null;
    this.paused = false; this.drag = null; this.finishing = false;
    this.idleMs = 0; this.idleTarget = Phaser.Math.Between(30000, 50000);
    const cam = this.cameras.main;
    cam.setBounds(0, 0, WORLD_W, H); cam.scrollX = (WORLD_W - W) / 2; cam.fadeIn(500);

    this.buildRoom();
    this.deskU = new UnicornView(this, DESK.x, DESK.y, this.r.placed, DESK.s, this.r.boxOpened).setDepth(this.depthOf('desk_manual') + 0.5);
    this.buildZones();
    this.dark = this.add.rectangle(0, 0, WORLD_W, H, 0x05070b, 0).setOrigin(0).setDepth(900);
    this.flash = this.add.rectangle(0, 0, W, H, 0x000000, 0).setOrigin(0).setScrollFactor(0).setDepth(9500);
    this.buildUI();
    this.refresh();
    this.escalate();
    for (const s of this.r.cut) this.applyCut(s, false);

    if (!this.r.cut.includes('heart')) loop('heart', sfx.heartbeat, 1100);
    if (!this.f.clockEmpty) loop('tick', sfx.tick, 1000);
    if (!this.f.cageOpen) loop('chirp', () => { if (Math.random() < 0.3) sfx.chirp(); }, 4000);

    this.input.on('pointerdown', () => { this.idleMs = 0; });
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => this.onMove(p));
    this.input.on('pointerup', (p: Phaser.Input.Pointer) => this.onUp(p));
    const kb = this.input.keyboard!;
    this.keys = kb.addKeys('A,D,LEFT,RIGHT') as Record<string, Phaser.Input.Keyboard.Key>;
    kb.on('keydown-ESC', () => { this.idleMs = 0; if (this.overlayClose) this.overlayClose(); else if (this.build) this.closeBuild(); else this.pauseMenu(); });
    kb.on('keydown-I', () => { if (!this.overlay) this.openInstruction(); });
    this.events.once('shutdown', () => { stopAllLoops(); Cursor.shake = 0; });

    Cursor.attach(this);
    if (!this.r.letterSeen) this.time.delayedCall(700, () => { if (!this.overlay) this.openLetter(); });
  }

  // ================= комната =================
  private depthOf(key: string): number { const b = box(key); return 10 + ROOM_FILES.indexOf(b.file) * 100 + b.z; }

  private buildRoom(): void {
    for (const [k, a] of Object.entries(ATLAS)) {
      if (!ROOM_FILES.includes(a[0]) || k.startsWith('pivot')) continue;
      const b = box(k);
      this.layers[k] = this.add.image(b.x, b.y, k).setOrigin(0).setDepth(this.depthOf(k));
    }
    // Стрелки часов вращаются вокруг оси.
    const pc = box('pivot_clock');
    for (const k of ['clock_hour', 'clock_minute']) { const b = box(k), im = this.layers[k]; im.setOrigin((pc.cx - b.x) / b.w, (pc.cy - b.y) / b.h).setPosition(pc.cx, pc.cy); }
    // Предметы из items.pcraft, лежащие в комнате.
    const item = (key: string, x: number, y: number, depth: number, ang = 0, s = ITEM_S) => {
      this.extra[key] = this.add.image(x, y, 'item_' + key).setScale(s).setDepth(depth).setAngle(ang);
    };
    const arm = box('armchair'), tree = box('tree'), aq = box('aquarium'), food = box('fish_food');
    item('comb', arm.x + arm.w - 75, arm.y + 300, this.depthOf('cat') + 0.2, -20);
    item('yarn', tree.x + tree.w - 140, tree.y + tree.h - 10, this.depthOf('tree') + 0.2);
    item('net', aq.x + aq.w + 25, aq.y + aq.h - 120, this.depthOf('aquarium') - 0.5, 25);
    item('key', food.cx + 6, food.y + food.h - 12, this.depthOf('fish_food') - 0.2, 0, 0.18);
    // Цифры кода: снежинка — магнит, бант — бирка, лицо — манекен.
    const mg = box('magnet'), tag = box('box_tag');
    this.extra.digitMagnet = this.add.image(mg.cx, mg.cy + 4, 'digit_' + this.r.code[0]).setScale(0.55).setDepth(this.depthOf('magnet') + 0.1);
    this.extra.digitTag = this.add.image(tag.cx + 4, tag.cy + 4, 'digit_' + this.r.code[1]).setScale(0.8).setDepth(this.depthOf('box_tag') + 0.1).setAngle(-6);
  }

  /** Видимость слоёв по состоянию. */
  private refresh(): void {
    const f = this.f, L = this.layers, n = this.stepsPlaced();
    const vis = (k: string, on: boolean) => { L[k]?.setVisible(on); };
    vis('bg_over_uneasy', n >= 1); vis('bg_over_creepy', n >= 3);
    vis('tree_cut', !!f.branch); vis('tree_top', !f.treeTop); vis('goat_horn', !f.goatHorn);
    vis('cat', !f.catCombed); vis('cat_combed', !!f.catCombed);
    vis('box', !this.r.boxOpened); vis('box_open', this.r.boxOpened);
    vis('cage', !f.cageOpen); vis('cage_open', !!f.cageOpen); vis('canary', !f.cageOpen);
    vis('clock', !f.clockEmpty); vis('clock_empty', !!f.clockEmpty); vis('clock_hour', !f.clockEmpty); vis('clock_minute', !f.clockEmpty);
    vis('fish_02', !f.fish); vis('fish_02_blind', !!f.fish);
    vis('fridge', !f.fridgeOpen); vis('fridge_open', !!f.fridgeOpen); vis('magnet', !f.fridgeOpen);
    this.extra.digitMagnet.setVisible(!f.fridgeOpen);
    for (let i = 1; i <= 3; i++) vis('drawer_' + i, !!f['dresser' + i]);
    const mw = f.microDone && !f.legsTaken ? 'open' : this.r.microwaveAt && !f.microDone ? 'on' : 'idle';
    vis('microwave', mw === 'idle'); vis('microwave_on', mw === 'on'); vis('microwave_open', mw === 'open');
    for (let i = 1; i <= 9; i++) vis('mannequin_face_' + i, i === this.r.code[2]);
    vis('mannequin_scarf', !!f.manScarf && !f.manCombed); vis('mannequin_combed', !!f.manCombed);
    vis('scarf_hook', !f.scarf);
    vis('trap', !(f.ratCaught && !f.ratTaken)); vis('trap_rat', !!f.ratCaught && !f.ratTaken);
    for (const e of ['soulless', 'chimera', 'unicorn'] as const) vis('trophy_' + e, !!profile.trophies[e]);
    this.extra.comb.setVisible(!f.comb); this.extra.yarn.setVisible(!f.yarn); this.extra.net.setVisible(!f.net);
    this.extra.key.setVisible(!f.key);
    const food = box('fish_food'); L.fish_food.setX(f.foodLifted ? food.x - 46 : food.x);
    // табурет
    const st = box('stool'), s = L.stool;
    if (this.r.stoolAt === 'inv') s.setVisible(false);
    else {
      s.setVisible(true);
      if (this.r.stoolAt === 'room') s.setPosition(st.x, st.y).setDepth(this.depthOf('stool'));
      else if (this.r.stoolAt === 'tree') { const tr = box('tree'); s.setPosition(tr.x + 330, tr.y + tr.h - st.h + 40).setDepth(this.depthOf('tree') + 0.5); }
      else s.setPosition(box('goat').x + 40, 640).setDepth(this.depthOf('armchair') + 0.5);
    }
    const z = this.zones.stool;
    if (z) { z.setPosition(s.x, s.y); if (z.input) z.input.enabled = this.r.stoolAt !== 'inv'; }
  }

  private zoneRect(id: string): Rect {
    const b = (k: string): Rect => { const x = box(k); return [x.x, x.y, x.w, x.h]; };
    const e = (k: string): Rect => { const im = this.extra[k]; return [im.x - im.displayWidth / 2, im.y - im.displayHeight / 2, im.displayWidth, im.displayHeight]; };
    switch (id) {
      case 'treeTop': { const r = b('tree_top'); return [r[0] - 20, r[1] - 10, r[2] + 40, r[3] + 30]; }
      case 'goat': { const g = box('goat'), h = box('goat_horn'); return [g.x, Math.min(g.y, h.y), Math.max(g.x + g.w, h.x + h.w) - g.x, g.h + 10]; }
      case 'window': return [70, 70, 470, 560];
      case 'unicorn': return [DESK.x + 600 * DESK.s, DESK.y + 150 * DESK.s, 1200 * DESK.s, 900 * DESK.s];
      case 'trophies': { const a = box('trophy_soulless'), c = box('trophy_unicorn'); return [a.x, a.y, c.x + c.w - a.x, a.h]; }
      case 'comb': case 'yarn': case 'net': return e(id);
      case 'key': { const r = e('key'); return [r[0] - 10, r[1] - 10, r[2] + 20, r[3] + 20]; }
      case 'manual': return b('desk_manual');
      case 'scarf': return b('scarf_hook');
      case 'food': return b('fish_food');
      case 'dresser1': return b('drawer_1');
      case 'dresser2': return b('drawer_2');
      case 'dresser3': return b('drawer_3');
      default: return b(id);
    }
  }

  private buildZones(): void {
    const ids = ['cat', 'comb', 'goat', 'tree', 'treeTop', 'yarn', 'box', 'window', 'clock', 'aquarium', 'net', 'food', 'key', 'cage',
      'manual', 'unicorn', 'trophies', 'dresser1', 'dresser2', 'dresser3', 'fridge', 'microwave', 'mannequin', 'scarf', 'trap', 'door', 'stool'];
    for (const id of ids) {
      const r = this.zoneRect(id);
      const z = this.add.zone(r[0], r[1], r[2], r[3]).setOrigin(0).setInteractive();
      z.setDepth(1e6 / Math.max(1, r[2] * r[3]));
      z.on('pointerover', () => { if (!this.overlay && !this.build && !this.drag?.active) Cursor.set('hand'); });
      z.on('pointerout', () => { if (!this.drag?.active) Cursor.set('normal'); });
      z.on('pointerup', () => { if (!this.overlay && !this.build && !this.drag?.active && !this.paused) this.click(id); });
      this.zones[id] = z;
    }
  }

  private hotspotAt(x: number, y: number): string | null {
    let best: string | null = null, area = Infinity;
    for (const [id, z] of Object.entries(this.zones)) {
      if (!z.input?.enabled) continue;
      if (x >= z.x && x <= z.x + z.width && y >= z.y && y <= z.y + z.height) { const a = z.width * z.height; if (a < area) { area = a; best = id; } }
    }
    return best;
  }

  // ================= интерфейс =================
  private buildUI(): void {
    const tb = box('tray');
    this.tray = this.add.container(W / 2, H - tb.h / 2 - 12).setScrollFactor(0).setDepth(3000);
    this.tray.add(this.add.image(0, 0, 'tray').setScrollFactor(0).setInteractive());
    this.msg = txt(this, W / 2, H - 220, '', 36, '#f3e9d2', { fontFamily: FONT_HAND, wordWrap: { width: 1400 } }).setOrigin(0.5).setScrollFactor(0).setDepth(3001).setStroke('#1e1a1d', 8).setAlpha(0);
    this.tip = new Tooltip(this);
    // Инструкция в углу и стрелка «под стол» справа от лотка
    const ib = this.add.image(W - 80, 90, 'manual_cover').setScale(0.12).setScrollFactor(0).setDepth(3000).setInteractive();
    ib.on('pointerup', () => { if (!this.overlay) this.openInstruction(); });
    ib.on('pointerover', () => Cursor.set('hand')); ib.on('pointerout', () => Cursor.set('normal'));
    this.extra.insIcon = ib;
    const down = this.add.image(W - 95, H - 90, 'cursor_turn').setScale(1.6).setAngle(90).setScrollFactor(0).setDepth(3000).setInteractive();
    down.on('pointerup', () => { if (!this.overlay && !this.build) this.openDesk(); });
    down.on('pointerover', () => Cursor.set('hand')); down.on('pointerout', () => Cursor.set('normal'));
    this.refreshTray();
  }

  private refreshTray(): void {
    for (const i of this.trayIcons) i.img.destroy();
    this.trayIcons = [];
    const n = this.r.inventory.length, cell = Math.min(124, 1380 / Math.max(1, n));
    this.r.inventory.forEach((id, i) => {
      const img = this.add.image(-((n - 1) * cell) / 2 + i * cell, 0, iconKey(id)).setScrollFactor(0).setInteractive();
      img.setScale(Math.min((cell - 12) / img.width, 120 / img.height));
      img.on('pointerdown', (p: Phaser.Input.Pointer) => { if (this.overlay || this.paused) return; this.drag = { id, sx: p.x, sy: p.y, active: false }; });
      img.on('pointerover', () => { if (!this.drag?.active) { this.tip.show(t(NAMES[id])); Cursor.set('hand'); } });
      img.on('pointerout', () => { this.tip.hide(); if (!this.drag?.active) Cursor.set('normal'); });
      this.tray.add(img); this.trayIcons.push({ id, img });
    });
  }

  say(s: string): void {
    this.msg.setText(s).setAlpha(1);
    this.tweens.killTweensOf(this.msg);
    this.tweens.add({ targets: this.msg, alpha: 0, delay: 2600, duration: 700 });
  }
  private line(key: string, creepySilent = false): void { if (creepySilent && this.creepy()) return; this.say(t(SAY[key])); }

  // ================= ввод =================
  private onMove(p: Phaser.Input.Pointer): void {
    this.tip.setPosition(p.x + 26, p.y + 36);
    if (this.drag && !this.drag.active && Math.hypot(p.x - this.drag.sx, p.y - this.drag.sy) > 12) {
      this.drag.active = true; this.tip.hide();
      const g = this.add.image(p.x, p.y, iconKey(this.drag.id)).setScrollFactor(0).setDepth(9000).setAlpha(0.95);
      g.setScale(Math.min(130 / g.width, 130 / g.height));
      this.drag.ghost = g;
      Cursor.set('hold');
    }
  }

  private onUp(p: Phaser.Input.Pointer): void {
    const d = this.drag; if (!d) return;
    this.drag = null;
    if (!d.active) { this.itemClick(d.id); return; }
    const gx = d.ghost ? d.ghost.x : p.x, gy = d.ghost ? d.ghost.y : p.y;
    d.ghost?.destroy(); Cursor.set('normal');
    // на другой предмет в лотке — смастерить
    const other = this.trayIcons.find(o => o.id !== d.id && Math.abs(o.img.x + this.tray.x - gx) < 60 && Math.abs(this.tray.y - gy) < 80);
    if (other) { if (!this.combine(d.id, other.id)) { sfx.wrong(); this.say(t(TX.nothing)); } return; }
    if (gy > H - 175) return;
    if (this.build) { this.dropOnBuild(d.id, gx, gy); return; }
    if (this.overlay) return;
    const wp = this.cameras.main.getWorldPoint(gx, gy);
    const hid = this.hotspotAt(wp.x, wp.y);
    if (hid === 'unicorn' && (isPart(d.id) || d.id === 'knife')) { if (this.r.boxOpened) this.openBuild(); return; }
    if (!hid || !this.useItem(hid, d.id)) { sfx.wrong(); this.say(t(TX.nothing)); }
  }

  update(_time: number, delta: number): void {
    if (this.paused || this.finishing) return;
    const p = this.input.activePointer, cam = this.cameras.main;
    let pan = 0;
    if (!this.overlay && !this.build) {
      if (p.x < 90 && p.y < H - 190) pan = -1; else if (p.x > W - 90 && p.y < H - 190 && p.y > 160) pan = 1;
      if (this.keys.A.isDown || this.keys.LEFT.isDown) pan = -1;
      if (this.keys.D.isDown || this.keys.RIGHT.isDown) pan = 1;
    }
    if (pan) cam.scrollX = Phaser.Math.Clamp(cam.scrollX + pan * delta * 1.1, 0, WORLD_W - W);
    if (!this.drag?.active && !this.overlay && !this.build) {
      if (p.x < 90 && p.y < H - 190) Cursor.set('turn', true);
      else if (p.x > W - 90 && p.y < H - 190 && p.y > 160) Cursor.set('turn', false);
      else if (Cursor.kind === 'turn') Cursor.set('normal');
    }
    if (this.drag?.ghost) {
      const k = this.r.cut.includes('legs') ? 0.12 : 1;
      this.drag.ghost.x += (p.x - this.drag.ghost.x) * k; this.drag.ghost.y += (p.y - this.drag.ghost.y) * k;
    }
    const wp = cam.getWorldPoint(p.x, p.y);
    this.deskU.tick(this.time.now, { x: (wp.x - this.deskU.x) / DESK.s, y: (wp.y - this.deskU.y) / DESK.s });
    if (this.buildU) this.buildU.tick(this.time.now, { x: p.x - this.buildU.x, y: p.y - this.buildU.y });

    this.r.playMs += delta;
    this.timers();
    this.idleMs += delta;
    if (this.idleMs > this.idleTarget) { this.idleMs = 0; this.idleTarget = Phaser.Math.Between(30000, 50000); this.revealHint(); }
    this.ambient();
  }

  private timers(): void {
    const f = this.f;
    if (this.r.trapBaitedAt && !f.ratCaught && this.r.playMs - this.r.trapBaitedAt > TRAP_MS) {
      f.ratCaught = true; sfx.squeak(); this.time.delayedCall(300, () => sfx.thud()); this.refresh(); saveRun();
    }
    if (this.r.microwaveAt && !f.microDone && this.r.playMs - this.r.microwaveAt > MICRO_MS) {
      f.microDone = true; sfx.chirp(); this.refresh(); saveRun();
    }
  }

  private ambient(): void {
    const n = this.stepsPlaced(), now = this.time.now;
    if (profile.flicker && n >= 2 && now > this.nextFlicker) {
      this.nextFlicker = now + Phaser.Math.Between(12000, 30000 - n * 2500);
      sfx.buzz();
      this.tweens.add({ targets: this.dark, alpha: Math.min(0.9, this.dark.alpha + 0.5), duration: 60, yoyo: true, repeat: 2 });
    }
    if (this.r.cut.includes('mane') && now > this.nextDrip) {
      this.nextDrip = now + Phaser.Math.Between(6000, 12000);
      const d = this.add.image(Phaser.Math.Between(200, W - 200), -40, Math.random() < 0.5 ? 'blood_drip_01' : 'blood_drip_02').setOrigin(0.5, 0).setScrollFactor(0).setDepth(2600).setAlpha(0).setScale(0.6);
      sfx.drip();
      this.tweens.add({ targets: d, alpha: 0.9, y: 0, duration: 1200, yoyo: true, hold: 1500, onComplete: () => d.destroy() });
    }
  }

  // ================= предметы =================
  private give(id: string): void {
    this.r.inventory.push(id);
    if (isPart(id) && !this.r.obtained.includes(id)) this.r.obtained.push(id);
    sfx.pick(); this.refreshTray(); saveRun();
  }
  private has(id: string): boolean { return this.r.inventory.includes(id); }
  private remove(id: string): void { const i = this.r.inventory.indexOf(id); if (i >= 0) this.r.inventory.splice(i, 1); this.refreshTray(); }
  private creepy(): boolean { return this.stepsPlaced() >= 3; }
  private done(): void { this.refresh(); saveRun(); }

  private click(id: string): void {
    const f = this.f;
    switch (id) {
      case 'cat': this.say(t(this.creepy() ? SAY.catCreepy : f.catCombed ? SAY.catCombed : SAY.cat)); break;
      case 'comb': f.comb = true; this.give('comb'); this.done(); break;
      case 'goat': this.say(t(f.goatHorn ? SAY.goatDone : this.r.stoolAt !== 'goat' ? SAY.goatHigh : SAY.goatScrew)); break;
      case 'treeTop':
        if (f.treeTop) break;
        if (this.r.stoolAt !== 'tree') { this.line('treeTopHigh'); break; }
        f.treeTop = true; this.give('horn_toy'); this.done(); break;
      case 'tree': if (!f.branch) { f.branch = true; sfx.crunch(); this.give('branch'); this.line('branch'); this.done(); } break;
      case 'yarn': f.yarn = true; this.give('yarn'); this.line('yarn'); this.done(); break;
      case 'box':
        if (!this.r.boxOpened) { this.r.boxOpened = true; this.give('body_toy'); this.give('head_toy'); this.say(t(SAY.boxOpen)); this.rebuildDeskUnicorn(); this.done(); }
        else this.say(t(SAY.boxOpen));
        break;
      case 'window': this.line('window', true); break;
      case 'clock': this.openClock(); break;
      case 'aquarium': if (!this.creepy()) this.say(t(f.fish ? SAY.aquariumBlind : SAY.aquarium)); break;
      case 'net': f.net = true; this.give('net'); this.done(); break;
      case 'food': f.foodLifted = !f.foodLifted; sfx.click(); this.done(); break;
      case 'key': if (f.foodLifted && !f.key) { f.key = true; this.give('key'); this.done(); } else this.click('food'); break;
      case 'cage': this.say(t(f.cageOpen ? SAY.cageEmpty : SAY.cageLocked)); break;
      case 'manual': this.openInstruction(); break;
      case 'unicorn': if (this.r.boxOpened) this.openBuild(); break;
      case 'dresser1':
        f.dresser1 = !f.dresser1; sfx.thud();
        if (f.dresser1 && !f.sewing) { f.sewing = true; this.give('eyes_toy'); this.give('needles'); }
        this.done(); break;
      case 'dresser2': case 'dresser3': f[id] = !f[id]; sfx.thud(); this.done(); break;
      case 'fridge':
        if (!f.fridgeOpen) { f.fridgeOpen = true; sfx.thud(); }
        else if (!f.fridgeTaken) { f.fridgeTaken = true; this.give('cheese'); this.give('feet_raw'); }
        else f.fridgeOpen = false;
        this.done(); break;
      case 'microwave':
        if (f.microDone && !f.legsTaken) { f.legsTaken = true; this.give('legs_animal'); this.done(); }
        else if (!this.r.microwaveAt) this.line('microwave');
        break;
      case 'mannequin': this.line('mannequin', true); break;
      case 'scarf': if (!f.scarf) { f.scarf = true; this.give('scarf'); this.done(); } break;
      case 'trap': if (f.ratCaught && !f.ratTaken) { f.ratTaken = true; this.give('tail_animal'); this.done(); } break;
      case 'stool': this.r.stoolAt = 'inv'; this.give('stool'); this.done(); break;
      case 'door': this.line('door', true); break;
    }
  }

  /** Применить предмет из лотка к месту в комнате. */
  private useItem(hid: string, item: string): boolean {
    const f = this.f;
    if (item === 'stool' && ['tree', 'treeTop', 'yarn', 'goat', 'cat', 'comb'].includes(hid)) {
      this.remove('stool'); this.r.stoolAt = ['goat', 'cat', 'comb'].includes(hid) ? 'goat' : 'tree';
      sfx.thud(); this.done(); return true;
    }
    if (item === 'comb' && hid === 'cat' && !f.catCombed) { f.catCombed = true; this.give('mane_animal'); this.say(t(SAY.catCombed)); this.done(); return true; }
    if (item === 'scarf' && hid === 'mannequin' && !f.manScarf) { f.manScarf = true; this.remove('scarf'); sfx.pick(); this.done(); return true; }
    if (item === 'comb' && hid === 'mannequin' && f.manScarf && !f.manCombed) { f.manCombed = true; this.give('mane_toy'); this.done(); return true; }
    if (item === 'screwdriver' && hid === 'goat' && !f.goatHorn) {
      if (this.r.stoolAt !== 'goat') { this.say(t(SAY.goatHigh)); return true; }
      f.goatHorn = true; sfx.crunch(); this.give('horn_animal'); this.done(); return true;
    }
    if (item === 'net' && hid === 'aquarium' && !f.fish) { f.fish = true; this.give('eyes_animal'); this.done(); return true; }
    if (item === 'key' && hid === 'cage' && !f.cageOpen) { f.cageOpen = true; this.remove('key'); stopLoop('chirp'); this.give('heart_animal'); this.done(); return true; }
    if (item === 'cheese' && hid === 'trap' && !this.r.trapBaitedAt) { this.remove('cheese'); this.r.trapBaitedAt = this.r.playMs; sfx.pick(); this.done(); return true; }
    if (item === 'feet_raw' && hid === 'microwave' && !this.r.microwaveAt) { this.remove('feet_raw'); this.r.microwaveAt = this.r.playMs; sfx.buzz(); this.done(); return true; }
    if (item === 'screwdriver' && hid === 'clock') { this.openClock(); return true; }
    return false;
  }

  /** Смастерить из двух предметов в лотке. */
  private combine(a: string, b: string): boolean {
    const pair = (x: string, y: string) => (a === x && b === y) || (a === y && b === x);
    if (pair('needles', 'yarn')) { this.remove('needles'); this.remove('yarn'); this.openKnit(); return true; }
    if (pair('chisel', 'branch')) { this.remove('branch'); this.openCarve(); return true; }
    return false;
  }

  private itemClick(id: string): void { this.tip.show(t(NAMES[id])); this.time.delayedCall(1200, () => this.tip.hide()); }

  // ================= сборка =================
  placedCount(): number { return ORDER.filter(s => this.r.placed[s]).length; }
  stepsPlaced(): number { return STEP_SLOTS.filter(s => this.r.placed[s]).length; }
  nextSlot(): Slot | null { return ORDER.find(s => !this.r.placed[s]) ?? null; }

  private rebuildDeskUnicorn(): void {
    const d = this.deskU.depth; this.deskU.destroy();
    this.deskU = new UnicornView(this, DESK.x, DESK.y, this.r.placed, DESK.s, this.r.boxOpened).setDepth(d);
    this.escalate();
  }

  openBuild(): void {
    if (this.build) return;
    this.tip.hide();
    const bg = this.add.image(0, 0, 'build_bg').setOrigin(0).setScrollFactor(0).setDepth(2800).setInteractive();
    const u = new UnicornView(this, BUILD.x, BUILD.y, this.r.placed, 1, true);
    u.setScrollFactor(0).setDepth(2801); u.life = this.deskU.life; u.headTurn = this.deskU.headTurn;
    const c = this.add.image(W - 240, 100, 'button_close').setScrollFactor(0).setDepth(2802).setInteractive();
    c.on('pointerup', () => this.closeBuild()); c.on('pointerover', () => Cursor.set('hand')); c.on('pointerout', () => Cursor.set('normal'));
    this.build = [bg, u, c]; this.buildU = u;
  }
  private closeBuild(): void { for (const o of this.build ?? []) o.destroy(); this.build = null; this.buildU = null; Cursor.set('normal'); }

  private dropOnBuild(id: string, gx: number, gy: number): void {
    const u = this.buildU!;
    const need = this.nextSlot();
    if (id === 'knife') {
      if (!need || !STEP_SLOTS.includes(need)) { sfx.wrong(); this.say(t(TX.notByOrder)); return; }
      this.cutAndPlace(need, gx, gy); return;
    }
    if (!isPart(id)) { sfx.wrong(); this.say(t(TX.nothing)); return; }
    const slot = partSlot(id);
    if (slot !== need) { sfx.wrong(); this.say(t(TX.notByOrder)); return; }
    this.attach(slot, id, gx, gy, u.anchorWorld(slot));
  }

  /** Поставить деталь: точность установки — «крепи ровно». */
  private attach(slot: Slot, part: string, gx: number, gy: number, a: Phaser.Math.Vector2): boolean {
    const d = Phaser.Math.Distance.Between(gx, gy, a.x, a.y);
    if (d > 170) { sfx.wrong(); this.say(t(TX.tooFar)); return false; }
    let dx = 0, dy = 0, rot = 0;
    if (d > 12) {
      const k = Phaser.Math.Clamp((d - 12) / 158, 0, 1);
      dx = (gx - a.x) / d * 30 * k; dy = (gy - a.y) / d * 30 * k; rot = Math.sign(gx - a.x || 1) * 12 * k;
    }
    this.r.placed[slot] = { part, dx, dy, rot };
    if (this.has(part)) this.remove(part);
    if (!this.r.obtained.includes(part)) this.r.obtained.push(part);
    const imgs = this.buildU?.addLayer(slot, this.r.placed[slot]!) ?? [];
    for (const img of imgs) { img.setScale(1.12); this.tweens.add({ targets: img, scale: 1, duration: 250, ease: 'Back.easeOut' }); }
    this.deskU.addLayer(slot, this.r.placed[slot]!);
    sfx.attach(); this.say(t(d > 12 ? TX.attachedCrooked : TX.attached));
    this.idleMs = 0;
    saveRun();
    this.escalate();
    this.refresh();
    if (!this.nextSlot()) this.finish();
    return true;
  }

  /** Ритуальный нож на место на единороге: экран темнеет, часть Софии прирастает. */
  private cutAndPlace(slot: Slot, gx: number, gy: number): void {
    const a = this.buildU!.anchorWorld(slot);
    if (Phaser.Math.Distance.Between(gx, gy, a.x, a.y) > 170) { sfx.wrong(); this.say(t(TX.tooFar)); return; }
    this.paused = true; this.flash.setAlpha(1); sfx.cut(); this.cameras.main.shake(400, 0.006);
    this.time.delayedCall(1800, () => {
      this.r.cut.push(slot);
      this.applyCut(slot, true);
      this.attach(slot, `${slot}_player`, gx, gy, a);
      this.tweens.add({ targets: this.flash, alpha: 0, duration: 900 });
      this.paused = false;
    });
  }

  /** Нарастание жути с каждой деталью. */
  private escalate(): void {
    const n = this.stepsPlaced();
    this.dark.setAlpha(Math.min(0.35, n * 0.05));
    this.deskU.life = this.placedCount() / 8;
    if (this.buildU) this.buildU.life = this.deskU.life;
    startDrone(n);
  }

  private finish(): void {
    this.finishing = true;
    const ending = computeEnding(this.r.placed);
    stopLoop('tick');
    this.say(t(TX.insFinal));
    this.time.delayedCall(2400, () => fadeTo(this, 'Ending', { ending, placed: this.r.placed }, 1200));
  }

  // ================= подсказки =================
  revealHint(): void {
    const slot = this.nextSlot();
    if (!slot || !STEP_SLOTS.includes(slot)) return;
    const rev = this.r.revealed[slot] ?? [];
    for (let i = 0; i < 3; i++) {
      if (rev.includes(i)) continue;
      if (this.r.obtained.includes(`${slot}_${KINDS[i]}`)) continue;
      if (i === 2 && !this.has('knife')) return; // про свою часть — только с ножом
      rev.push(i); this.r.revealed[slot] = rev; saveRun();
      this.say(t(TX.newHint)); sfx.drip();
      this.tweens.add({ targets: this.extra.insIcon, scale: 0.15, yoyo: true, repeat: 3, duration: 250 });
      return;
    }
  }

  // ================= оверлеи =================
  private openOverlay(objs: Phaser.GameObjects.GameObject[], onClose?: () => void): void {
    if (this.overlayClose) { const keep = new Set(objs); for (const o of this.overlay ?? []) if (!keep.has(o)) o.destroy(); this.overlay = null; this.overlayClose = null; }
    this.tip.hide();
    this.overlay = objs;
    this.overlayClose = () => { for (const o of objs) o.destroy(); this.overlay = null; this.overlayClose = null; Cursor.set('normal'); onClose?.(); };
  }
  private ui<T extends Phaser.GameObjects.GameObject>(objs: Phaser.GameObjects.GameObject[], o: T, depth = 5002): T {
    (o as unknown as Phaser.GameObjects.Components.ScrollFactor).setScrollFactor(0);
    (o as unknown as Phaser.GameObjects.Components.Depth).setDepth(depth);
    objs.push(o); return o;
  }
  private closeBtn(objs: Phaser.GameObjects.GameObject[], x: number, y: number): void {
    const b = this.ui(objs, this.add.image(x, y, 'button_close').setInteractive(), 6000);
    b.on('pointerup', () => this.overlayClose?.()); b.on('pointerover', () => Cursor.set('hand')); b.on('pointerout', () => Cursor.set('normal'));
  }
  private hit(objs: Phaser.GameObjects.GameObject[], r: Rect, fn: () => void, depth = 5003): Phaser.GameObjects.Zone {
    const z = this.ui(objs, this.add.zone(r[0], r[1], r[2], r[3]).setOrigin(0).setInteractive(), depth);
    z.on('pointerup', fn); z.on('pointerover', () => Cursor.set('hand')); z.on('pointerout', () => Cursor.set('normal'));
    return z;
  }
  /** Крупный план: слои в своих местах + рамка сверху. */
  private closeup(keys: string[]): Phaser.GameObjects.GameObject[] {
    const objs: Phaser.GameObjects.GameObject[] = [dim(this, 0.75)];
    for (const k of keys) this.ui(objs, place(this, k));
    this.ui(objs, place(this, 'closeup_frame'), 5010);
    const fb = box('closeup_frame');
    this.closeBtn(objs, fb.x + fb.w - 40, fb.y + 40);
    return objs;
  }

  openLetter(): void {
    const objs: Phaser.GameObjects.GameObject[] = [dim(this, 0.75)];
    this.ui(objs, this.add.image(W / 2, H / 2, 'letter'));
    this.ui(objs, txt(this, W / 2, H / 2 - 20, t(TX.letter), 34, '#2a2230', { fontFamily: FONT_HAND, align: 'left', wordWrap: { width: 720 }, lineSpacing: 8 }).setOrigin(0.5));
    this.closeBtn(objs, W / 2 + 410, 110);
    this.openOverlay(objs, () => { this.r.letterSeen = true; saveRun(); });
  }

  openInstruction(page = -1): void {
    const r = this.r;
    if (page < 0) page = r.insCoverSeen ? 1 : 0;
    const objs: Phaser.GameObjects.GameObject[] = [dim(this, 0.7)];
    const add = <T extends Phaser.GameObjects.GameObject>(o: T): T => this.ui(objs, o);
    const ink = '#2a2230', red = '#9c1d24';
    const L = W / 2 - 396, R = W / 2 + 396;
    const sp = add(this.add.image(W / 2, H / 2, page === 1 && this.creepy() ? 'manual_spread_dirty' : 'manual_spread'));
    if (r.cut.includes('tail')) sp.setAngle(-1.5);
    if (page === 0) {
      add(this.add.image(L, H / 2, 'manual_cover').setScale(0.93));
      add(txt(this, R, 170, t(TX.insIntro), 30, ink, { align: 'left', wordWrap: { width: 640 }, lineSpacing: 6 })).setOrigin(0.5, 0);
      add(txt(this, R, 590, t(TX.insRulesTitle), 36, ink)).setOrigin(0.5, 0);
      add(txt(this, R, 650, t(TX.insRules), 30, ink, { align: 'left', wordWrap: { width: 640 }, lineSpacing: 6 })).setOrigin(0.5, 0);
      r.insCoverSeen = true; saveRun();
    } else {
      const top = 150;
      add(txt(this, L, top, t(TX.insOrder), 40, ink)).setOrigin(0.5, 0);
      const cur = this.nextSlot();
      let y = top + 70;
      if (!r.placed.body || !r.placed.head) { add(txt(this, L, y, t(TX.insKitStep), 28, ink, { align: 'left', wordWrap: { width: 640 } })).setOrigin(0.5, 0); y += 80; }
      STEP_SLOTS.forEach((s, i) => {
        const col = i < 3 ? L : R; if (i === 3) y = top + 70;
        const st = add(txt(this, col, y, `${i + 1}. ${t(STEPS[s])}`, 28, r.placed[s] ? '#8a7f70' : ink, { align: 'left', wordWrap: { width: 640 }, fontStyle: s === cur ? 'bold' : 'normal' })).setOrigin(0.5, 0);
        y += st.height + 8;
        for (const hi of [...(r.revealed[s] ?? [])].sort()) {
          const h = add(txt(this, col + 20, y, t(HINTS[s][hi]), 27, red, { fontFamily: FONT_HAND, align: 'left', wordWrap: { width: 600 } })).setOrigin(0.5, 0).setAngle(-1);
          y += h.height + 4;
        }
        y += 26;
      });
    }
    const nav = (x: number, label: string, to: number) => {
      const b = add(txt(this, x, H / 2 + 400, label, 70, ink)).setOrigin(0.5).setInteractive();
      b.on('pointerup', () => { this.overlayClose?.(); this.openInstruction(to); });
      b.on('pointerover', () => Cursor.set('hand')); b.on('pointerout', () => Cursor.set('normal'));
    };
    if (page === 1) nav(W / 2 - 700, '‹', 0); else nav(W / 2 + 700, '›', 1);
    this.closeBtn(objs, W / 2 + 760, 110);
    this.openOverlay(objs);
  }

  // ----- ящики стола и сейф -----
  openDesk(): void {
    const f = this.f;
    const objs = this.closeup(['closeup_desk']);
    const drawers: Rect[] = [[329, 277, 408, 385], [771, 277, 408, 385], [1213, 277, 414, 385]];
    for (let i = 1; i <= 3; i++) {
      if (f['desk' + i]) {
        this.ui(objs, place(this, 'closeup_drawer_' + i), 5003);
        const db = box('closeup_drawer_' + i);
        const itemId = i === 1 ? 'chisel' : i === 2 ? 'screwdriver' : null;
        if (itemId && !f[itemId]) {
          const it = this.ui(objs, this.add.image(db.cx, db.y + 150, 'item_' + itemId).setScale(0.8).setInteractive(), 5004);
          it.on('pointerup', () => { f[itemId] = true; this.give(itemId); this.openDesk(); });
          it.on('pointerover', () => Cursor.set('hand')); it.on('pointerout', () => Cursor.set('normal'));
        }
        if (i === 3) this.hit(objs, [1210, 270, 390, 390], () => this.openSafe(), 5004);
      } else {
        this.hit(objs, drawers[i - 1], () => { f['desk' + i] = true; sfx.thud(); saveRun(); this.openDesk(); });
      }
    }
    this.openOverlay(objs);
  }

  openSafe(): void {
    const f = this.f;
    if (f.safeOpen) {
      const objs = this.closeup(['closeup_safe_open']);
      if (!f.knife) {
        const k = this.ui(objs, this.add.image(820, 560, 'item_knife').setAngle(-80).setInteractive(), 5004);
        k.on('pointerup', () => { f.knife = true; this.give('knife'); this.say(t(SAY.knife)); this.overlayClose?.(); });
        k.on('pointerover', () => Cursor.set('hand')); k.on('pointerout', () => Cursor.set('normal'));
      }
      this.openOverlay(objs); return;
    }
    const objs = this.closeup(['closeup_safe']);
    const val = [1, 1, 1];
    const imgs: Phaser.GameObjects.Image[] = [];
    const b1 = box('safe_digit_1');
    const draw = () => val.forEach((v, i) => { const b = box('safe_digit_' + v); imgs[i].setTexture('safe_digit_' + v).setPosition(b.x + i * 250, b.y); });
    for (let i = 0; i < 3; i++) {
      imgs.push(this.ui(objs, this.add.image(0, 0, 'safe_digit_1').setOrigin(0), 5003));
      const cx = b1.cx + i * 250;
      this.hit(objs, [cx - 70, b1.y - 120, 140, 120], () => { val[i] = val[i] % 9 + 1; sfx.tick(); draw(); }, 5004);
      this.hit(objs, [cx - 70, b1.y + b1.h, 140, 120], () => { val[i] = (val[i] + 7) % 9 + 1; sfx.tick(); draw(); }, 5004);
    }
    draw();
    this.hit(objs, [760, b1.y + b1.h + 110, 400, 110], () => {
      if (val.every((v, i) => v === this.r.code[i])) { f.safeOpen = true; sfx.attach(); saveRun(); this.openSafe(); }
      else { sfx.wrong(); this.cameras.main.shake(150, 0.003); }
    }, 5004);
    this.openOverlay(objs);
  }

  // ----- часы -----
  openClock(): void {
    const f = this.f;
    const objs = this.closeup(['closeup_wall', 'closeup_clock']);
    if (f.clockEmpty) { this.say(t(SAY.clockEmpty)); this.openOverlay(objs); return; }
    const c = { x: 960, y: 540 };
    const hand = (key: string) => { const b = box(key); return this.ui(objs, this.add.image(c.x, c.y, key).setOrigin((c.x - b.x) / b.w, (c.y - b.y) / b.h), 5004); };
    const hH = hand('closeup_clock_hour'), hM = hand('closeup_clock_minute');
    const st = { h: 0, m: 0 };
    const redraw = () => { hH.setAngle(st.h * 30); hM.setAngle(st.m * 30); };
    redraw();
    const takeMechanism = () => {
      f.clockEmpty = true; stopLoop('tick'); this.give('heart_toy'); this.say(t(SAY.clockEmpty)); this.overlayClose?.(); this.done();
    };
    if (profile.authorStage === 2) {
      // Стрелки можно переводить: часовая — ближе к центру, минутная — дальше. Центр — механизм.
      let which: 'h' | 'm' | null = null; let moved = false;
      const z = this.ui(objs, this.add.zone(c.x - 330, c.y - 330, 660, 660).setOrigin(0).setInteractive(), 5005);
      const idx = (p: Phaser.Input.Pointer) => { let a = Math.atan2(p.y - c.y, p.x - c.x) + Math.PI / 2; if (a < 0) a += Math.PI * 2; return Math.round(a / (Math.PI * 2) * 12) % 12; };
      z.on('pointerdown', (p: Phaser.Input.Pointer) => { const dd = Math.hypot(p.x - c.x, p.y - c.y); moved = false; if (dd < 45) { which = null; takeMechanism(); } else which = dd > 200 ? 'm' : 'h'; });
      z.on('pointermove', (p: Phaser.Input.Pointer) => { if (which && p.isDown) { st[which] = idx(p); moved = true; redraw(); } });
      z.on('pointerup', () => {
        if (which && moved) { sfx.tick(); if (st.h === AUTHOR_TIME.hour % 12 && st.m === AUTHOR_TIME.minute / 5) this.authorKnock(); }
        which = null;
      });
      z.on('pointerover', () => Cursor.set('hand')); z.on('pointerout', () => Cursor.set('normal'));
    } else {
      this.hit(objs, [c.x - 300, c.y - 300, 600, 600], takeMechanism, 5005);
      this.say(t(SAY.clock));
    }
    this.openOverlay(objs);
  }

  /** Разгадка «Автора»: стук в дверь и выход в главное меню. */
  private authorKnock(): void {
    this.overlayClose?.();
    this.paused = true;
    profile.authorStage = 3; saveProfile();
    stopAllLoops();
    this.time.delayedCall(500, () => sfx.knock());
    this.cameras.main.pan(box('door').cx, H / 2, 900, 'Sine.easeInOut');
    this.time.delayedCall(2600, () => fadeTo(this, 'Menu', undefined, 1200));
  }

  // ----- вязание и вытачивание -----
  private openKnit(): void {
    const objs = this.closeup(['closeup_table']);
    const im = this.ui(objs, place(this, 'closeup_knit_1'), 5003);
    let n = 1; this.paused = true;
    const step = () => {
      n++;
      if (n <= 3) { const b = box('closeup_knit_' + n); im.setTexture('closeup_knit_' + n).setPosition(b.x, b.y); sfx.click(); this.time.delayedCall(1100, step); }
      else { this.paused = false; this.overlayClose?.(); this.give('tail_toy'); }
    };
    this.time.delayedCall(1100, step);
    this.openOverlay(objs, () => { this.paused = false; });
  }

  private openCarve(): void {
    const objs = this.closeup(['closeup_table']);
    this.ui(objs, place(this, 'closeup_carve_3'), 5003);
    const b = box('closeup_carve_1');
    const rt = this.ui(objs, this.add.renderTexture(b.x, b.y, b.w, b.h).setOrigin(0), 5004);
    rt.draw('closeup_carve_1', 0, 0);
    if (!this.textures.exists('brush')) { const g = this.make.graphics({}, false); g.fillStyle(0xffffff, 1); g.fillCircle(32, 32, 32); g.generateTexture('brush', 64, 64); g.destroy(); }
    // Сетка покрытия по непрозрачной части коры.
    const C = 28, cells: { x: number; y: number; done: boolean }[] = [];
    for (let y = C / 2; y < b.h; y += C) for (let x = C / 2; x < b.w; x += C) {
      if (this.textures.getPixelAlpha(x, y, 'closeup_carve_1') > 128) cells.push({ x, y, done: false });
    }
    const chisel = this.ui(objs, this.add.image(0, 0, 'item_chisel').setScale(0.6).setOrigin(0.15, 0.85), 5006);
    let finished = false;
    let last: { x: number; y: number } | null = null;
    const z = this.ui(objs, this.add.zone(b.x - 60, b.y - 60, b.w + 120, b.h + 120).setOrigin(0).setInteractive(), 5005);
    const scrape = (p: Phaser.Input.Pointer) => {
      chisel.setPosition(p.x, p.y);
      if (!p.isDown || finished) { last = null; return; }
      const to = { x: p.x - b.x, y: p.y - b.y }, from = last ?? to;
      const steps = Math.max(1, Math.ceil(Math.hypot(to.x - from.x, to.y - from.y) / 16));
      for (let s = 1; s <= steps; s++) {  // сплошной след между точками
        const lx = from.x + (to.x - from.x) * s / steps, ly = from.y + (to.y - from.y) * s / steps;
        rt.erase('brush', lx - 32, ly - 32);
        for (const c of cells) if (!c.done && Math.hypot(c.x - lx, c.y - ly) < 36) c.done = true;
      }
      last = to;
      if (Math.random() < 0.15) sfx.crunch();
      if (cells.filter(c => c.done).length / Math.max(1, cells.length) >= 0.9) {
        finished = true; this.tweens.add({ targets: rt, alpha: 0, duration: 400 });
        this.time.delayedCall(900, () => { this.overlayClose?.(); this.give('legs_toy'); });
      }
    };
    z.on('pointermove', scrape); z.on('pointerdown', (p: Phaser.Input.Pointer) => { last = null; scrape(p); });
    this.openOverlay(objs);
  }

  // ----- отданные части -----
  private applyCut(s: Slot, fresh: boolean): void {
    switch (s) {
      case 'mane': this.nextDrip = this.time.now + (fresh ? 1500 : 4000); break;
      case 'tail':
        this.tray.setAngle(-1.4); this.tray.y += 10;
        this.tweens.add({ targets: this.tray, angle: -2.2, duration: 2600, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
        break;
      case 'horn':
        loop('breath', sfx.breath, 5200);
        this.tweens.add({ targets: this.cameras.main, zoom: 1.012, duration: 2600, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
        break;
      case 'eyes': {
        const g = this.add.graphics().setScrollFactor(0).setDepth(2950);
        g.fillGradientStyle(0x000000, 0x000000, 0x000000, 0x000000, 0, 0.92, 0, 0.92); g.fillRect(W * 0.5, 0, W * 0.12, H);
        g.fillStyle(0x000000, 0.92); g.fillRect(W * 0.62, 0, W * 0.38, H);
        break;
      }
      case 'legs': Cursor.shake = 7; break;
      case 'heart': stopLoop('heart'); break;
    }
  }

  // ----- пауза -----
  private pauseMenu(): void {
    if (this.overlay) return;
    const objs: Phaser.GameObjects.GameObject[] = [dim(this, 0.75)];
    this.ui(objs, this.add.image(W / 2, H / 2, 'pause_panel'));
    this.ui(objs, txt(this, W / 2, H / 2 - 250, t(TX.pause), 60, '#ffffff', { fontFamily: FONT_HAND }).setOrigin(0.5));
    const mk = (y: number, s: string, fn: () => void) => { this.ui(objs, new Button(this, W / 2, y, s, fn, 0.8), 5003); };
    mk(H / 2 - 100, t(TX.resume), () => this.overlayClose?.());
    mk(H / 2 + 20, t(TX.toMenu), () => this.confirmLeave());
    mk(H / 2 + 140, t(TX.menuExit), () => { saveRun(); if (isElectron) void native.quit(); else fadeTo(this, 'Menu'); });
    this.openOverlay(objs);
  }

  private confirmLeave(): void {
    const objs: Phaser.GameObjects.GameObject[] = [dim(this, 0.75)];
    this.ui(objs, this.add.image(W / 2, H / 2, 'dialog_panel'));
    this.ui(objs, txt(this, W / 2, H / 2 - 80, t(TX.leaveConfirm), 44, '#ffffff', { fontFamily: FONT_HAND }).setOrigin(0.5));
    this.ui(objs, new Button(this, W / 2 - 180, H / 2 + 90, t(TX.yes), () => { this.overlayClose?.(); saveRun(); fadeTo(this, 'Menu'); }, 0.7), 5003);
    this.ui(objs, new Button(this, W / 2 + 180, H / 2 + 90, t(TX.no), () => this.overlayClose?.(), 0.7), 5003);
    this.openOverlay(objs);
  }
}
