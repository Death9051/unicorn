// Графика-заглушка, нарисованная кодом. Каждая текстура потом заменяется файлом художника
// с тем же ключом (см. docs/sprites.md, docs/ui.md).
import Phaser from 'phaser';

export const COL = {
  ink: 0x1e1a1d, paper: 0xf3e9d2, paperD: 0xd9c9a8, accent: 0xb3242f, lamp: 0xffe3a3,
  plush: 0xf6ebd9, plushD: 0xdccbb0, pink: 0xf2b8c6, pinkD: 0xd68fa3, yarn: 0xc9b3e6, yarnD: 0xa08bc4,
  button: 0x6e9cc9, buttonD: 0x4a719b, gold: 0xf5d06b, goldD: 0xd4a93c, stick: 0xb88a5a, stickD: 0x8c6239,
  brass: 0xc9a24d, brassD: 0x8f6f2a, fur: 0xd98c4a, furD: 0xa9622e, rat: 0xc9a0a0, ratD: 0x9a7272,
  chick: 0xe6b84a, chickD: 0xb88a2a, goat: 0x8c7a64, goatD: 0x5e503f, fishEye: 0xe3e6df, fishEyeD: 0xa9b1ac, fishRing: 0xd8c46a,
  bird: 0x8e2333, birdD: 0x5e1622, skin: 0xe8c3a8, skinD: 0xc99b82, skinDD: 0x9c6e5e,
  hair: 0x7e4a44, hairL: 0xa86e5e, hairD: 0x5a2f30, iris: 0x7e8f7a, irisL: 0xa3b09c, irisD: 0x5b6b5a,
  white: 0xeee8dc, whiteD: 0xcfc6b6, meat: 0xb5434a, meatD: 0x7a2430, sinew: 0xdcd3c0, sinewD: 0xb3a58e,
  bone: 0xede3cc, boneD: 0xc7b693, blood: 0xa3162a, bloodD: 0x5c0e19, metal: 0x9aa3ad, metalD: 0x6b737c,
  night: 0x1f2a3a, grass: 0x4f7a3a, grassD: 0x355a26,
};

type G = Phaser.GameObjects.Graphics;
type V = { x: number; y: number };
const v = (x: number, y: number): V => ({ x, y });

// Простой детерминированный генератор, чтобы «дрожание» кадров было одинаковым между запусками.
function rng(seed: number) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }

/** Неровный многоугольник «от руки» по прямоугольнику со скруглением. */
function wobblyRect(x: number, y: number, w: number, h: number, r: number, seed: number, j = 2.5): V[] {
  const R = rng(seed); const pts: V[] = [];
  const corner = (cx: number, cy: number, a0: number) => { for (let i = 0; i <= 4; i++) { const a = a0 + (i / 4) * Math.PI / 2; pts.push(v(cx + Math.cos(a) * r + (R() - .5) * j, cy + Math.sin(a) * r + (R() - .5) * j)); } };
  const edge = (x0: number, y0: number, x1: number, y1: number) => { const n = Math.max(2, Math.floor(Math.hypot(x1 - x0, y1 - y0) / 40)); for (let i = 1; i < n; i++) pts.push(v(x0 + (x1 - x0) * i / n + (R() - .5) * j, y0 + (y1 - y0) * i / n + (R() - .5) * j)); };
  corner(x + w - r, y + r, -Math.PI / 2); edge(x + w, y + r, x + w, y + h - r);
  corner(x + w - r, y + h - r, 0); edge(x + w - r, y + h, x + r, y + h);
  corner(x + r, y + h - r, Math.PI / 2); edge(x, y + h - r, x, y + r);
  corner(x + r, y + r, Math.PI); edge(x + r, y, x + w - r, y);
  return pts;
}

