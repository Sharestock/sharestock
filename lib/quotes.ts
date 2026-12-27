import {
  FEE_BPS,
  JUPITER_QUOTE_URL,
  MAX_PRICE_IMPACT_BPS,
  SLIPPAGE_BPS,
  WSOL_MINT,
} from './config'

/**
 * Quoting through Jupiter, and the guard that refuses a bad route.
 *
 * The guard is the point of this module. A quote on its own tells you what you
 * would receive; it does not tell you whether that is a fair price. Jupiter
 * reports the price impact of the exact route it found, and a trade above the
 * ceiling is refused outright rather than executed at a bad rate.
 */

/** The raw Jupiter quote, passed unmodified to the swap-instructions endpoint. */
export type JupiterQuote = {
  inputMint: string
  outputMint: string
  inAmount: string
  outAmount: string
  otherAmountThreshold: string
  priceImpactPct: string
  routePlan: { swapInfo: { label: string } }[]
  [key: string]: unknown
}

export type QuoteOk = {
  ok: true
  amountIn: bigint
  amountOut: bigint
  /** amountOut reduced by the slippage tolerance. */
  minOut: bigint
  priceImpactBps: number
  route: { label: string }
  /** Handed back to Jupiter when building the swap instructions. */
  raw: JupiterQuote
}

export type QuoteBlocked = {
  ok: false
  reason: string
  /** Set when a route existed but was refused, as opposed to not existing at all. */
  priceImpactBps?: number
}

export type QuoteResult = QuoteOk | QuoteBlocked

/**
 * Quote `lamportsIn` of SOL into `mint`, refusing the trade outright when price
 * impact is above the ceiling.
 */
export async function quoteSolToToken(mint: string, lamportsIn: bigint): Promise<QuoteResult> {
  if (lamportsIn <= 0n) return { ok: false, reason: 'Enter an amount first.' }

  let quote: JupiterQuote
  try {
    const url =
      `${JUPITER_QUOTE_URL}?inputMint=${WSOL_MINT}&outputMint=${mint}` +
      `&amount=${lamportsIn}&slippageBps=${SLIPPAGE_BPS}&swapMode=ExactIn`
    const res = await fetch(url, { headers: { accept: 'application/json' } })
    const body = (await res.json()) as JupiterQuote & { error?: string }
    if (!res.ok || body.error || !body.outAmount) {
      return {
        ok: false,
        reason: 'No route with enough liquidity was found for this token, so the trade is refused.',
      }
    }
    quote = body
  } catch {
    return { ok: false, reason: 'Could not reach the network to find a swap route.' }
  }

  const priceImpactBps = Math.max(0, Number.parseFloat(quote.priceImpactPct || '0') * 10_000)

  if (priceImpactBps > MAX_PRICE_IMPACT_BPS) {
    return {
      ok: false,
      priceImpactBps,
      reason:
        `This trade would move the price by ${(priceImpactBps / 100).toFixed(1)}%, ` +
        `above the ${(MAX_PRICE_IMPACT_BPS / 100).toFixed(1)}% limit. ` +
        'The pool is too thin for this amount, so the transaction is refused rather than ' +
        'letting you lose the difference. Try a smaller amount.',
    }
  }

  return {
    ok: true,
    amountIn: BigInt(quote.inAmount),
    amountOut: BigInt(quote.outAmount),
    minOut: BigInt(quote.otherAmountThreshold),
    priceImpactBps,
    route: { label: quote.routePlan.map((r) => r.swapInfo.label).join(' + ') || 'Jupiter' },
    raw: quote,
  }
}

/**
 * The protocol fee is skimmed from the gross before swapping, so the amount
 * that reaches the pool is the gross divided by (1 + fee).
 */
export function netAfterFee(grossLamports: bigint, feeBps: number = FEE_BPS): bigint {
  return (grossLamports * 10_000n) / BigInt(10_000 + feeBps)
}

export function formatImpact(bps: number): string {
  if (bps < 1) return '<0.01%'
  return `${(bps / 100).toFixed(2)}%`
}
