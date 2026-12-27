/**
 * Builds the self-hosted stock logos in public/logos.
 *
 * Marks are never hotlinked: a third party would then see every page view and
 * could swap a logo under us. They come from the issuer metadata that backs the
 * Uniswap-spec token list, which is the licensed route to a company mark.
 *
 * The issuer stamps its own arrow motif over every mark. Shipping that would put
 * another product's branding inside ours, so the SVG is taken rather than the
 * PNG and the motif is removed: it is a single known path, in its own group, in
 * every file that has one. What remains is the company's own tile, which the
 * issuer has already centred and sized identically across the set.
 *
 * Run: node scripts/build-logos.mjs
 */

import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const OUT_DIR = join(ROOT, 'public', 'logos')
const SOURCE = (symbol) => `https://xstocks-metadata.backed.fi/logos/tokens/${symbol}.svg`

/** Our listed symbol -> the issuer metadata symbol for the same underlying. */
const SYMBOLS = {
  NVDAB: 'NVDAx',
  TSLAB: 'TSLAx',
  AAPLB: 'AAPLx',
  MSFTB: 'MSFTx',
  GOOGLB: 'GOOGLx',
  METAB: 'METAx',
  SPYB: 'SPYx',
  QQQB: 'QQQx',
}

/** 2x of the largest place a logo is drawn, which is the 96px tile on a share card. */
const SIZE = 256

/** The motif is always this path, always alone in a trailing group. */
const MOTIF_PATH_START = 'M132.663 200H67.3383'

// A listed ticker with no logo would silently render as a grey tile, so the
// mismatch is caught here instead of in production.
const listed = [...(await readFile(join(ROOT, 'lib', 'config.ts'), 'utf8')).matchAll(/symbol: '(\w+)'/g)].map(
  (match) => match[1],
)
const missing = listed.filter((symbol) => !(symbol in SYMBOLS))
if (missing.length > 0) {
  throw new Error(`no logo source for listed tickers: ${missing.join(', ')}`)
}

await mkdir(OUT_DIR, { recursive: true })

for (const [symbol, source] of Object.entries(SYMBOLS)) {
  const response = await fetch(SOURCE(source))
  if (!response.ok) {
    throw new Error(`${symbol}: issuer returned ${response.status}, refusing to ship a gap`)
  }

  const svg = stripIssuerMotif(await response.text())
  const png = await sharp(Buffer.from(svg), { density: 900 })
    .resize(SIZE, SIZE, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .png({ compressionLevel: 9 })
    .toBuffer()

  await writeFile(join(OUT_DIR, `${symbol}.png`), png)
  console.log(`${symbol}  ${(png.length / 1024).toFixed(1)} kB`)
}

function stripIssuerMotif(svg) {
  return svg.replace(/<g[^>]*>((?:(?!<\/g>)[\s\S])*?)<\/g>/g, (group, contents) =>
    contents.includes(MOTIF_PATH_START) ? '' : group,
  )
}