function shape(g: G, pts: V[], fill: number, line = 5, lineCol = COL.ink, alpha = 1): void {
  g.fillStyle(fill, alpha); g.fillPoints(pts as Phaser.Types.Math.Vector2Like[], true);
  if (line > 0) { g.lineStyle(line, lineCol, 1); g.strokePoints(pts as Phaser.Types.Math.Vector2Like[], true, true); }
}
function ell(g: G, x: number, y: number, rx: number, ry: number, fill: number, line = 5): void {
  g.fillStyle(fill, 1); g.fillEllipse(x, y, rx * 2, ry * 2);
  if (line > 0) { g.lineStyle(line, COL.ink, 1); g.strokeEllipse(x, y, rx * 2, ry * 2); }
}
function circ(g: G, x: number, y: number, r: number, fill: number, line = 5): void { ell(g, x, y, r, r, fill, line); }
function curve(g: G, pts: V[], width: number, col: number, outline = true): void {
  const sp = new Phaser.Curves.Spline(pts.map(p => new Phaser.Math.Vector2(p.x, p.y)));
  const P = sp.getPoints(48);
  if (outline) { g.lineStyle(width + 6, COL.ink, 1); g.strokePoints(P, false); }
  g.lineStyle(width, col, 1); g.strokePoints(P, false);
}
function heartShape(cx: number, cy: number, s: number): V[] {
  const pts: V[] = [];
  for (let i = 0; i < 40; i++) { const t = (i / 40) * Math.PI * 2; const x = 16 * Math.pow(Math.sin(t), 3); const y = -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)); pts.push(v(cx + x * s, cy + y * s)); }
  return pts;
}

// ---------------- Единорог: детали на общем холсте 600×600 ----------------
export const U_SIZE = 600;
/** Точки крепления деталей на холсте единорога (вокруг них же поворот при кривой установке). */
export const ANCHOR: Record<string, V> = {
  body: v(330, 330), head: v(165, 180), mane: v(225, 215), tail: v(470, 320),
  horn: v(150, 110), eyes: v(158, 165), legs: v(330, 455), heart: v(300, 335),
};
const BOUNDS: Record<string, [number, number, number, number]> = {
  body: [185, 250, 295, 165], head: [85, 110, 190, 215], mane: [185, 130, 140, 210], tail: [440, 285, 150, 175],
  horn: [95, 25, 110, 130], eyes: [112, 135, 100, 62], legs: [205, 370, 255, 195], heart: [248, 282, 104, 104],
};

function drawLeg(g: G, x: number, kind: string, back: boolean): void {
  const top = 385, bot = 545, dx = back ? 6 : -6;
  if (kind === 'toy') {
    shape(g, [v(x - 9, top), v(x + 9, top), v(x + 7 + dx, bot), v(x - 9 + dx, bot)], back ? COL.stickD : COL.stick, 5);
    g.lineStyle(5, COL.ink, 1); g.lineBetween(x + 4, top + 60, x + 22, top + 40); g.lineBetween(x - 3, top + 105, x - 20, top + 90);
  } else if (kind === 'animal') {
    shape(g, [v(x - 10, top), v(x + 10, top), v(x + 6 + dx, bot - 15), v(x - 6 + dx, bot - 15)], back ? COL.chickD : COL.chick, 5);
    for (const a of [-0.9, 0, 0.9]) { const ex = x + dx + Math.sin(a) * 30, ey = bot + Math.cos(a) * 4; g.lineStyle(13, COL.ink, 1); g.lineBetween(x + dx, bot - 15, ex, ey); g.lineStyle(7, back ? COL.chickD : COL.chick, 1); g.lineBetween(x + dx, bot - 15, ex, ey); }
    g.lineStyle(3, COL.chickD, 1); for (let yy = top + 30; yy < bot - 20; yy += 18) g.lineBetween(x - 7, yy, x + 7, yy + 2);
  } else {
    shape(g, [v(x - 13, top), v(x + 13, top), v(x + 10 + dx, bot - 25), v(x - 10 + dx, bot - 25)], back ? COL.skinD : COL.skin, 5);
    shape(g, [v(x - 14 + dx, bot - 30), v(x + 14 + dx, bot - 30), v(x + 18 + dx, bot - 6), v(x - 18 + dx, bot - 6)], back ? COL.skinD : COL.skin, 5);
    g.lineStyle(4, COL.ink, 1); for (const f of [-10, -3, 4, 11]) g.lineBetween(x + dx + f, bot - 8, x + dx + f * 1.2, bot + 6);
    if (!back) { g.fillStyle(COL.meat, 1); g.fillEllipse(x, top + 4, 26, 10); }
  }
}

