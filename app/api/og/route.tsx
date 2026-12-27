import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { ImageResponse } from 'next/og'
import { brand } from '@/lib/brand'
import { findStock } from '@/lib/config'
import { MARK_PATHS, MARK_VIEWBOX } from '@/lib/mark.mjs'

/**
 * Dynamic share cards for claim links.
 *
 * Everything rendered here comes from query parameters, which is deliberate: the
 * claim key lives in the URL fragment and never reaches this route, so a card can
 * describe a gift without ever being able to give it away. The sender label is
 * untrusted text and is truncated rather than trusted to be sane.
 *
 * The card is composed for 300px wide, which is how it actually appears in a
 * phone chat: one amount large enough to survive that, and nothing else
 * competing with it.
 */

const CANVAS = '#EDEDE8'
const LINE = '#D0D0C8'
const TEXT = '#292929'
const DIM = '#6F6F6E'
const ACCENT = '#141414'

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams
  const stock = findStock(params.get('s') ?? '')
  const amount = parseAmount(params.get('a'))
  const from = clean(params.get('f'))

  const [regular, semibold, logo] = await Promise.all([
    font('Geist-Regular.ttf'),
    font('Geist-SemiBold.ttf'),
    stock ? logoDataUri(stock.symbol) : Promise.resolve(null),
  ])

  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          background: CANVAS,
          color: TEXT,
          padding: '64px',
          fontFamily: 'Geist',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', color: ACCENT }}>
          <svg width="28" height="28" viewBox={MARK_VIEWBOX} fill={ACCENT} fillRule="evenodd">
            {MARK_PATHS.map((d) => (
              <path key={d} d={d} />
            ))}
          </svg>
          <span style={{ fontSize: 26, color: TEXT, fontWeight: 400 }}>{brand.wordmark}</span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '32px' }}>
          {logo && (
            // A rounded plate rather than a bare mark: every logo already carries
            // its own background, and the ring keeps the dark ones (Apple, Meta)
            // from dissolving into the canvas.
            /* eslint-disable-next-line @next/next/no-img-element -- satori renders to a raster, not to a DOM */
            <img
              src={logo}
              alt=""
              width={96}
              height={96}
              style={{ borderRadius: 20, border: `1px solid ${LINE}` }}
            />
          )}
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            <span style={{ fontSize: 30, color: DIM }}>
              {from ? `${from} sent you` : 'Someone sent you'}
            </span>
            <span style={{ fontSize: 96, fontWeight: 400, letterSpacing: '-0.02em', marginTop: 8 }}>
              {amount ? `$${amount}` : 'a gift'}
              {stock ? ` of ${stock.ticker}` : ''}
            </span>
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column' }}>
          <div style={{ display: 'flex', height: 2, background: ACCENT, width: 96, marginBottom: 24 }} />
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 26, color: DIM }}>
            <span>{stock ? stock.name : 'A token'}, claimable into your own wallet</span>
            <span>No gas</span>
          </div>
        </div>
      </div>
    ),
    {
      width: 1200,
      height: 630,
      fonts: [
        { name: 'Geist', data: regular, weight: 400, style: 'normal' },
        { name: 'Geist', data: semibold, weight: 600, style: 'normal' },
      ],
    },
  )
}

async function font(file: string): Promise<ArrayBuffer> {
  const path = join(process.cwd(), 'node_modules', 'geist', 'dist', 'fonts', 'geist-sans', file)
  const buffer = await readFile(path)
  return Uint8Array.from(buffer).buffer
}

/** Inlined, because the renderer cannot reach a relative URL and should not go out to the network. */
async function logoDataUri(symbol: string): Promise<string | null> {
  try {
    const buffer = await readFile(join(process.cwd(), 'public', 'logos', `${symbol}.png`))
    return `data:image/png;base64,${buffer.toString('base64')}`
  } catch {
    return null
  }
}

function parseAmount(raw: string | null): string | null {
  if (!raw) return null
  const value = Number(raw)
  if (!Number.isFinite(value) || value <= 0 || value > 1_000_000) return null
  return value % 1 === 0 ? value.toFixed(0) : value.toFixed(2)
}

function clean(raw: string | null): string | null {
  if (!raw) return null
  const stripped = raw.replace(/[^\w @.\-]/g, '').trim()
  if (!stripped) return null
  return stripped.length > 22 ? `${stripped.slice(0, 22)}…` : stripped
}