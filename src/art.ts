// Графика игры: слои, выгруженные из PhotoCraft (tools/export_pcraft.py → public/assets/art).
import ATLAS_JSON from '../public/assets/art/atlas.json';
import ROOM_OFF_JSON from '../art/room_offsets.json';

/** код → [файл, x, y, w, h, порядок в файле] */
export const ATLAS = ATLAS_JSON as unknown as Record<string, [string, number, number, number, number, number]>;
const ROOM_OFF = ROOM_OFF_JSON as unknown as Record<string, number>;
export const ROOM_FILES = ['room_bg', 'room_left', 'room_center', 'room_right', 'room_desk'];

export interface Box { x: number; y: number; w: number; h: number; cx: number; cy: number; file: string; z: number }

/** Положение слоя: для комнаты — в панораме 4480×1080, для остального — в холсте 1920×1080. */
export function box(key: string): Box {
  const a = ATLAS[key];
  if (!a) throw new Error('Нет слоя ' + key);
  const off = ROOM_OFF[a[0]] ?? 0;
  const x = a[1] + off, y = a[2];
  return { x, y, w: a[3], h: a[4], cx: x + a[3] / 2, cy: y + a[4] / 2, file: a[0], z: a[5] };
}
export function has(key: string): boolean { return !!ATLAS[key]; }

export const COL = {
  ink: 0x1e1a1d, paper: 0xf3e9d2, accent: 0xb3242f, lamp: 0xffe3a3, white: 0xffffff, grey: 0xa8a8a8,
  grass: 0x4f7a3a, wood: 0x8c6239, fur: 0xd98c4a, night: 0x1f2a3a,
};

// Символы для «Автора»: настоящие — 01 (логотип), 02 (полянка), 03 (настройки).
export const SYMBOLS = ['symbol_01', 'symbol_02', 'symbol_03', 'symbol_04', 'symbol_05', 'symbol_06', 'symbol_07', 'symbol_08'];
export const SYMBOL_LOGO = 'symbol_01', SYMBOL_POLY = 'symbol_02', SYMBOL_SHAKE = 'symbol_03';

/** Иконка предмета или детали для лотка. */
export function iconKey(id: string): string {
  if (id.includes('_') && !id.startsWith('feet')) {
    const [slot, kind] = id.split('_');
    if (slot === 'legs') return `legs_${kind}_front`;
    return id;
  }
  if (id === 'stool') return 'stool';
  return 'item_' + id;
}