export function drawPart(g: G, part: string): void {
  const [slot, kind] = part.split('_');
  switch (slot) {
    case 'body':
      ell(g, 330, 330, 145, 78, COL.plush, 6);
      g.lineStyle(3, COL.plushD, 1); for (let x = 220; x < 440; x += 22) g.lineBetween(x, 300, x + 10, 302);
      ell(g, 300, 352, 60, 26, COL.plushD, 0);
      break;
    case 'head':
      shape(g, [v(200, 300), v(262, 290), v(222, 175), v(170, 190)], COL.plush, 6);
      ell(g, 165, 180, 68, 50, COL.plush, 6);
      ell(g, 112, 196, 34, 26, COL.plushD, 5);
      circ(g, 100, 192, 4, COL.ink, 0);
      shape(g, [v(195, 140), v(215, 100), v(225, 148)], COL.plush, 5);
      shape(g, [v(203, 138), v(214, 113), v(219, 142)], COL.pink, 0);
      break;
    case 'mane':
      if (kind === 'toy') { for (let i = 0; i < 7; i++) curve(g, [v(205 + i * 6, 135 + i * 22), v(232 + i * 8, 145 + i * 24), v(222 + i * 9, 170 + i * 24), v(245 + i * 8, 185 + i * 22)], 9, i % 2 ? COL.yarn : COL.yarnD); }
      else if (kind === 'animal') { for (let i = 0; i < 8; i++) { const x = 212 + i * 9, y = 140 + i * 20; shape(g, [v(x - 12, y), v(x + 30, y - 6), v(x + 18, y + 26), v(x + 2, y + 18)], i % 2 ? COL.fur : COL.furD, 4); } }
      else {
        shape(g, [v(200, 128), v(245, 120), v(275, 300), v(240, 310), v(214, 230)], COL.skin, 5);
        g.lineStyle(4, COL.blood, 1); g.strokePoints([v(200, 128), v(214, 230), v(240, 310)] as Phaser.Types.Math.Vector2Like[], false);
        for (let i = 0; i < 9; i++) curve(g, [v(210 + i * 6, 130 + i * 20), v(240 + i * 7, 140 + i * 22), v(232 + i * 8, 172 + i * 22), v(256 + i * 7, 190 + i * 21)], 8, i % 3 === 0 ? COL.hairL : i % 3 === 1 ? COL.hair : COL.hairD);
      }
      break;
    case 'tail':
      if (kind === 'toy') { for (let i = 0; i < 4; i++) curve(g, [v(462, 312), v(505 + i * 6, 300 + i * 10), v(540, 350 + i * 8), v(520 + i * 8, 420 + i * 10), v(560 + i * 6, 445)], 10, i % 2 ? COL.yarn : COL.yarnD); }
      else if (kind === 'animal') { curve(g, [v(462, 316), v(520, 310), v(560, 360), v(540, 420), v(585, 455)], 9, COL.rat); g.lineStyle(2, COL.ratD, 1); for (let i = 0; i < 10; i++) { const px = 470 + i * 11, py = 315 + Math.sin(i * 0.6) * 18 + i * 12; g.lineBetween(px - 3, py - 5, px + 3, py + 5); } }
      else { curve(g, [v(462, 316), v(512, 300), v(552, 352), v(530, 418), v(575, 452)], 12, COL.sinew); curve(g, [v(468, 318), v(512, 306), v(548, 352)], 3, COL.sinewD, false); circ(g, 462, 316, 9, COL.meat, 4); circ(g, 575, 452, 9, COL.meat, 4); g.fillStyle(COL.blood, 1); g.fillCircle(578, 470, 5); }
      break;
    case 'horn':
      if (kind === 'toy') { shape(g, [v(135, 140), v(178, 132), v(128, 32)], COL.gold, 5); g.lineStyle(4, COL.goldD, 1); for (let i = 1; i < 5; i++) { const t = i / 5; g.lineBetween(135 + (128 - 135) * t, 140 - 108 * t, 178 + (128 - 178) * t + 4, 132 - 100 * t); } }
      else if (kind === 'animal') { const pts = [v(130, 140), v(176, 132), v(170, 95), v(150, 60), v(120, 38), v(110, 46), v(130, 72), v(140, 105)]; shape(g, pts, COL.goat, 5); g.lineStyle(4, COL.goatD, 1); for (let i = 0; i < 5; i++) g.lineBetween(134 + i * 2, 125 - i * 18, 170 - i * 4, 120 - i * 16); }
      else { const pts = [v(132, 140), v(170, 134), v(160, 90), v(140, 50), v(115, 30), v(104, 40), v(124, 64), v(140, 100)]; shape(g, pts, COL.bone, 5); circ(g, 110, 34, 12, COL.bone, 5); g.lineStyle(3, COL.boneD, 1); g.lineBetween(150, 128, 128, 70); g.fillStyle(COL.meat, 1); g.fillEllipse(152, 138, 34, 10); }
      break;
    case 'eyes':
      if (kind === 'toy') { for (const [x, y, r] of [[150, 165, 17], [186, 157, 12]] as const) { circ(g, x, y, r, COL.button, 5); g.fillStyle(COL.ink, 1); for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) g.fillCircle(x + a * r * 0.33, y + b * r * 0.33, r * 0.14); } }
      else if (kind === 'animal') { for (const [x, y, r] of [[150, 165, 18], [187, 157, 12]] as const) { circ(g, x, y, r, COL.fishEye, 5); g.lineStyle(4, COL.fishRing, 1); g.strokeCircle(x, y, r * 0.62); circ(g, x, y, r * 0.42, COL.ink, 0); circ(g, x - r * 0.3, y - r * 0.3, r * 0.15, 0xffffff, 0); } }
      else { for (const [x, y, r] of [[150, 165, 19], [187, 157, 13]] as const) { ell(g, x, y, r * 1.2, r, COL.white, 5); g.lineStyle(2, COL.blood, 1); g.lineBetween(x - r, y, x - r * 0.4, y + 3); g.lineBetween(x + r, y - 2, x + r * 0.5, y + 4); circ(g, x + 2, y, r * 0.62, COL.iris, 0); circ(g, x + 2, y, r * 0.36, COL.irisD, 0); circ(g, x + 2, y, r * 0.22, COL.ink, 0); circ(g, x - 2, y - 4, r * 0.12, COL.irisL, 0); } }
      break;
    case 'legs':
      for (const x of [380, 420]) drawLeg(g, x, kind, true);
      for (const x of [245, 285]) drawLeg(g, x, kind, false);
      break;
    case 'heart':
      if (kind === 'toy') {
        const R = 32; const pts: V[] = []; for (let i = 0; i < 24; i++) { const a = i / 24 * Math.PI * 2, rr = i % 2 ? R : R + 12; pts.push(v(300 + Math.cos(a) * rr, 335 + Math.sin(a) * rr)); }
        shape(g, pts, COL.brass, 5); circ(g, 300, 335, 12, COL.brassD, 4); g.lineStyle(5, COL.ink, 1); g.lineBetween(300, 335, 300, 300);
      } else if (kind === 'animal') { shape(g, heartShape(300, 335, 1.7), COL.bird, 5); g.lineStyle(3, COL.birdD, 1); g.lineBetween(295, 312, 302, 345); }
      else { shape(g, heartShape(300, 335, 2.6), COL.meat, 5); g.lineStyle(5, COL.meatD, 1); g.lineBetween(290, 300, 300, 350); g.lineBetween(312, 310, 322, 330); curve(g, [v(285, 296), v(280, 276), v(292, 262)], 6, COL.meatD); }
      break;
  }
}

