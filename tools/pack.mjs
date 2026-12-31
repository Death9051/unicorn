// Makes release/Unicorn-work.zip: one archive, unpack and play. Run after a build (npm run pack does both).
import { execFileSync } from 'node:child_process'
import { cpSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
const name = 'Unicorn work', dir = join('release', name), zip = join('release', 'Unicorn-work.zip')
rmSync('release', { recursive: true, force: true })
mkdirSync('release')
cpSync('node_modules/electron/dist', dir, { recursive: true })
renameSync(join(dir, 'electron.exe'), join(dir, name + '.exe'))
rmSync(join(dir, 'resources', 'default_app.asar'), { force: true })
for (const f of readdirSync(join(dir, 'locales'))) if (!['ru.pak', 'uk.pak', 'en-US.pak'].includes(f)) rmSync(join(dir, 'locales', f))
const app = join(dir, 'resources', 'app')
cpSync('dist', join(app, 'dist'), { recursive: true }); cpSync('electron', join(app, 'electron'), { recursive: true })
const { productName, version, main } = JSON.parse(readFileSync('package.json', 'utf8'))
writeFileSync(join(app, 'package.json'), JSON.stringify({ name: 'unicorn-work', productName, version, main }))
cpSync('ПРОЧТИ.txt', join(dir, 'ПРОЧТИ.txt'))
execFileSync('C:/Windows/System32/tar.exe', ['-a', '-c', '-f', 'Unicorn-work.zip', '--options', 'hdrcharset=UTF-8', name], { cwd: 'release', stdio: 'inherit' })
console.log(zip, Math.round(statSync(zip).size / 1e6) + ' MB')
