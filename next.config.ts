import type { NextConfig } from 'next'

const nextConfig: NextConfig = {
  /**
   * The share card reads Geist as a TTF at request time, and a path built at
   * runtime is invisible to the bundler's file tracing. Without this the card
   * renders in a fallback font once deployed, which is the kind of thing nobody
   * notices until it is in someone's group chat.
   */
  outputFileTracingIncludes: {
    '/api/og': ['./node_modules/geist/dist/fonts/geist-sans/Geist-{Regular,SemiBold}.ttf'],
  },
  async rewrites() {
    return [
      {
        source: '/.well-known/assetlinks.json',
        destination: '/api/assetlinks',
      },
    ]
  },
  async headers() {
    return [
      {
        source: '/.well-known/assetlinks.json',
        headers: [{ key: 'Content-Type', value: 'application/json' }],
      },
    ]
  },
}

export default nextConfig
