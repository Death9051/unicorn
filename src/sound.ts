import Phaser from 'phaser'
import { settings } from './state'
import clips from './clips.json'

// clips.json: code -> [start seconds, length seconds, volume]; full recordings stay in public/audio
type Clip = [number, number, number]
const table = clips as unknown as Record<string, Clip>
export const audioFile = (k: string) => `audio/${k}.${k === 'music_room' ? 'wav' : 'ogg'}`
export const oneShots = Object.keys(table)
export const loops: Record<string, number> = { music_menu: 0.5, music_room: 0.45, amb_clock: 0.25, amb_wind: 0.2, music_creepy: 0.45, music_glade: 0.45, heartbeat: 0.06, breath: 3, // the heart is recorded very loud, the breath very quiet
  glade_birds: 0.3 }

export function sfx(scene: Phaser.Scene, key: string) {
  const c = table[key]
  if (!c || !settings.sfx || !scene.cache.audio.exists(key)) return
  const s = scene.sound.add(key)
  s.addMarker({ name: 'clip', start: c[0], duration: c[1] })
  s.once('complete', () => s.destroy())
  s.play('clip', { volume: c[2] * settings.sfx })
}

const playing = new Map<string, Phaser.Sound.WebAudioSound>()
export function setLoops(scene: Phaser.Scene, keys: string[]) {
  for (const [k, s] of playing) if (!keys.includes(k)) { s.stop(); s.destroy(); playing.delete(k) }
  for (const k of keys) if (!playing.has(k) && scene.cache.audio.exists(k)) {
    const s = scene.sound.add(k, { loop: true }) as Phaser.Sound.WebAudioSound
    playing.set(k, s); s.play()
  }
  applyVolume()
}
export function applyVolume() {
  for (const [k, s] of playing) s.setVolume(loops[k] * (k.startsWith('music') ? settings.music : settings.sfx))
}
