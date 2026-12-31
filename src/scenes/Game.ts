// Мастерская: панорама, предметы, сборка единорога.
import Phaser from 'phaser';
import HS from '../hotspots.json';
import { Button, Cursor, txt, W, H, FONT_HAND, dim, fadeTo } from '../ui';
import { t, TX, NAMES, SAY, STEPS, HINTS, KNIFE_OPTIONS } from '../i18n';
import {
  run, startNewRun, saveRun, profile, saveProfile, Run, Slot, ORDER, STEP_SLOTS, KINDS,
  isPart, partSlot, computeEnding, CAGE_CODE, AUTHOR_TIME, native, isElectron,
} from '../state';
import { UnicornView } from '../unicorn';
import { sfx, loop, stopLoop, stopAllLoops, startDrone } from '../audio';
import { COL } from '../art';

type Rect = [number, number, number, number];
const HOT = HS as unknown as Record<string, Rect> & { unicornAnchor: [number, number] };
const WORLD_W = 4480;
const U_SCALE = 0.9;
const TRAP_MS = 20000, THAW_MS = 15000;

interface Opt { icon: string; label: string; take: () => void }

export class GameScene extends Phaser.Scene {
  r!: Run;
  unicorn!: UnicornView;
  props: Record<string, Phaser.GameObjects.Image> = {};
  zones: Record<string, Phaser.GameObjects.Zone> = {};
  tray!: Phaser.GameObjects.Container;
  trayIcons: Phaser.GameObjects.Image[] = [];
  msg!: Phaser.GameObjects.Text;
  tip!: Phaser.GameObjects.Text;
  dark!: Phaser.GameObjects.Rectangle;
  flash!: Phaser.GameObjects.Rectangle;
  eyeShade?: Phaser.GameObjects.Graphics;
  overlay: Phaser.GameObjects.GameObject[] | null = null;
  overlayClose: (() => void) | null = null;
  paused = false;
  drag: { id: string; sx: number; sy: number; active: boolean; ghost?: Phaser.GameObjects.Image } | null = null;
  idleMs = 0; idleTarget = 40000;
  nextFlicker = 0; nextDrip = 0;
  insGlow = false;
  finishing = false;
  keys!: Record<string, Phaser.Input.Keyboard.Key>;

  constructor() { super('Game'); }

  create(): void {
    this.r = run ?? startNewRun();
    this.overlay = null; this.overlayClose = null; this.paused = false; this.drag = null; this.finishing = false;
    this.props = {}; this.zones = {}; this.trayIcons = [];
    this.idleMs = 0; this.idleTarget = Phaser.Math.Between(30000, 50000);
    const cam = this.cameras.main;
    cam.setBounds(0, 0, WORLD_W, H); cam.scrollX = (WORLD_W - W) / 2; cam.fadeIn(500);

    this.add.image(0, 0, 'room').setOrigin(0);
    this.buildProps();
    const [ax, ay] = HOT.unicornAnchor;
    this.unicorn = new UnicornView(this, ax - 330 * U_SCALE, ay - 548 * U_SCALE, this.r.placed, U_SCALE).setDepth(40);
    this.buildZones();

    this.dark = this.add.rectangle(0, 0, WORLD_W, H, 0x05070b, 0).setOrigin(0).setDepth(60);
    this.flash = this.add.rectangle(0, 0, W, H, 0x000000, 0).setOrigin(0).setScrollFactor(0).setDepth(2500);
    this.buildUI();
    this.escalate(false);
    for (const s of this.r.cut) this.applyCut(s, false);

    if (!this.r.cut.includes('heart')) loop('heart', sfx.heartbeat, 1100);
    if (!this.r.flags.clockOpened) loop('tick', sfx.tick, 1000);
    if (!this.r.flags.cageOpened) loop('chirp', () => { if (Math.random() < 0.3) sfx.chirp(); }, 4000);

    this.input.on('pointerdown', () => { this.idleMs = 0; });
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => this.onMove(p));
    this.input.on('pointerup', (p: Phaser.Input.Pointer) => this.onUp(p));
    const kb = this.input.keyboard!;
    this.keys = kb.addKeys('A,D,LEFT,RIGHT,I') as Record<string, Phaser.Input.Keyboard.Key>;
    kb.on('keydown-ESC', () => { this.idleMs = 0; if (this.overlayClose) this.overlayClose(); else this.togglePause(); });
    kb.on('keydown-I', () => { if (!this.overlay) this.openInstruction(); });
    this.events.once('shutdown', () => { stopAllLoops(); Cursor.shake = 0; });