// ---------------- Инструменты (иконки 96×96) ----------------
function drawTool(g: G, id: string): void {
  switch (id) {
    case 'knife': shape(g, [v(10, 70), v(62, 22), v(72, 30), v(26, 78)], COL.metal, 4); shape(g, [v(62, 22), v(86, 6), v(90, 12), v(72, 30)], COL.ink, 3); break;
    case 'brush': shape(g, [v(12, 50), v(64, 30), v(70, 46), v(18, 66)], COL.stick, 4); g.lineStyle(3, COL.ink, 1); for (let i = 0; i < 6; i++) g.lineBetween(20 + i * 8, 52 - i * 3, 22 + i * 8, 40 - i * 3); shape(g, [v(64, 34), v(90, 26), v(92, 34), v(68, 44)], COL.stickD, 4); break;
    case 'screwdriver': shape(g, [v(10, 74), v(34, 50), v(46, 62), v(22, 86)], COL.accent, 4); shape(g, [v(38, 54), v(80, 12), v(86, 18), v(44, 60)], COL.metal, 4); break;
    case 'net': g.lineStyle(6, COL.ink, 1); g.lineBetween(14, 84, 52, 46); g.lineStyle(4, COL.stick, 1); g.lineBetween(14, 84, 52, 46); circ(g, 64, 34, 24, COL.metal, 4); g.lineStyle(2, COL.ink, 0.7); for (let i = -2; i <= 2; i++) { g.lineBetween(52 + i * 6, 14, 52 + i * 6, 54); g.lineBetween(42, 34 + i * 6, 88, 34 + i * 6); } break;
    case 'cheese': shape(g, [v(12, 70), v(84, 70), v(84, 46), v(30, 22)], COL.gold, 4); circ(g, 50, 56, 6, COL.goldD, 0); circ(g, 68, 52, 4, COL.goldD, 0); break;
    case 'frozenLegs': shape(g, [v(20, 20), v(76, 20), v(80, 80), v(16, 80)], 0xcfe6f2, 4); g.lineStyle(7, COL.chick, 1); g.lineBetween(36, 30, 40, 68); g.lineBetween(58, 30, 54, 68); break;
    case 'stool': shape(g, [v(16, 30), v(80, 30), v(80, 42), v(16, 42)], COL.stick, 4); g.lineStyle(6, COL.stickD, 1); g.lineBetween(24, 42, 18, 86); g.lineBetween(72, 42, 78, 86); g.lineBetween(40, 42, 38, 80); g.lineBetween(56, 42, 58, 80); break;
  }
}

