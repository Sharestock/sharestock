import { JUPITER_PRICE_URL, WSOL_MINT, type Stock } from './config'

/**
 * USD prices from Jupiter's price API, which derives them from live onchain
 * markets across every DEX it routes. One source, but the same source the swap
 * itself will execute against, so a display price and an execution price cannot
 * quietly diverge. The price-impact guard in quotes.ts is what protects the
 * trade itself.
 */

export type PriceResult = { ok: true; usd: number } | { ok: false; reason: string }

const CACHE_MS = 30_000
const cache = new Map<string, { at: number; result: PriceResult }>()

async function getUsdPrice(mint: string, label: string): Promise<PriceResult> {
  const cached = cache.get(mint)
  if (cached && Date.now() - cached.at < CACHE_MS) return cached.result

  let result: PriceResult
  try {
    const res = await fetch(`${JUPITER_PRICE_URL}?ids=${mint}`, {
      headers: { accept: 'application/json' },
    })
    if (!res.ok) throw new Error(`price API returned ${res.status}`)
    const body = (await res.json()) as Record<string, { usdPrice?: number }>
    const usd = body[mint]?.usdPrice
    if (typeof usd !== 'number' || !Number.isFinite(usd) || usd <= 0) {
      throw new Error('no usable price in the response')
    }
    result = { ok: true, usd }
  } catch {
    result = { ok: false, reason: `The live ${label} price is unavailable right now.` }
  }

  // Failures are cached briefly too, so an outage does not hammer the API.
  cache.set(mint, { at: Date.now(), result })
  return result
}

export async function getSolUsd(): Promise<PriceResult> {
  return getUsdPrice(WSOL_MINT, 'SOL')
}

export async function getStockPrice(stock: Stock): Promise<PriceResult> {
  return getUsdPrice(stock.mint, stock.ticker)
}

export async function getStockPrices(stocks: readonly Stock[]): Promise<Record<string, PriceResult>> {
  const results = await Promise.all(stocks.map((s) => getStockPrice(s)))
  return Object.fromEntries(stocks.map((s, i) => [s.symbol, results[i]]))
}

export function formatUsd(usd: number): string {
  if (!Number.isFinite(usd)) return '–'
  const digits = usd >= 1000 ? 0 : usd >= 1 ? 2 : usd >= 0.01 ? 4 : 8
  return usd.toLocaleString('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: digits,
    minimumFractionDigits: Math.min(digits, 2),
  })
}
