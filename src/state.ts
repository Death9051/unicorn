// Состояние игры и сохранения. В Electron — файлы в папке save/ рядом с exe,
// в браузере (разработка) — localStorage.

export type Kind = 'toy' | 'animal' | 'player';
export type Slot = 'body' | 'head' | 'mane' | 'tail' | 'horn' | 'eyes' | 'legs' | 'heart';
export type Ending = 'soulless' | 'chimera' | 'unicorn';

/** Порядок установки: туловище и голова из набора, затем шаги инструкции. */
export const ORDER: Slot[] = ['body', 'head', 'mane', 'tail', 'horn', 'eyes', 'legs', 'heart'];
export const STEP_SLOTS: Slot[] = ['mane', 'tail', 'horn', 'eyes', 'legs', 'heart'];
export const KINDS: Kind[] = ['toy', 'animal', 'player'];

export interface Placed { part: string; dx: number; dy: number; rot: number }

export interface Run {
  letterSeen: boolean;
  insCoverSeen: boolean;
  boxOpened: boolean;
  inventory: string[];
  placed: Partial<Record<Slot, Placed>>;
  obtained: string[];          // все когда-либо полученные детали
  cut: Slot[];                 // какие части отдала София
  flags: Record<string, boolean>;
  stoolAt: 'room' | 'inv' | 'tree' | 'goat';
  trapBaitedAt: number;        // время (мс игры), когда положили сыр; 0 — нет
  thawStartedAt: number;       // когда положили лапы под лампу; 0 — нет
  revealed: Partial<Record<Slot, number[]>>; // какие подсказки уже проявились
  playMs: number;
}

export interface Profile {
  lang: 'ru' | 'ua';
  langChosen: boolean;
  volMusic: number;
  volSfx: number;
  flicker: boolean;
  shakeFake: boolean;
  shakeToggles: number;
  shakeFallen: boolean;
  trophies: Partial<Record<Ending, boolean>>;
  polyanka: null | { ending: Ending; placed: Partial<Record<Slot, Placed>> };
  unicornLeft: boolean;
  authorStage: 0 | 1 | 2 | 3;  // 0 — закрыт, 1 — символы, 2 — часы, 3 — открыт
}

export const AUTHOR_TIME = { hour: 3, minute: 40 };
export const CAGE_CODE = '413';

export function newRun(): Run {
  return {
    letterSeen: false, insCoverSeen: false, boxOpened: false,
    inventory: [], placed: {}, obtained: [], cut: [], flags: {},
    stoolAt: 'room', trapBaitedAt: 0, thawStartedAt: 0, revealed: {}, playMs: 0,
  };
}

function defaultProfile(): Profile {
  const sys = (navigator.language || 'ru').toLowerCase();
  return {
    lang: sys.startsWith('uk') ? 'ua' : 'ru', langChosen: false,
    volMusic: 0.7, volSfx: 0.8, flicker: true,
    shakeFake: true, shakeToggles: 0, shakeFallen: false,
    trophies: {}, polyanka: null, unicornLeft: false, authorStage: 0,
  };
}

// ---------- мост к Electron ----------
interface NativeApi {
  saveStatus(): Promise<{ ok: boolean; dir: string }>;
  read(name: string): Promise<string | null>;
  write(name: string, data: string): Promise<boolean>;
  remove(name: string): Promise<boolean>;
  setFullscreen(on: boolean): Promise<boolean>;
  isFullscreen(): Promise<boolean>;
  quit(): Promise<boolean>;
}
declare global { interface Window { native?: NativeApi } }

const browserNative: NativeApi = {
  async saveStatus() { return { ok: true, dir: 'localStorage' }; },
  async read(n) { try { return localStorage.getItem('unicorn:' + n); } catch { return null; } },
  async write(n, d) { try { localStorage.setItem('unicorn:' + n, d); return true; } catch { return false; } },
  async remove(n) { try { localStorage.removeItem('unicorn:' + n); } catch { /* */ } return true; },
  async setFullscreen(on) {
    try { if (on) await document.documentElement.requestFullscreen(); else if (document.fullscreenElement) await document.exitFullscreen(); } catch { /* */ }
    return true;
  },
  async isFullscreen() { return !!document.fullscreenElement; },
  async quit() { return false; },
};
export const native: NativeApi = window.native ?? browserNative;
export const isElectron = !!window.native;

// ---------- загрузка / сохранение ----------
export let profile: Profile = defaultProfile();
export let run: Run | null = null;
export let saveOk = true;

export async function loadAll(): Promise<void> {
  const st = await native.saveStatus();
  saveOk = st.ok;
  const p = await native.read('profile');
  if (p) { try { profile = { ...defaultProfile(), ...JSON.parse(p) }; } catch { /* битый файл — начинаем заново */ } }
  const r = await native.read('run');
  if (r) { try { run = { ...newRun(), ...JSON.parse(r) }; } catch { run = null; } }
}

export function saveProfile(): void { void native.write('profile', JSON.stringify(profile)); }
export function saveProfileAsync(): Promise<boolean> { return native.write('profile', JSON.stringify(profile)); }
export function saveRun(): void { if (run) void native.write('run', JSON.stringify(run)); }
export function startNewRun(): Run { run = newRun(); saveRun(); return run; }
export function clearRun(): void { run = null; void native.remove('run'); }
export function hasRun(): boolean { return !!run && run.letterSeen; }

export function anyEnding(): boolean { return !!(profile.trophies.soulless || profile.trophies.chimera || profile.trophies.unicorn); }

// ---------- детали ----------
export function partSlot(part: string): Slot { return part.split('_')[0] as Slot; }
export function partKind(part: string): Kind { return part.split('_')[1] as Kind; }
export function isPart(id: string): boolean { return id.includes('_'); }

/** Концовка по большинству; ничья — решает сердце, иначе более жуткая. */
export function computeEnding(placed: Partial<Record<Slot, Placed>>): Ending {
  const cnt: Record<Kind, number> = { toy: 0, animal: 0, player: 0 };
  for (const s of ORDER) { const p = placed[s]; if (p) cnt[partKind(p.part)]++; }
  const max = Math.max(cnt.toy, cnt.animal, cnt.player);
  const top = KINDS.filter(k => cnt[k] === max);
  let k: Kind;
  if (top.length === 1) k = top[0];
  else {
    const h = placed.heart ? partKind(placed.heart.part) : null;
    if (h && top.includes(h)) k = h;
    else k = top.includes('player') ? 'player' : top.includes('animal') ? 'animal' : 'toy';
  }
  return k === 'toy' ? 'soulless' : k === 'animal' ? 'chimera' : 'unicorn';
}
