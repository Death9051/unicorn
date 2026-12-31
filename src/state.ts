interface Host { writable(): boolean; load(name: string): unknown; save(name: string, data: unknown): boolean; windowed(): void; quit(): void }
declare global { interface Window { host?: Host } }

// Without Electron (plain browser during development) nothing is kept between launches.
export const host: Host = window.host ?? { writable: () => true, load: () => null, save: () => true, windowed: () => {}, quit: () => {} }

export type StoolPlace = 'home' | 'tray' | 'tree' | 'goat'
export type Slot = 'mane' | 'tail' | 'horn' | 'eyes' | 'legs' | 'heart'
export interface Part { id: string }
export interface Game {
  parts: Partial<Record<Slot, Part>>
  code: [number, number, number]
  tray: string[]
  flags: Record<string, boolean>
  stool: StoolPlace
  /** digits left on the safe */
  dial: number[]
  /** how many hand-written hints of the manual have shown up under each step */
  hints: Partial<Record<Slot, number>>
}
const defaults = { lang: navigator.language.startsWith('uk') ? 'ua' : 'ru', music: 0.6, sfx: 0.8, flashing: true, shake: true, shakeClicks: 0 }
export const settings: typeof defaults = { ...defaults, ...(host.load('settings') as object | null) }
export const saveSettings = () => host.save('settings', settings)

export type Ending = 'soulless' | 'chimera' | 'unicorn'
/** Kept between games: how far "Author" is solved (0 lock, 1 clock, 2 open), trophies and the last finished unicorn (it lives on the glade). */
export const meta: { endings: Ending[]; last: { kind: Ending; parts: Game['parts'] } | null; gone: boolean; author: number } = { endings: [], last: null, gone: false, author: 0, ...(host.load('meta') as object | null) }
export const saveMeta = () => host.save('meta', meta)

/** What the clock of the workshop has to show to open "Author": positions of the hands, 0..11. */
export const AUTHOR_TIME = { hour: 3, minute: 8 }

export function newGame(): Game {
  const d = [1, 2, 3, 4, 5, 6, 7, 8, 9]
  const take = () => d.splice(Math.floor(Math.random() * d.length), 1)[0]
  return { code: [take(), take(), take()], parts: {}, tray: [], flags: {}, stool: 'home', dial: [1, 1, 1], hints: {} }
}
export function loadGame(): Game | null {
  const g = host.load('game') as Game | null
  return g && { ...g, parts: g.parts ?? {}, dial: g.dial ?? [1, 1, 1], hints: g.hints ?? {} } // older saves lack some of it
}
/** null = no game to continue */
export const saveGame = (g: Game | null) => host.save('game', g)
