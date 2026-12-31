// node tools/sheet.mjs out.png columns width file...   Puts screenshots side by side.
import sharp from 'sharp'
const [out, cols, w, ...files] = process.argv.slice(2)
const n = +cols, W = +w, H = Math.round(W * 9 / 16)
await sharp({ create: { width: n * (W + 8), height: Math.ceil(files.length / n) * (H + 8), channels: 3, background: '#f0f' } })
  .composite(await Promise.all(files.map(async (f, i) => ({ input: await sharp(f).resize(W, H).toBuffer(), left: i % n * (W + 8), top: Math.floor(i / n) * (H + 8) })))).png().toFile(out)
