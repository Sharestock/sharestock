'use client'

import { useEffect, useState } from 'react'
import { brand } from '@/lib/brand'

/** The coin's address, whole and ready to copy. */
export function CoinAddress({ className = '' }: { className?: string }) {
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    if (!copied) return
    const timer = setTimeout(() => setCopied(false), 1800)
    return () => clearTimeout(timer)
  }, [copied])

  async function copy() {
    try {
      await navigator.clipboard.writeText(brand.coinMint)
      setCopied(true)
    } catch {
      // The whole address is on the page, so it can still be selected by hand.
    }
  }

  return (
    <div
      className={`mx-auto flex w-fit max-w-full items-center gap-3 rounded-button border border-line bg-surface py-2 pl-4 pr-2 text-left ${className}`}
    >
      <span className="min-w-0">
        <span className="block text-12 text-dim">${brand.coinTicker}</span>
        <span className="block select-all break-all font-mono text-12 text-text sm:text-13">
          {brand.coinMint}
        </span>
      </span>
      <button
        type="button"
        onClick={copy}
        aria-label={`Copy the ${brand.coinTicker} address`}
        className="inline-flex h-8 w-[68px] shrink-0 items-center justify-center rounded-button bg-raised text-12 text-text transition-colors duration-150 hover:bg-line"
      >
        <span aria-live="polite">{copied ? 'Copied' : 'Copy'}</span>
      </button>
    </div>
  )
}
