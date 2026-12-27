import type { Metadata } from 'next'
import { ClaimClient } from './ClaimClient'
import { absoluteUrl, brand } from '@/lib/brand'
import { findStock } from '@/lib/config'

/**
 * Share card metadata comes from query parameters, never from the fragment. The
 * fragment holds the claim key and is invisible to this server by design, so the
 * card can describe the gift but can never leak the means to take it.
 */
export async function generateMetadata({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}): Promise<Metadata> {
  const params = await searchParams
  const first = (key: string) => {
    const value = params[key]
    return Array.isArray(value) ? value[0] : value
  }

  const symbol = first('s')
  const amount = first('a')
  const from = first('f')
  const stock = symbol ? findStock(symbol) : undefined

  const title = stock ? `You've been sent ${stock.name}` : `A gift is waiting for you`
  const description = stock
    ? `${amount ? `$${amount} of ` : ''}${stock.name} (${stock.ticker}), claimable into your own wallet. No gas, no signup.`
    : brand.description

  const og = new URLSearchParams()
  if (symbol) og.set('s', symbol)
  if (amount) og.set('a', amount)
  if (from) og.set('f', from)
  const image = absoluteUrl(`/api/og?${og.toString()}`)

  return {
    title,
    description,
    openGraph: { title, description, images: [{ url: image, width: 1200, height: 630 }], type: 'website' },
    twitter: { card: 'summary_large_image', title, description, images: [image] },
  }
}

export default function ClaimPage() {
  return (
    <div className="mx-auto w-full max-w-[520px] px-5 py-16 sm:py-24">
      <ClaimClient />
    </div>
  )
}
