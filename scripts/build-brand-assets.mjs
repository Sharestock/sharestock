/**
 * Renders the logo mark to the raster sizes that cannot be SVG.
 *
 * Geometry comes from lib/mark.mjs, the same module the React component uses, so
 * a change to the mark reaches the tab icon by re-running this rather than by
 * someone remembering to redraw a PNG.
 *
 * Run: node scripts/build-brand-assets.mjs
 */

import { mkdir, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'
import { markSvg } from '../lib/mark.mjs'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const MARK = '#FFFFFF'
const INK = '#141414'
const GRAPHITE = '#141414'

/**
 * The tab icon and PWA mark sit on a round ink plate, matching the X profile
 * picture. Apple touch icons stay a full-bleed square because iOS applies its
 * own mask and rejects transparency.
 */
const OUTPUTS = [
  { path: 'app/icon.png', size: 64, plate: 'circle', inset: 0.62 },
  { path: 'app/apple-icon.png', size: 180, plate: 'square', inset: 0.66 },
  { path: 'public/mark-512.png', size: 512, plate: 'circle', inset: 0.62 },
  { path: 'public/mark-gold.png', size: 512, plate: 'none', inset: 1 },
]

for (const output of OUTPUTS) {
  const inner = Math.round(output.size * output.inset)
  const svg = Buffer.from(markSvg(output.plate === 'none' ? GRAPHITE : MARK))
  const mark = await sharp(svg, { density: 2400 })
    .resize(inner, inner, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .png()
    .toBuffer()

  const half = output.size / 2
  const plateSvg =
    output.plate === 'circle'
      ? `<svg xmlns="http://www.w3.org/2000/svg" width="${output.size}" height="${output.size}"><circle cx="${half}" cy="${half}" r="${half}" fill="${INK}"/></svg>`
      : output.plate === 'square'
        ? `<svg xmlns="http://www.w3.org/2000/svg" width="${output.size}" height="${output.size}"><rect width="${output.size}" height="${output.size}" fill="${INK}"/></svg>`
        : null

  const offset = Math.round((output.size - inner) / 2)
  const layers = [{ input: mark, left: offset, top: offset }]
  if (plateSvg) layers.unshift({ input: Buffer.from(plateSvg), left: 0, top: 0 })

  const png = await sharp({
    create: {
      width: output.size,
      height: output.size,
      channels: 4,
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    },
  })
    .composite(layers)
    .png({ compressionLevel: 9 })
    .toBuffer()

  const full = join(ROOT, output.path)
  await mkdir(dirname(full), { recursive: true })
  await writeFile(full, png)
  console.log(`${output.path}  ${output.size}px  ${output.plate}  ${(png.length / 1024).toFixed(1)} kB`)
}