    Cursor.attach(this);
    if (!this.r.letterSeen) this.time.delayedCall(700, () => { if (!this.overlay) this.openLetter(); });
  }

  // ---------------- мир ----------------
  private rectCenter(k: string): [number, number] { const r = HOT[k]; return [r[0] + r[2] / 2, r[1] + r[3] / 2]; }

  private buildProps(): void {
    const f = this.r.flags;
    const put = (key: string, tex: string, x: number, y: number, ox = 0.5, oy = 0.5, depth = 20) => { this.props[key] = this.add.image(x, y, tex).setOrigin(ox, oy).setDepth(depth); return this.props[key]; };
    const bx = HOT.box; put('box', this.r.boxOpened ? 'p_boxOpen' : 'p_box', bx[0] + bx[2] / 2, 905, 0.5, 1, 25).setScale(0.62);
    const hk = HOT.hook; if (!f.scarf) put('scarf', 'p_scarf', hk[0] + hk[2] / 2, hk[1], 0.5, 0);
    const [blx, bly] = this.rectCenter('ball'); if (!f.ball) put('ball', 'p_ball', blx, bly);
    const tt = HOT.treeTop; if (!f.treeTop) put('treeTop', 'p_treeTop', tt[0] + tt[2] / 2, tt[1] + tt[3] / 2);
    const gt = HOT.goat; if (!f.goatHorn) put('goatHorns', 'p_goatHorns', gt[0] + gt[2] / 2, gt[1] + 40);
    if (!f.knife) put('knife', 'p_knife', 2540, 838, 0.5, 0.5, 45).setScale(0.75); // выше лотка
    this.placeStool();
    const tr = HOT.trap;
    if (this.r.trapBaitedAt) put('cheese', 'p_cheese', tr[0] + tr[2] / 2, tr[1] + tr[3] / 2);
    if (f.ratCaught && !f.ratTaken) put('rat', 'p_rat', tr[0] + tr[2] / 2, tr[1] + 10);
    const lp = HOT.lamp;
    if (this.r.thawStartedAt) put('legsLamp', 'p_legsLamp', lp[0] + lp[2] / 2, lp[1] + lp[3] + 300, 0.5, 0.5, 45);
    const [cx, cy] = this.rectCenter('clock'); if (f.clockOpened) put('clockOpen', 'p_clockOpen', cx, cy);
    const [gx, gy] = this.rectCenter('cage'); if (f.cageOpened) put('cageOpen', 'p_cageOpen', gx, gy);
    const tp = HOT.trophies; let i = 0;
    for (const e of ['soulless', 'chimera', 'unicorn'] as const) if (profile.trophies[e]) { put('trophy_' + e, 'p_trophy_' + e, tp[0] + 30 + i * 70, tp[1] + tp[3], 0.5, 1, 45); i++; }
  }

  private placeStool(): void {
    this.props.stool?.destroy(); delete this.props.stool;
    const at = this.r.stoolAt; if (at === 'inv') return;
    let x: number, y: number;
    if (at === 'room') { const s = HOT.stool; x = s[0] + s[2] / 2; y = s[1] + s[3]; }
    else if (at === 'tree') { x = 1690; y = 860; }
    else { x = 900; y = 760; }
    this.props.stool = this.add.image(x, y, 'p_stool').setOrigin(0.5, 1).setDepth(30);
  }

  private buildZones(): void {
    const ids = ['box', 'hook', 'cat', 'tree', 'treeTop', 'ball', 'goat', 'clock', 'aquarium', 'cage', 'drawer1', 'drawer2', 'drawer3',
      'trap', 'fridge', 'door', 'lamp', 'instruction', 'knife', 'stand', 'trophies'];
    for (const id of ids) {
      const r: Rect = id === 'knife' ? [2410, 780, 260, 110] : HOT[id];
      const z = this.add.zone(r[0], r[1], r[2], r[3]).setOrigin(0).setInteractive();
      z.setDepth(1e6 / (r[2] * r[3])); // мелкие зоны сверху
      z.on('pointerover', () => { if (!this.overlay && !this.drag?.active) { this.showTip(t(NAMES[id] ?? NAMES.box)); Cursor.set('hand'); } });
      z.on('pointerout', () => { this.hideTip(); if (!this.drag?.active) Cursor.set('normal'); });
      z.on('pointerup', () => { if (!this.overlay && !this.drag?.active && !this.paused) this.click(id); });
      this.zones[id] = z;
    }
    // Табурет: отдельная зона по его текущему месту
    this.refreshStoolZone();
  }

  private refreshStoolZone(): void {
    this.zones.stool?.destroy(); delete this.zones.stool;
    const img = this.props.stool; if (!img) return;
    const z = this.add.zone(img.x - 100, img.y - 270, 200, 270).setOrigin(0).setInteractive().setDepth(1e6 / (200 * 270) + 1);
    z.on('pointerover', () => { if (!this.overlay) { this.showTip(t(NAMES.stool)); Cursor.set('hand'); } });
    z.on('pointerout', () => { this.hideTip(); Cursor.set('normal'); });
    z.on('pointerup', () => { if (!this.overlay && !this.drag?.active && !this.paused) this.click('stool'); });
    this.zones.stool = z;
  }

  private hotspotAt(x: number, y: number): string | null {
    let best: string | null = null, area = Infinity;
    for (const [id, z] of Object.entries(this.zones)) {
      if (x >= z.x && x <= z.x + z.width && y >= z.y && y <= z.y + z.height) { const a = z.width * z.height; if (a < area) { area = a; best = id; } }
    }
    return best;
  }

  // ---------------- интерфейс ----------------
  private buildUI(): void {
    this.tray = this.add.container(W / 2, H - 92).setScrollFactor(0).setDepth(3000);
    this.tray.add(this.add.image(0, 0, 'tray').setScrollFactor(0).setInteractive()); // фон лотка гасит клики
    this.msg = txt(this, W / 2, H - 215, '', 34, '#f3e9d2', { fontFamily: FONT_HAND, wordWrap: { width: 1400 } }).setOrigin(0.5).setScrollFactor(0).setDepth(3001).setStroke('#1e1a1d', 8).setAlpha(0);
    this.tip = txt(this, 0, 0, '', 26, '#1e1a1d', { backgroundColor: '#f3e9d2', padding: { x: 12, y: 6 } }).setScrollFactor(0).setDepth(3500).setVisible(false);
    const ib = this.add.image(W - 90, 80, 'cover').setScale(0.1).setScrollFactor(0).setDepth(3000).setInteractive();
    ib.on('pointerup', () => { if (!this.overlay) this.openInstruction(); });
    ib.on('pointerover', () => { this.showTip(t(NAMES.instruction)); Cursor.set('hand'); });
    ib.on('pointerout', () => { this.hideTip(); Cursor.set('normal'); });
    this.props.insIcon = ib;
    this.refreshTray();
  }

  private refreshTray(): void {
    for (const i of this.trayIcons) i.destroy();
    this.trayIcons = [];
    this.r.inventory.forEach((id, n) => {
      const col = n % 14, row = Math.floor(n / 14);
      const img = this.add.image(-663 + col * 102, -40 + row * 82, 'i_' + id).setScale(0.8).setScrollFactor(0).setInteractive();
      img.on('pointerdown', (p: Phaser.Input.Pointer) => { if (this.overlay || this.paused) return; this.drag = { id, sx: p.x, sy: p.y, active: false }; });
      img.on('pointerover', () => { if (!this.drag?.active) { this.showTip(t(NAMES[id])); Cursor.set('hand'); } });
      img.on('pointerout', () => { this.hideTip(); if (!this.drag?.active) Cursor.set('normal'); });
      this.tray.add(img); this.trayIcons.push(img);
    });
  }

  private showTip(s: string): void { this.tip.setText(s).setVisible(true); }
  private hideTip(): void { this.tip.setVisible(false); }

  say(s: string): void {
    this.msg.setText(s).setAlpha(1);
    this.tweens.killTweensOf(this.msg);
    this.tweens.add({ targets: this.msg, alpha: 0, delay: 2600, duration: 700 });
  }

  // ---------------- ввод ----------------
  private onMove(p: Phaser.Input.Pointer): void {
    this.tip.setPosition(p.x + 26, p.y + 30);
    if (this.drag && !this.drag.active && Math.hypot(p.x - this.drag.sx, p.y - this.drag.sy) > 12) {
      this.drag.active = true; this.hideTip();
      this.drag.ghost = this.add.image(p.x, p.y, 'i_' + this.drag.id).setScrollFactor(0).setDepth(9000).setScale(1.1).setAlpha(0.95);
      Cursor.set('hold');
    }
  }

  private onUp(p: Phaser.Input.Pointer): void {
    const d = this.drag; if (!d) return;
    this.drag = null;
    if (!d.active) { this.itemClick(d.id); return; }
    const gx = d.ghost ? d.ghost.x : p.x, gy = d.ghost ? d.ghost.y : p.y;
    d.ghost?.destroy(); Cursor.set('normal');
    if (gy > H - 180) return; // отпустили над лотком
    const wp = this.cameras.main.getWorldPoint(gx, gy);
    if (isPart(d.id)) {
      const u = this.unicorn;
      const inUnicorn = wp.x > u.x - 60 && wp.x < u.x + 600 * U_SCALE + 60 && wp.y > u.y - 60 && wp.y < u.y + 600 * U_SCALE + 60;
      if (inUnicorn) { this.tryPlace(d.id, wp.x, wp.y); return; }
    }
    const hid = this.hotspotAt(wp.x, wp.y);
    if (!hid || !this.useItem(hid, d.id)) { sfx.wrong(); this.say(t(TX.nothing)); }
  }

  update(_time: number, delta: number): void {
    if (this.paused || this.finishing) return;
    const p = this.input.activePointer;
    const cam = this.cameras.main;
    // Поворот головы: курсор у края или клавиши.
    let pan = 0;
    if (!this.overlay) {
      if (p.x < 90 && p.y < H - 190) pan = -1; else if (p.x > W - 90 && p.y < H - 190) pan = 1;
      if (this.keys.A.isDown || this.keys.LEFT.isDown) pan = -1;
      if (this.keys.D.isDown || this.keys.RIGHT.isDown) pan = 1;
    }
    if (pan) { cam.scrollX = Phaser.Math.Clamp(cam.scrollX + pan * delta * 1.1, 0, WORLD_W - W); this.hideTip(); }
    if (!this.drag?.active && !this.overlay) {
      if (p.x < 90 && p.y < H - 190) Cursor.set('turn', true);
      else if (p.x > W - 90 && p.y < H - 190) Cursor.set('turn', false);
      else if (Cursor.kind === 'turn') Cursor.set('normal');
    }
    // Перетаскивание (с запаздыванием, если отдана рука).
    if (this.drag?.ghost) {
      const k = this.r.cut.includes('legs') ? 0.12 : 1;
      this.drag.ghost.x += (p.x - this.drag.ghost.x) * k; this.drag.ghost.y += (p.y - this.drag.ghost.y) * k;
    }
    // Единорог живёт
    const wp = cam.getWorldPoint(p.x, p.y);
    this.unicorn.tick(this.time.now, { x: (wp.x - this.unicorn.x) / U_SCALE, y: (wp.y - this.unicorn.y) / U_SCALE });

    this.r.playMs += delta;
    this.timers();
    // Подсказки после бездействия
    this.idleMs += delta;
    if (this.idleMs > this.idleTarget) { this.idleMs = 0; this.idleTarget = Phaser.Math.Between(30000, 50000); this.revealHint(); }
    this.ambient();
  }

  private timers(): void {
    const f = this.r.flags;
    if (this.r.trapBaitedAt && !f.ratCaught && this.r.playMs - this.r.trapBaitedAt > TRAP_MS) {
      f.ratCaught = true; sfx.squeak(); this.time.delayedCall(300, () => sfx.thud());
      this.props.cheese?.destroy(); const tr = HOT.trap;
      this.props.rat = this.add.image(tr[0] + tr[2] / 2, tr[1] + 10, 'p_rat').setDepth(20);
      saveRun();
    }
    if (this.r.thawStartedAt && !f.thawed && this.r.playMs - this.r.thawStartedAt > THAW_MS) {
      f.thawed = true; this.props.legsLamp?.setTint(0xffd0a0); saveRun();
    }
  }

  private ambient(): void {
    const n = this.placedCount();
    const now = this.time.now;
    if (profile.flicker && n >= 2 && now > this.nextFlicker) {
      this.nextFlicker = now + Phaser.Math.Between(20000, 8000 + 20000 / n);
      sfx.buzz();
      this.tweens.add({ targets: this.dark, alpha: Math.min(0.9, this.dark.alpha + 0.5), duration: 60, yoyo: true, repeat: 2 });
    }
    if (this.r.cut.includes('mane') && now > this.nextDrip) {
      this.nextDrip = now + Phaser.Math.Between(5000, 11000);
      const d = this.add.image(Phaser.Math.Between(100, W - 100), -30, 'drip').setScrollFactor(0).setDepth(2600);
      sfx.drip();
      this.tweens.add({ targets: d, y: Phaser.Math.Between(150, 500), scaleY: 2.2, alpha: 0, duration: 2600, ease: 'Quad.easeIn', onComplete: () => d.destroy() });
    }
  }

  // ---------------- клики по предметам ----------------
  private give(id: string, line?: string): void {
    this.r.inventory.push(id);
    if (isPart(id) && !this.r.obtained.includes(id)) this.r.obtained.push(id);
    sfx.pick(); if (line) this.say(line);
    this.refreshTray(); saveRun();
  }
  private has(id: string): boolean { return this.r.inventory.includes(id); }
  private remove(id: string): void { const i = this.r.inventory.indexOf(id); if (i >= 0) this.r.inventory.splice(i, 1); this.refreshTray(); }

  private click(id: string): void {
    const f = this.r.flags;
    switch (id) {
      case 'box':
        if (!this.r.boxOpened) { this.r.boxOpened = true; this.props.box.setTexture('p_boxOpen'); this.give('body_toy'); this.give('head_toy', t(SAY.boxOpen)); }
        else this.say(t(SAY.boxEmpty));
        break;
      case 'instruction': this.openInstruction(); break;
      case 'knife': if (!f.knife) { f.knife = true; this.props.knife?.destroy(); this.give('knife', t(SAY.knifeTake)); } break;
      case 'hook': if (!f.scarf) { f.scarf = true; this.props.scarf?.destroy(); this.give('mane_toy', t(SAY.hookTake)); } else this.say(t(SAY.drawerEmpty)); break;
      case 'cat': this.say(t(f.catBrushed ? SAY.catDone : SAY.catNoBrush)); break;
      case 'ball': if (!f.ball) { f.ball = true; this.props.ball?.destroy(); this.give('tail_toy', t(SAY.ballTake)); } break;
      case 'tree': if (!f.branches) { f.branches = true; sfx.crunch(); this.give('legs_toy', t(SAY.treeBranches)); } else this.say(t(SAY.treeDone)); break;
      case 'treeTop':
        if (f.treeTop) break;
        if (this.r.stoolAt !== 'tree') { this.say(t(SAY.treeTopHigh)); break; }
        f.treeTop = true; this.props.treeTop?.destroy(); this.give('horn_toy', t(SAY.treeTopTake)); break;
      case 'goat':
        if (f.goatHorn) break;
        this.say(t(this.r.stoolAt !== 'goat' ? SAY.goatHigh : SAY.goatScrew)); break;
      case 'stool':
        this.r.stoolAt = 'inv'; this.placeStool(); this.refreshStoolZone(); this.give('stool', t(SAY.stoolTake)); break;
      case 'trap':
        if (f.ratCaught && !f.ratTaken) { f.ratTaken = true; this.props.rat?.destroy(); this.give('tail_animal', t(SAY.trapTake)); }
        else if (f.ratTaken) this.say(t(SAY.trapEmpty));
        else this.say(t(this.r.trapBaitedAt ? SAY.trapWait : SAY.trapEmpty));
        break;
      case 'aquarium': this.say(t(SAY.aquariumLook)); break;
      case 'lamp':
        if (this.r.thawStartedAt && f.thawed && !f.legsTaken) { f.legsTaken = true; this.props.legsLamp?.destroy(); this.give('legs_animal', t(SAY.thawDone)); }
        else if (this.r.thawStartedAt && !f.thawed) this.say(t(SAY.thawWait));
        else this.say(t(SAY.lamp));
        break;
      case 'door': this.say(t(SAY.door)); break;
      case 'stand': this.say(t(SAY.stand)); break;
      case 'trophies': this.say(t(SAY.trophies)); break;
      case 'drawer1': this.openCloseup(t(NAMES.drawer1), [
        ...(!f.buttons ? [{ icon: 'i_sewingBox', label: t(NAMES.sewingBox), take: () => { f.buttons = true; this.give('eyes_toy'); } }] : []),
        ...(!f.brush ? [{ icon: 'i_brush', label: t(NAMES.brush), take: () => { f.brush = true; this.give('brush'); } }] : []),
      ]); break;
      case 'drawer2': this.openCloseup(t(NAMES.drawer2), !f.screwdriver ? [{ icon: 'i_screwdriver', label: t(NAMES.screwdriver), take: () => { f.screwdriver = true; this.give('screwdriver'); } }] : []); break;
      case 'drawer3': this.openCloseup(t(NAMES.drawer3), !f.net ? [{ icon: 'i_net', label: t(NAMES.net), take: () => { f.net = true; this.give('net'); } }] : []); break;
      case 'fridge': this.openCloseup(t(NAMES.fridge), [
        ...(!f.cheese ? [{ icon: 'i_cheese', label: t(NAMES.cheese), take: () => { f.cheese = true; this.give('cheese'); } }] : []),
        ...(!f.frozen ? [{ icon: 'i_frozenLegs', label: t(NAMES.frozenLegs), take: () => { f.frozen = true; this.give('frozenLegs'); } }] : []),
      ]); break;
      case 'cage': if (f.cageOpened) this.say(t(SAY.cageEmpty)); else this.openCage(); break;
      case 'clock': this.openClock(); break;
    }
  }

  /** Применить предмет из лотка к объекту. */
  private useItem(hid: string, item: string): boolean {
    const f = this.r.flags;
    if (item === 'stool' && (hid === 'tree' || hid === 'treeTop' || hid === 'goat' || hid === 'cat' || hid === 'ball')) {
      this.remove('stool'); this.r.stoolAt = hid === 'goat' || hid === 'cat' ? 'goat' : 'tree';
      this.placeStool(); this.refreshStoolZone(); sfx.thud(); this.say(t(SAY.stoolPut)); saveRun(); return true;
    }
    if (item === 'brush' && hid === 'cat' && !f.catBrushed) { f.catBrushed = true; this.give('mane_animal', t(SAY.catBrush)); return true; }
    if (item === 'screwdriver' && hid === 'goat' && !f.goatHorn) {
      if (this.r.stoolAt !== 'goat') { this.say(t(SAY.goatHigh)); return true; }
      f.goatHorn = true; this.props.goatHorns?.destroy(); sfx.crunch(); this.give('horn_animal', t(SAY.goatTake)); return true;
    }
    if (item === 'screwdriver' && hid === 'clock') { this.openClock(); return true; }
    if (item === 'net' && hid === 'aquarium' && !f.fish) { f.fish = true; this.give('eyes_animal', t(SAY.aquariumTake)); return true; }
    if (item === 'cheese' && hid === 'trap' && !this.r.trapBaitedAt) {
      this.remove('cheese'); this.r.trapBaitedAt = this.r.playMs; const tr = HOT.trap;
      this.props.cheese = this.add.image(tr[0] + tr[2] / 2, tr[1] + tr[3] / 2, 'p_cheese').setDepth(20);
      this.say(t(SAY.trapBait)); saveRun(); return true;
    }
    if (item === 'frozenLegs' && hid === 'lamp' && !this.r.thawStartedAt) {
      this.remove('frozenLegs'); this.r.thawStartedAt = this.r.playMs; const lp = HOT.lamp;
      this.props.legsLamp = this.add.image(lp[0] + lp[2] / 2, lp[1] + lp[3] + 300, 'p_legsLamp').setDepth(45);
      this.say(t(SAY.thawStart)); saveRun(); return true;
    }
    return false;
  }

  private itemClick(id: string): void {
    if (id === 'knife') { this.openKnife(); return; }
    this.say(t(NAMES[id]));
  }

  // ---------------- сборка ----------------
  placedCount(): number { return ORDER.filter(s => this.r.placed[s]).length; }
  nextSlot(): Slot | null { return ORDER.find(s => !this.r.placed[s]) ?? null; }

  private tryPlace(part: string, wx: number, wy: number): void {
    const slot = partSlot(part); const need = this.nextSlot();
    if (slot !== need) { sfx.wrong(); this.say(t(TX.notByOrder)); return; }
    const a = this.unicorn.anchorWorld(slot);
    const d = Phaser.Math.Distance.Between(wx, wy, a.x, a.y);
    if (d > 150) { sfx.wrong(); this.say(t(TX.tooFar)); return; }
    let dx = 0, dy = 0, rot = 0;
    if (d > 10) {
      const k = Phaser.Math.Clamp((d - 10) / 140, 0, 1);
      dx = (wx - a.x) / d * 30 * k; dy = (wy - a.y) / d * 30 * k; rot = Math.sign(wx - a.x || 1) * 12 * k;
    }
    this.r.placed[slot] = { part, dx, dy, rot };
    this.remove(part);
    const img = this.unicorn.addLayer(slot, this.r.placed[slot]!);
    img.setScale(1.15); this.tweens.add({ targets: img, scale: 1, duration: 250, ease: 'Back.easeOut' });
    sfx.attach(); this.say(t(d > 10 ? TX.attachedCrooked : TX.attached));
    this.idleMs = 0;
    saveRun();
    this.escalate(true);
    if (!this.nextSlot()) this.finish();
  }

  /** Нарастание жути с каждой деталью. */
  private escalate(event: boolean): void {
    const n = this.placedCount();
    this.dark.setAlpha(Math.min(0.45, n * 0.055));
    this.unicorn.life = n / 8;
    startDrone(n);
    if (this.r.flags.headTurned) this.unicorn.headTurn = 12;
    if (!event) return;
    if (n === 5) {
      // Свет гаснет, единорог поворачивает голову к Софии.
      this.flash.setAlpha(1); sfx.scare();
      this.time.delayedCall(1400, () => { this.r.flags.headTurned = true; this.unicorn.headTurn = 12; saveRun(); this.tweens.add({ targets: this.flash, alpha: 0, duration: 500 }); });
    }
    if (n === 7) { sfx.thud(); this.time.delayedCall(500, () => sfx.thud()); this.cameras.main.shake(300, 0.004); }
  }

  private finish(): void {
    this.finishing = true;
    const ending = computeEnding(this.r.placed);
    stopLoop('tick');
    this.say(t(TX.insFinal));
    this.tweens.add({ targets: this.unicorn, x: this.unicorn.x + 4, yoyo: true, repeat: 12, duration: 40 });
    this.time.delayedCall(2200, () => fadeTo(this, 'Ending', { ending, placed: this.r.placed }, 1200));
  }

  // ---------------- подсказки ----------------
  private revealHint(): void {
    const slot = this.nextSlot();
    if (!slot || !STEP_SLOTS.includes(slot)) return;
    const rev = this.r.revealed[slot] ?? [];
    for (let i = 0; i < 3; i++) {
      if (rev.includes(i)) continue;
      if (this.r.obtained.includes(`${slot}_${KINDS[i]}`)) continue;
      if (i === 2 && !this.has('knife')) return; // про свою часть — только с ножом
      rev.push(i); this.r.revealed[slot] = rev; saveRun();
      this.say(t(TX.newHint)); sfx.drip();
      const ib = this.props.insIcon;
      this.tweens.add({ targets: ib, scale: 0.13, yoyo: true, repeat: 3, duration: 250 });
      return;
    }
  }

  // ---------------- оверлеи ----------------
  private openOverlay(objs: Phaser.GameObjects.GameObject[], onClose?: () => void): void {
    if (this.overlayClose) { const keep = new Set(objs); const prev = this.overlay ?? []; for (const o of prev) if (!keep.has(o)) o.destroy(); this.overlay = null; this.overlayClose = null; }
    this.hideTip();
    this.overlay = objs;
    this.overlayClose = () => { for (const o of objs) o.destroy(); this.overlay = null; this.overlayClose = null; Cursor.set('normal'); onClose?.(); };
  }
  private closeBtn(x: number, y: number): Phaser.GameObjects.Image {
    const b = this.add.image(x, y, 'closeBtn').setScrollFactor(0).setDepth(6000).setInteractive();
    b.on('pointerup', () => this.overlayClose?.()); b.on('pointerover', () => Cursor.set('hand')); b.on('pointerout', () => Cursor.set('normal'));
    return b;
  }
  private sag(o: Phaser.GameObjects.Components.Transform & Phaser.GameObjects.GameObject): void {
    if (this.r.cut.includes('tail')) { o.setAngle(-1.5); }
  }

  openLetter(): void {
    const d = dim(this, 0.75);
    const p = this.add.image(W / 2, H / 2, 'letter').setScrollFactor(0).setDepth(5001);
    const tx = txt(this, W / 2, H / 2 - 20, t(TX.letter), 34, '#2a2230', { fontFamily: FONT_HAND, align: 'left', wordWrap: { width: 740 }, lineSpacing: 8 }).setOrigin(0.5).setScrollFactor(0).setDepth(5002);
    const c = this.closeBtn(W / 2 + 400, H / 2 - 450);
    this.openOverlay([d, p, tx, c], () => { this.r.letterSeen = true; saveRun(); });
  }

  openInstruction(page = -1): void {
    const r = this.r;
    if (page < 0) page = r.insCoverSeen ? 1 : 0;
    const objs: Phaser.GameObjects.GameObject[] = [];
    const add = <T extends Phaser.GameObjects.GameObject>(o: T): T => { (o as unknown as Phaser.GameObjects.Components.ScrollFactor).setScrollFactor(0); (o as unknown as Phaser.GameObjects.Components.Depth).setDepth(5002); objs.push(o); return o; };
    objs.push(dim(this, 0.7));
    const book = add(this.add.image(W / 2, H / 2, 'book'));
    this.sag(book);
    const L = W / 2 - 400, R = W / 2 + 400, top = H / 2 - 400;
    const ink = '#2a2230', red = '#9c1d24';
    if (page === 0) {
      add(this.add.image(L, H / 2, 'cover'));
      add(txt(this, L, top + 200, t(TX.insTitle), 76, ink, { fontFamily: FONT_HAND })).setOrigin(0.5);
      add(txt(this, L, top + 300, t(TX.insSub), 34, ink, { wordWrap: { width: 560 } })).setOrigin(0.5);
      add(txt(this, L, top + 720, t(TX.insAge), 30, ink)).setOrigin(0.5);
      add(txt(this, L, top + 770, t(TX.insWarn), 26, ink)).setOrigin(0.5);
      add(txt(this, R, top + 40, t(TX.insIntro), 30, ink, { align: 'left', wordWrap: { width: 660 }, lineSpacing: 6 })).setOrigin(0.5, 0);
      add(txt(this, R, top + 430, t(TX.insRulesTitle), 36, ink)).setOrigin(0.5, 0);
      add(txt(this, R, top + 490, t(TX.insRules), 30, ink, { align: 'left', wordWrap: { width: 660 }, lineSpacing: 6 })).setOrigin(0.5, 0);
      r.insCoverSeen = true; saveRun();
    } else {
      if (this.placedCount() >= 5) add(this.add.image(W / 2, H / 2, 'bookStains'));
      add(txt(this, L, top, t(TX.insOrder), 40, ink)).setOrigin(0.5, 0);
      const cur = this.nextSlot();
      let y = top + 70;
      if (!r.placed.body || !r.placed.head) { add(txt(this, L, y, t(TX.insKitStep), 28, ink, { align: 'left', wordWrap: { width: 660 } })).setOrigin(0.5, 0); y += 80; }
      STEP_SLOTS.forEach((s, i) => {
        const col = i < 3 ? L : R; if (i === 3) y = top + 70;
        const done = !!r.placed[s];
        const st = add(txt(this, col, y, `${i + 1}. ${t(STEPS[s])}`, 28, done ? '#8a7f70' : ink, { align: 'left', wordWrap: { width: 660 }, fontStyle: s === cur ? 'bold' : 'normal' })).setOrigin(0.5, 0);
        y += st.height + 8;
        for (const hi of (r.revealed[s] ?? []).sort()) {
          const h = add(txt(this, col + 20, y, t(HINTS[s][hi]), 27, red, { fontFamily: FONT_HAND, align: 'left', wordWrap: { width: 620 } })).setOrigin(0.5, 0).setAngle(-1);
          y += h.height + 4;
        }
        y += 26;
      });
      if (!cur) add(txt(this, R, top + 760, t(TX.insFinal), 30, ink, { wordWrap: { width: 660 } })).setOrigin(0.5, 0);
    }
    // Листание
    const nav = (x: number, label: string, to: number) => {
      const b = add(txt(this, x, H / 2 + 420, label, 60, ink)).setOrigin(0.5).setInteractive();
      b.on('pointerup', () => { this.overlayClose?.(); this.openInstruction(to); });
    };
    if (page === 1) nav(L - 300, '‹', 0); else nav(R + 300, '›', 1);
    objs.push(this.closeBtn(W / 2 + 760, H / 2 - 440));
    this.openOverlay(objs);
  }

  private openCloseup(title: string, opts: Opt[]): void {
    if (!opts.length) { this.say(t(SAY.drawerEmpty)); return; }
    const objs: Phaser.GameObjects.GameObject[] = [dim(this, 0.6)];
    const add = <T extends Phaser.GameObjects.GameObject>(o: T): T => { (o as unknown as Phaser.GameObjects.Components.ScrollFactor).setScrollFactor(0); (o as unknown as Phaser.GameObjects.Components.Depth).setDepth(5002); objs.push(o); return o; };
    add(this.add.image(W / 2, H / 2, 'panelBig'));
    add(txt(this, W / 2, H / 2 - 360, title, 48)).setOrigin(0.5);
    opts.forEach((o, i) => {
      const x = W / 2 + (i - (opts.length - 1) / 2) * 360;
      const ic = add(this.add.image(x, H / 2 - 20, o.icon).setScale(2.4).setInteractive());
      add(txt(this, x, H / 2 + 150, o.label, 32, '#1e1a1d', { wordWrap: { width: 320 } })).setOrigin(0.5, 0);
      ic.on('pointerover', () => Cursor.set('hand')); ic.on('pointerout', () => Cursor.set('normal'));
      ic.on('pointerup', () => { this.overlayClose?.(); o.take(); });
    });
    objs.push(this.closeBtn(W / 2 + 700, H / 2 - 400));
    this.openOverlay(objs);
  }

  private openKnife(): void {
    const objs: Phaser.GameObjects.GameObject[] = [dim(this, 0.75)];
    const add = <T extends Phaser.GameObjects.GameObject>(o: T): T => { (o as unknown as Phaser.GameObjects.Components.ScrollFactor).setScrollFactor(0); (o as unknown as Phaser.GameObjects.Components.Depth).setDepth(5002); objs.push(o); return o; };
    add(this.add.image(W / 2, H / 2, 'panelPause').setScale(1.1, 1.25).setTint(0xe8d0c0));
    add(txt(this, W / 2, H / 2 - 370, t(TX.knifeTitle), 50, '#5c0e19', { fontFamily: FONT_HAND })).setOrigin(0.5);
    const opts = STEP_SLOTS.filter(s => !this.r.cut.includes(s));
    const cols = 2;
    opts.forEach((s, i) => {
      const x = W / 2 + ((i % cols) - 0.5) * 380, y = H / 2 - 230 + Math.floor(i / cols) * 130;
      const allowed = s !== 'heart' || this.nextSlot() === 'heart';
      const b = new Button(this, x, y, t(KNIFE_OPTIONS[s]), () => {
        if (!allowed) { this.say(t(SAY.heartNotYet)); return; }
        this.overlayClose?.(); this.cutPart(s);
      }, 0.75);
      b.setScrollFactor(0).setDepth(5003); if (!allowed) b.setAlpha(0.5);
      objs.push(b);
    });
    const c = new Button(this, W / 2, H / 2 + 330, t(TX.cancel), () => this.overlayClose?.(), 0.7);
    c.setScrollFactor(0).setDepth(5003); objs.push(c);
    this.openOverlay(objs);
  }

  private cutPart(s: Slot): void {
    this.paused = true;
    this.flash.setAlpha(1);
    sfx.cut();
    this.cameras.main.shake(400, 0.006);
    this.time.delayedCall(1800, () => {
      this.r.cut.push(s);
      this.give(`${s}_player`, t(SAY.cut));
      this.applyCut(s, true);
      this.tweens.add({ targets: this.flash, alpha: 0, duration: 900 });
      this.paused = false;
    });
  }

  /** Последствия отданной части. */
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
        const g = this.add.graphics().setScrollFactor(0).setDepth(2400);
        g.fillGradientStyle(0x000000, 0x000000, 0x000000, 0x000000, 0, 0.92, 0, 0.92); g.fillRect(W * 0.5, 0, W * 0.12, H);
        g.fillStyle(0x000000, 0.92); g.fillRect(W * 0.62, 0, W * 0.38, H);
        this.eyeShade = g;
        break;
      }
      case 'legs': Cursor.shake = 7; break;
      case 'heart': stopLoop('heart'); break;
    }
  }

  private openCage(): void {
    const objs: Phaser.GameObjects.GameObject[] = [dim(this, 0.6)];
    const add = <T extends Phaser.GameObjects.GameObject>(o: T): T => { (o as unknown as Phaser.GameObjects.Components.ScrollFactor).setScrollFactor(0); (o as unknown as Phaser.GameObjects.Components.Depth).setDepth(5002); objs.push(o); return o; };
    add(this.add.image(W / 2, H / 2, 'panelSmall').setScale(1.3, 1.5));
    add(txt(this, W / 2, H / 2 - 250, t(TX.codeTitle), 46)).setOrigin(0.5);
    const digits = [0, 0, 0];
    digits.forEach((_d, i) => {
      const x = W / 2 + (i - 1) * 170;
      add(this.add.image(x, H / 2 - 40, 'symCell'));
      const tx = add(txt(this, x, H / 2 - 40, '0', 90)).setOrigin(0.5).setInteractive();
      tx.on('pointerup', () => { digits[i] = (digits[i] + 1) % 10; tx.setText(String(digits[i])); sfx.click(); });
      tx.on('pointerover', () => Cursor.set('hand')); tx.on('pointerout', () => Cursor.set('normal'));
    });
    const ok = new Button(this, W / 2, H / 2 + 170, 'OK', () => {
      if (digits.join('') === CAGE_CODE) {
        this.overlayClose?.(); this.r.flags.cageOpened = true; stopLoop('chirp');
        const [gx, gy] = this.rectCenter('cage'); this.props.cageOpen = this.add.image(gx, gy, 'p_cageOpen').setDepth(20);
        this.give('heart_animal', t(SAY.cageOpen));
      } else { sfx.wrong(); this.say(t(TX.wrongCode)); }
    }, 0.7);
    ok.setScrollFactor(0).setDepth(5003); objs.push(ok);
    objs.push(this.closeBtn(W / 2 + 480, H / 2 - 300));
    this.openOverlay(objs);
  }

  private openClock(): void {
    const f = this.r.flags;
    const objs: Phaser.GameObjects.GameObject[] = [dim(this, 0.6)];
    const add = <T extends Phaser.GameObjects.GameObject>(o: T): T => { (o as unknown as Phaser.GameObjects.Components.ScrollFactor).setScrollFactor(0); (o as unknown as Phaser.GameObjects.Components.Depth).setDepth(5002); objs.push(o); return o; };
    add(this.add.image(W / 2, H / 2, 'panelBig'));
    add(txt(this, W / 2, H / 2 - 380, t(TX.clockTitle), 46)).setOrigin(0.5);
    const cx = W / 2 - 200, cy = H / 2 + 20, R = 260;
    const face = add(this.add.graphics());
    face.fillStyle(f.clockOpened ? 0x2a2230 : COL.paper, 1); face.fillCircle(cx, cy, R); face.lineStyle(14, COL.stickD, 1); face.strokeCircle(cx, cy, R);
    if (!f.clockOpened) {
      for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2 - Math.PI / 2; face.lineStyle(i % 3 ? 4 : 9, COL.ink, 1); face.lineBetween(cx + Math.cos(a) * (R - 40), cy + Math.sin(a) * (R - 40), cx + Math.cos(a) * (R - 12), cy + Math.sin(a) * (R - 12)); }
      // Стрелки: часовая и минутная, шаг — 1 час и 5 минут.
      const hands = { h: 0, m: 0 };
      const gH = add(this.add.graphics()); const gM = add(this.add.graphics());
      const drawHands = () => {
        gH.clear(); gM.clear();
        const ah = hands.h / 12 * Math.PI * 2 - Math.PI / 2, am = hands.m / 12 * Math.PI * 2 - Math.PI / 2;
        gH.lineStyle(18, COL.ink, 1); gH.lineBetween(cx, cy, cx + Math.cos(ah) * 140, cy + Math.sin(ah) * 140);
        gM.lineStyle(10, COL.accent, 1); gM.lineBetween(cx, cy, cx + Math.cos(am) * 215, cy + Math.sin(am) * 215);
      };
      drawHands();
      if (profile.authorStage === 2) {
        let which: 'h' | 'm' | null = null;
        const hit = add(this.add.zone(cx - R, cy - R, R * 2, R * 2).setOrigin(0).setInteractive());
        const angIdx = (p: Phaser.Input.Pointer) => { let a = Math.atan2(p.y - cy, p.x - cx) + Math.PI / 2; if (a < 0) a += Math.PI * 2; return Math.round(a / (Math.PI * 2) * 12) % 12; };
        hit.on('pointerdown', (p: Phaser.Input.Pointer) => { const dd = Math.hypot(p.x - cx, p.y - cy); which = dd > 170 ? 'm' : 'h'; });
        hit.on('pointermove', (p: Phaser.Input.Pointer) => { if (which && p.isDown) { hands[which] = angIdx(p); drawHands(); } });
        hit.on('pointerup', () => {
          which = null; sfx.tick();
          if (hands.h === AUTHOR_TIME.hour % 12 && hands.m === AUTHOR_TIME.minute / 5) this.authorKnock();
        });
        hit.on('pointerover', () => Cursor.set('hand')); hit.on('pointerout', () => Cursor.set('normal'));
      }
      if (this.has('screwdriver')) {
        const b = new Button(this, W / 2 + 420, H / 2 + 20, t(TX.openBack), () => {
          this.overlayClose?.(); f.clockOpened = true; stopLoop('tick');
          const [kx, ky] = this.rectCenter('clock'); this.props.clockOpen = this.add.image(kx, ky, 'p_clockOpen').setDepth(20);
          this.give('heart_toy', t(SAY.clockTake));
        }, 0.8);
        b.setScrollFactor(0).setDepth(5003); objs.push(b);
      }
    } else {
      add(txt(this, cx, cy, t(SAY.clockStopped), 40, '#f3e9d2')).setOrigin(0.5);
    }
    objs.push(this.closeBtn(W / 2 + 700, H / 2 - 400));
    this.openOverlay(objs);
  }

  /** Разгадка «Автора»: стук в дверь и выход в главное меню. */
  private authorKnock(): void {
    this.overlayClose?.();
    this.paused = true;
    profile.authorStage = 3; saveProfile();
    stopAllLoops();
    this.time.delayedCall(500, () => sfx.knock());
    this.cameras.main.pan(HOT.door[0] + 180, H / 2, 900, 'Sine.easeInOut');
    this.time.delayedCall(2600, () => fadeTo(this, 'Menu', undefined, 1200));
  }

  // ---------------- пауза ----------------
  private togglePause(): void {
    if (this.overlay) return;
    const objs: Phaser.GameObjects.GameObject[] = [dim(this, 0.7)];
    const p = this.add.image(W / 2, H / 2, 'panelPause').setScrollFactor(0).setDepth(5001); objs.push(p);
    objs.push(txt(this, W / 2, H / 2 - 250, t(TX.pause), 54).setOrigin(0.5).setScrollFactor(0).setDepth(5002));
    const mk = (y: number, s: string, fn: () => void) => { const b = new Button(this, W / 2, y, s, fn, 0.8); b.setScrollFactor(0).setDepth(5003); objs.push(b); };
    mk(H / 2 - 100, t(TX.resume), () => this.overlayClose?.());
    mk(H / 2 + 20, t(TX.toMenu), () => { this.overlayClose?.(); saveRun(); fadeTo(this, 'Menu'); });
    mk(H / 2 + 140, t(TX.menuExit), () => { saveRun(); if (isElectron) void native.quit(); else fadeTo(this, 'Menu'); });
    this.openOverlay(objs);
  }
}