// ---------------- Символы для «Автора» (120×120) ----------------
export const SYMBOLS = ['spiral', 'eye', 'moon', 'key', 'cross', 'star', 'drop', 'hand'] as const;
export const SYMBOL_POLY = 'spiral', SYMBOL_SHAKE = 'eye', SYMBOL_LOGO = 'moon';
export function drawSymbol(g: G, id: string, col = COL.ink): void {
  g.lineStyle(8, col, 1);
  switch (id) {
    case 'spiral': { const pts: V[] = []; for (let i = 0; i < 80; i++) { const a = i * 0.25, r = 4 + i * 0.6; pts.push(v(60 + Math.cos(a) * r, 60 + Math.sin(a) * r)); } g.strokePoints(pts as Phaser.Types.Math.Vector2Like[], false); break; }
    case 'eye': g.strokeEllipse(60, 60, 96, 52); g.fillStyle(col, 1); g.fillCircle(60, 60, 14); break;
    case 'moon': g.beginPath(); g.arc(60, 60, 42, Phaser.Math.DegToRad(50), Phaser.Math.DegToRad(310), false); g.strokePath(); g.beginPath(); g.arc(84, 60, 32, Phaser.Math.DegToRad(118), Phaser.Math.DegToRad(242), false); g.strokePath(); break;
    case 'key': g.strokeCircle(36, 60, 20); g.lineBetween(56, 60, 104, 60); g.lineBetween(90, 60, 90, 78); g.lineBetween(102, 60, 102, 74); break;
    case 'cross': g.lineBetween(60, 14, 60, 106); g.lineBetween(26, 44, 94, 44); break;
    case 'star': { const pts: V[] = []; for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 20 : 48; pts.push(v(60 + Math.cos(a) * r, 62 + Math.sin(a) * r)); } g.strokePoints(pts as Phaser.Types.Math.Vector2Like[], true); break; }
    case 'drop': g.strokePoints([v(60, 12), v(88, 66), v(84, 88), v(60, 104), v(36, 88), v(32, 66)] as Phaser.Types.Math.Vector2Like[], true); break;
    case 'hand': g.strokeRoundedRect(34, 56, 52, 48, 10); for (let i = 0; i < 4; i++) g.lineBetween(40 + i * 13, 56, 40 + i * 13, 18 + Math.abs(i - 1.5) * 6); g.lineBetween(86, 74, 104, 58); break;
  }
}

// ---------------- генерация текстур ----------------
function tex(scene: Phaser.Scene, key: string, w: number, h: number, draw: (g: G) => void): void {
  const g = scene.make.graphics({ x: 0, y: 0 }, false);
  draw(g); g.generateTexture(key, w, h); g.destroy();
}

function fitDraw(scene: Phaser.Scene, key: string, size: number, b: [number, number, number, number], draw: (g: G) => void): void {
  const g = scene.make.graphics({ x: 0, y: 0 }, false); draw(g);
  const s = Math.min((size - 12) / b[2], (size - 12) / b[3]);
  g.setScale(s);
  const rt = scene.make.renderTexture({ width: size, height: size }, false);
  rt.draw(g, (size - b[2] * s) / 2 - b[0] * s, (size - b[3] * s) / 2 - b[1] * s);
  rt.saveTexture(key); g.destroy();
}

