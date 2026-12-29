/**
 * Every brand-dependent value in the product lives here and nowhere else.
 *
 * Renaming the entire thing must stay a single edit to this file, so no page,
 * metadata block, API error string or share card may hardcode any of these values.
 */

function readBaseUrl(): string {
  const fromEnv = process.env.NEXT_PUBLIC_BASE_URL?.trim()
  if (fromEnv) return fromEnv.replace(/\/$/, '')
  if (process.env.NODE_ENV === 'production') return 'https://usesharestock.fun'
  return 'http://localhost:3000'
}

export const brand = {
  /** Product name as it appears in prose. */
  name: 'Sharestock',
  /** Wordmark text. Kept separate from `name` so the logo can be styled differently. */
  wordmark: 'sharestock',
  /** One-line description used in metadata and on the home page. */
  tagline: 'Send memecoins and stocks as easy as an SMS',
  /**
   * Longer description for social cards and the document description. Written so
   * it reads correctly regardless of what the product ends up being called.
   */
  description:
    'The trenches dried up. Send a memecoin or a stock as a single link. ' +
    'They claim it into their own wallet. No gas, no account.',

  /** Canonical origin, no trailing slash. Set NEXT_PUBLIC_BASE_URL in production. */
  baseUrl: readBaseUrl(),

  supportEmail: 'hello@sharestock.app',
  /** Social handle without the leading @. Empty string hides every social link. */
  socialHandle: 'sharestockfun',
  /** The only official Sharestock coin. */
  coinTicker: 'SHARESTOCK',
  coinMint: 'GZwR22zVxC3aVDJ6pUJzzBDZUXxHsQBGQcLbMKRHBU7z',
} as const

/** Absolute URL for a path, for share cards and metadata that cannot use relative links. */
export function absoluteUrl(path: string): string {
  return `${brand.baseUrl}${path.startsWith('/') ? path : `/${path}`}`
}

export const socialUrl = brand.socialHandle ? `https://x.com/${brand.socialHandle}` : null

/** Public source. Empty string hides every GitHub link. */
export const githubUrl = 'https://github.com/Sharestock/sharestock'
