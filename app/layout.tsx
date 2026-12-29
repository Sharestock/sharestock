import type { Metadata } from 'next'
import Link from 'next/link'
import { GeistMono } from 'geist/font/mono'
import { GeistSans } from 'geist/font/sans'
import './globals.css'
import { brand, githubUrl, socialUrl } from '@/lib/brand'
import { GitHubMark, LogoMark, Wordmark } from '@/components/Logo'

export const metadata: Metadata = {
  metadataBase: new URL(brand.baseUrl),
  title: { default: `${brand.name} · ${brand.tagline}`, template: `%s · ${brand.name}` },
  description: brand.description,
  openGraph: {
    title: `${brand.name} · ${brand.tagline}`,
    description: brand.description,
    url: brand.baseUrl,
    siteName: brand.name,
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: `${brand.name} · ${brand.tagline}`,
    description: brand.description,
    ...(brand.socialHandle ? { creator: `@${brand.socialHandle}` } : {}),
  },
}

const NAV = [
  { href: '/send', label: 'Send' },
  { href: '/volume', label: 'Volume' },
  { href: '/app', label: 'App' },
  { href: '/how-it-works', label: 'How it works' },
  { href: '/docs', label: 'Docs' },
]

function XLogo({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zM17.083 19.77h1.833L7.084 4.126H5.117z" />
    </svg>
  )
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${GeistSans.variable} ${GeistMono.variable}`}>
      <body className="min-h-dvh overflow-x-clip">
        <div className="flex min-h-dvh flex-col">
          <header className="site-header relative z-20">
            <div className="relative mx-auto flex h-[60px] max-w-[1120px] items-center px-5">
              <Link href="/" aria-label={brand.name} className="rounded-input">
                <Wordmark />
              </Link>
              <nav className="absolute left-1/2 hidden -translate-x-1/2 items-center gap-1 sm:flex">
                {NAV.map((item) => (
                  <Link
                    key={item.href}
                    href={item.href}
                    className="rounded-button px-3 py-1.5 text-13 font-normal text-dim transition-colors duration-150 hover:text-text"
                  >
                    {item.label}
                  </Link>
                ))}
              </nav>
              {githubUrl && (
                <a
                  href={githubUrl}
                  rel="noreferrer noopener"
                  target="_blank"
                  aria-label={`${brand.name} on GitHub`}
                  className="ml-auto inline-flex h-8 w-8 items-center justify-center rounded-button text-dim transition-colors duration-150 hover:text-text"
                >
                  <GitHubMark />
                </a>
              )}
              {socialUrl && (
                <a
                  href={socialUrl}
                  rel="noreferrer noopener"
                  target="_blank"
                  aria-label={`${brand.name} on X`}
                  className={`${githubUrl ? 'ml-1' : 'ml-auto'} inline-flex h-8 w-8 items-center justify-center rounded-button text-dim transition-colors duration-150 hover:text-text`}
                >
                  <XLogo />
                </a>
              )}
              <Link
                href="/send"
                className={`inline-flex h-9 items-center rounded-button bg-accent px-[18px] text-13 font-normal text-on-accent transition-colors duration-150 hover:bg-accent-hover ${socialUrl ? 'ml-2' : 'ml-auto'}`}
              >
                Send
              </Link>
            </div>
          </header>

          <main className="w-full flex-1">{children}</main>

          <footer className="site-footer border-t border-line px-5 py-10">
            <div className="mx-auto max-w-[1120px]">
              <div className="flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
                <Link href="/" aria-label={brand.name} className="rounded-input">
                  <Wordmark />
                </Link>
                <nav className="flex flex-wrap items-center gap-x-6 gap-y-2 text-13 text-dim">
                  {NAV.map((item) => (
                    <Link
                      key={item.href}
                      href={item.href}
                      className="transition-colors duration-150 hover:text-text"
                    >
                      {item.label}
                    </Link>
                  ))}
                  <a
                    href={`mailto:${brand.supportEmail}`}
                    className="transition-colors duration-150 hover:text-text"
                  >
                    Support
                  </a>
                  {githubUrl && (
                    <a
                      href={githubUrl}
                      rel="noreferrer noopener"
                      target="_blank"
                      aria-label={`${brand.name} on GitHub`}
                      className="inline-flex items-center transition-colors duration-150 hover:text-text"
                    >
                      <GitHubMark size={14} />
                    </a>
                  )}
                  {socialUrl && (
                    <a
                      href={socialUrl}
                      rel="noreferrer noopener"
                      target="_blank"
                      aria-label={`${brand.name} on X`}
                      className="inline-flex items-center transition-colors duration-150 hover:text-text"
                    >
                      <XLogo size={14} />
                    </a>
                  )}
                </nav>
              </div>
              <p className="mt-8 flex items-center gap-2 border-t border-line pt-6 text-12 text-dim">
                <LogoMark size={13} className="shrink-0 text-text" />
                <span>
                  {brand.name}. Tokens carry real risk.{' '}
                  <Link href="/how-it-works#risk" className="text-text underline underline-offset-4">
                    Read the disclaimer
                  </Link>
                  .
                </span>
              </p>
            </div>
          </footer>
        </div>
      </body>
    </html>
  )
}