export const PARTS: string[] = ['body_toy', 'head_toy'];
for (const s of ['mane', 'tail', 'horn', 'eyes', 'legs', 'heart']) for (const k of ['toy', 'animal', 'player']) PARTS.push(`${s}_${k}`);
export const TOOLS = ['knife', 'brush', 'screwdriver', 'net', 'cheese', 'frozenLegs', 'stool'];

export function makeTextures(scene: Phaser.Scene): void {
  // Детали единорога и их иконки
  for (const p of PARTS) {
    tex(scene, 'u_' + p, U_SIZE, U_SIZE, g => drawPart(g, p));
    fitDraw(scene, 'i_' + p, 96, BOUNDS[p.split('_')[0]], g => drawPart(g, p));
  }
  for (const id of TOOLS) tex(scene, 'i_' + id, 96, 96, g => drawTool(g, id));
  tex(scene, 'i_sewingBox', 96, 96, g => { shape(g, wobblyRect(10, 30, 76, 46, 8, 3), COL.pink); circ(g, 30, 52, 8, COL.button, 3); circ(g, 56, 50, 6, COL.button, 3); });

  // Кнопки: 3 кадра дрожащей линии, обычная и при наведении
  for (let i = 0; i < 3; i++) {
    tex(scene, 'btn' + i, 420, 110, g => shape(g, wobblyRect(8, 8, 404, 94, 22, 11 + i * 7, 4), COL.paper, 5));
    tex(scene, 'btnH' + i, 420, 110, g => shape(g, wobblyRect(8, 8, 404, 94, 22, 11 + i * 7, 4), COL.lamp, 5));
  }
  // Панели
  const panel = (key: string, w: number, h: number, fill = COL.paper) => tex(scene, key, w, h, g => shape(g, wobblyRect(6, 6, w - 12, h - 12, 26, w + h, 4), fill, 5));
  panel('panelSettings', 1100, 760); panel('panelPause', 800, 700); panel('panelSmall', 800, 450); panel('panelBig', 1500, 900);
  panel('letter', 900, 1000); panel('trophyPlate', 600, 120, COL.lamp);
  tex(scene, 'tray', 1500, 170, g => shape(g, wobblyRect(6, 6, 1488, 158, 20, 77, 4), 0x3a2a24, 5, COL.ink, 0.92));
  tex(scene, 'book', 1600, 950, g => { shape(g, wobblyRect(6, 6, 1588, 938, 20, 51, 3), COL.paper, 5); g.lineStyle(4, COL.paperD, 1); g.lineBetween(800, 20, 800, 930); });
  tex(scene, 'bookStains', 1600, 950, g => { const R = rng(9); for (let i = 0; i < 14; i++) { g.fillStyle(i % 3 ? COL.bloodD : 0x6b4a3a, 0.18 + R() * 0.25); g.fillEllipse(80 + R() * 1440, 60 + R() * 830, 30 + R() * 160, 20 + R() * 90); } g.fillStyle(COL.blood, 0.35); for (let i = 0; i < 5; i++) g.fillRect(200 + R() * 1200, 0, 6 + R() * 6, 80 + R() * 300); });
  tex(scene, 'cover', 800, 950, g => { shape(g, wobblyRect(6, 6, 788, 938, 20, 61, 3), COL.pink, 5); shape(g, wobblyRect(90, 120, 620, 520, 30, 62, 3), COL.paper, 4); });
  tex(scene, 'closeBtn', 96, 96, g => { circ(g, 48, 48, 40, COL.paper, 5); g.lineStyle(8, COL.ink, 1); g.lineBetween(30, 30, 66, 66); g.lineBetween(66, 30, 30, 66); });
  tex(scene, 'lock', 96, 96, g => { g.lineStyle(10, COL.ink, 1); g.beginPath(); g.arc(48, 40, 20, Math.PI, 0, false); g.strokePath(); shape(g, wobblyRect(18, 40, 60, 46, 8, 5), COL.brass, 5); circ(g, 48, 62, 6, COL.ink, 0); });
  tex(scene, 'saveIcon', 96, 96, g => { shape(g, wobblyRect(14, 14, 68, 68, 8, 6), COL.paper, 5); g.fillStyle(COL.ink, 1); g.fillRect(30, 18, 34, 20); });
  tex(scene, 'sliderTrack', 520, 40, g => shape(g, wobblyRect(6, 12, 508, 16, 8, 8), COL.paperD, 4));
  tex(scene, 'sliderKnob', 64, 64, g => circ(g, 32, 32, 24, COL.accent, 5));
  tex(scene, 'toggleOn', 140, 70, g => { shape(g, wobblyRect(6, 8, 128, 54, 26, 21), COL.lamp, 5); circ(g, 100, 35, 20, COL.accent, 5); });
  tex(scene, 'toggleOff', 140, 70, g => { shape(g, wobblyRect(6, 8, 128, 54, 26, 22), COL.paperD, 5); circ(g, 40, 35, 20, COL.metal, 5); });
  tex(scene, 'socket', 140, 70, g => { shape(g, wobblyRect(6, 8, 128, 54, 26, 23), 0x2a2230, 5); g.fillStyle(COL.ink, 1); g.fillCircle(30, 35, 5); g.fillCircle(110, 35, 5); });
  // Курсоры
  tex(scene, 'cur_normal', 64, 64, g => shape(g, [v(6, 4), v(44, 34), v(26, 36), v(34, 56), v(26, 60), v(18, 40), v(6, 50)], COL.paper, 4));
  tex(scene, 'cur_hand', 64, 64, g => { shape(g, wobblyRect(14, 28, 34, 30, 8, 4, 1), COL.paper, 4); for (let i = 0; i < 4; i++) shape(g, wobblyRect(14 + i * 8.5, 10 + (i === 1 ? -6 : 0), 8, 26, 4, 30 + i, 0.5), COL.paper, 3); });
  tex(scene, 'cur_hold', 64, 64, g => { shape(g, wobblyRect(12, 22, 40, 34, 10, 8, 1), COL.paper, 4); g.lineStyle(3, COL.ink, 1); for (let i = 1; i < 4; i++) g.lineBetween(12 + i * 10, 22, 12 + i * 10, 34); });
  tex(scene, 'cur_turn', 64, 64, g => shape(g, [v(8, 22), v(36, 22), v(36, 8), v(60, 32), v(36, 56), v(36, 42), v(8, 42)], COL.lamp, 4));
  // Символы
  for (const s of SYMBOLS) tex(scene, 'sym_' + s, 120, 120, g => drawSymbol(g, s));
  tex(scene, 'symCell', 160, 160, g => shape(g, wobblyRect(8, 8, 144, 144, 18, 91), COL.paperD, 5));
  // Предметы в комнате
  tex(scene, 'p_box', 370, 320, g => { shape(g, [v(20, 90), v(340, 70), v(350, 300), v(30, 310)], COL.pink, 6); shape(g, [v(10, 70), v(350, 48), v(355, 100), v(15, 120)], COL.pinkD, 6); g.lineStyle(18, COL.accent, 1); g.lineBetween(185, 60, 190, 305); shape(g, [v(150, 40), v(190, 62), v(230, 36), v(222, 72), v(160, 74)], COL.accent, 5); });
  tex(scene, 'p_boxOpen', 370, 320, g => { shape(g, [v(20, 110), v(340, 90), v(350, 300), v(30, 310)], COL.pink, 6); shape(g, [v(30, 120), v(330, 102), v(332, 140), v(34, 156)], 0x3a2a24, 0); shape(g, [v(330, 92), v(368, 20), v(362, 70), v(342, 150)], COL.pinkD, 5); });
  tex(scene, 'p_scarf', 90, 490, g => { curve(g, [v(46, 6), v(40, 120), v(52, 240), v(40, 360), v(48, 470)], 34, COL.yarn); g.lineStyle(3, COL.yarnD, 1); for (let y = 40; y < 470; y += 30) g.lineBetween(28, y, 62, y + 6); });
  tex(scene, 'p_ball', 90, 90, g => { circ(g, 45, 45, 34, COL.yarn, 5); curve(g, [v(20, 30), v(50, 50), v(70, 30)], 3, COL.yarnD, false); curve(g, [v(18, 56), v(46, 66), v(74, 54)], 3, COL.yarnD, false); });
  tex(scene, 'p_treeTop', 60, 100, g => shape(g, [v(14, 94), v(46, 94), v(30, 6)], COL.gold, 4));
  tex(scene, 'p_goatHorns', 180, 130, g => { for (const x of [55, 125]) shape(g, [v(x - 14, 125), v(x + 14, 125), v(x + 30, 60), v(x + 6, 10), v(x - 4, 20), v(x + 10, 60)], COL.goat, 5); });
  tex(scene, 'p_knife', 330, 135, g => { shape(g, [v(20, 110), v(220, 30), v(236, 46), v(40, 126)], COL.metal, 5); shape(g, [v(220, 30), v(310, 6), v(318, 22), v(236, 46)], COL.ink, 4); });
  tex(scene, 'p_stool', 220, 280, g => { shape(g, wobblyRect(10, 20, 200, 34, 10, 5), COL.stick, 5); for (const x of [30, 80, 140, 190]) { g.lineStyle(12, COL.ink, 1); g.lineBetween(x, 54, x + (x < 110 ? -8 : 8), 270); g.lineStyle(6, COL.stickD, 1); g.lineBetween(x, 54, x + (x < 110 ? -8 : 8), 270); } });
  tex(scene, 'p_cheese', 70, 50, g => shape(g, [v(6, 44), v(64, 44), v(64, 26), v(20, 6)], COL.gold, 4));
  tex(scene, 'p_rat', 130, 70, g => { ell(g, 60, 42, 40, 22, 0x8a8076, 4); circ(g, 100, 38, 14, 0x8a8076, 4); curve(g, [v(20, 44), v(4, 30), v(10, 10)], 4, COL.rat); });
  tex(scene, 'p_legsLamp', 120, 60, g => { g.lineStyle(14, COL.ink, 1); g.lineBetween(14, 40, 104, 30); g.lineStyle(9, COL.chick, 1); g.lineBetween(14, 40, 104, 30); g.lineStyle(14, COL.ink, 1); g.lineBetween(20, 52, 110, 46); g.lineStyle(9, COL.chick, 1); g.lineBetween(20, 52, 110, 46); });
  tex(scene, 'p_clockOpen', 160, 160, g => { circ(g, 80, 80, 74, 0x2a2230, 5); circ(g, 80, 80, 10, COL.metal, 3); });
  tex(scene, 'p_cageOpen', 140, 140, g => { g.lineStyle(5, COL.ink, 1); g.strokeRect(10, 10, 120, 120); g.fillStyle(COL.night, 0.6); g.fillRect(10, 10, 120, 120); });
  tex(scene, 'p_drawerOpen', 320, 110, g => { shape(g, [v(0, 20), v(320, 20), v(310, 108), v(10, 108)], COL.stickD, 5); g.fillStyle(0x2a1d18, 1); g.fillRect(16, 26, 288, 40); });
  for (const [e, c] of [['soulless', COL.plush], ['chimera', COL.fur], ['unicorn', COL.meat]] as const) tex(scene, 'p_trophy_' + e, 64, 90, g => { shape(g, wobblyRect(8, 66, 48, 20, 4, 2), COL.brass, 4); ell(g, 32, 42, 20, 16, c, 4); shape(g, [v(26, 28), v(32, 4), v(38, 28)], COL.gold, 3); });
  // Полянка: рука из земли
  tex(scene, 'hand_full', 90, 170, g => { shape(g, [v(30, 168), v(60, 168), v(58, 80), v(32, 80)], COL.skin, 5); shape(g, wobblyRect(18, 46, 54, 44, 12, 7, 1), COL.skin, 5); for (let i = 0; i < 4; i++) shape(g, wobblyRect(20 + i * 13, 6 + Math.abs(i - 1.5) * 6, 11, 44, 5, 40 + i, 0.5), COL.skin, 4); });
  tex(scene, 'hand_stump', 90, 170, g => { shape(g, [v(30, 168), v(60, 168), v(58, 96), v(32, 96)], COL.skin, 5); ell(g, 45, 96, 15, 7, COL.meat, 4); g.fillStyle(COL.blood, 1); g.fillCircle(40, 112, 4); g.fillCircle(52, 124, 3); });
  tex(scene, 'drip', 16, 40, g => { g.fillStyle(COL.blood, 1); g.fillEllipse(8, 26, 12, 22); g.fillRect(5, 0, 6, 20); });
  tex(scene, 'sign', 420, 300, g => { g.lineStyle(14, COL.ink, 1); g.lineBetween(210, 160, 210, 296); g.lineStyle(8, COL.stickD, 1); g.lineBetween(210, 160, 210, 296); shape(g, wobblyRect(10, 10, 400, 160, 14, 33), COL.stick, 6); });
  tex(scene, 'px', 4, 4, g => { g.fillStyle(0xffffff, 1); g.fillRect(0, 0, 4, 4); });
}
