import Image from 'next/image'
import { findStock } from '@/lib/config'

/**
 * A company mark, self-hosted. Anything not on the listed set — a custom token,
 * say — falls back to a neutral tile with its ticker, never to a broken image.
 */
export function StockLogo({
  symbol,
  size = 40,
  className = '',
}: {
  symbol: string
  size?: number
  className?: string
}) {
  const known = findStock(symbol)
  const box = `shrink-0 overflow-hidden rounded-input ${className}`

  if (!known) {
    return (
      <span
        className={`${box} inline-flex items-center justify-center border border-line bg-raised font-semibold text-dim`}
        style={{ width: size, height: size, fontSize: Math.max(9, Math.round(size / 3.6)) }}
        aria-hidden
      >
        {symbol.slice(0, 4).toUpperCase()}
      </span>
    )
  }

  return (
    <Image
      src={`/logos/${known.symbol}.png`}
      alt=""
      width={size}
      height={size}
      className={box}
      style={{ width: size, height: size }}
    />
  )
}
