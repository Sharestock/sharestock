/**
 * Builds the self-hosted wallet marks in public/wallets.
 *
 * Each mark comes from the wallet's own repository or CDN, so these are the
 * official assets rather than a redrawing. They are copied locally for the same
 * reason the stock logos are: a mark fetched at runtime is a third party
 * watching every page view.
 *
 * Wallets that are actually installed announce their own icon over EIP-6963 and
 * that is what the connect buttons use. These files are only for the onboarding
 * list, which by definition is shown to people who have none of them yet.
 *
 * Run: node scripts/build-wallet-marks.mjs
 */

import { mkdir, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'

const OUT_DIR = join(dirname(fileURLToPath(import.meta.url)), '..', 'public', 'wallets')

const MARKS = [
  {
    id: 'metamask',
    url: 'https://raw.githubusercontent.com/MetaMask/metamask-extension/develop/app/images/logo/metamask-fox.svg',
  },
  {
    id: 'trust',
    url: 'https://raw.githubusercontent.com/trustwallet/assets/master/blockchains/smartchain/assets/0x4B0F1812e5Df2A09796481Ff14017e6005508003/logo.png',
  },
  {
    // Binance ships this mark on a solid black plate, which would read as a grey
    // box on our canvas. The plate is dropped so the mark sits on the surface.
    id: 'binance',
    url: 'https://bin.bnbstatic.com/static/images/common/logo.png',
    dropBlackPlate: true,
  },
]

const SIZE = 128

await mkdir(OUT_DIR, { recursive: true })

for (const mark of MARKS) {
  const response = await fetch(mark.url)
  if (!response.ok) throw new Error(`${mark.id}: source returned ${response.status}`)

  let image = sharp(Buffer.from(await response.arrayBuffer()), { density: 600 })
  if (mark.dropBlackPlate) image = sharp(await removeBlackPlate(image))

  const png = await image
    .resize(SIZE, SIZE, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .png({ compressionLevel: 9 })
    .toBuffer()

  await writeFile(join(OUT_DIR, `${mark.id}.png`), png)
  console.log(`${mark.id}  ${(png.length / 1024).toFixed(1)} kB`)
}

/** Near-black is background here; the mark itself is saturated, so nothing of it is lost. */
async function removeBlackPlate(image) {
  const { data, info } = await image.ensureAlpha().raw().toBuffer({ resolveWithObject: true })
  for (let i = 0; i < data.length; i += info.channels) {
    if (data[i] < 40 && data[i + 1] < 40 && data[i + 2] < 40) data[i + 3] = 0
  }
  return sharp(data, { raw: { width: info.width, height: info.height, channels: info.channels } })
    .png()
    .toBuffer()
}
