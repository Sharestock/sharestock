import Image from 'next/image'
import Link from 'next/link'
import { CoinAddress } from '@/components/CoinAddress'
import { GitHubMark, LogoMark } from '@/components/Logo'
import { StockLogo } from '@/components/StockLogo'
import { brand, githubUrl } from '@/lib/brand'
import { ASSETS, CHAIN_NAME, EXPLORER_URL, MEMES, NATIVE_SYMBOL, STOCKS } from '@/lib/config'
import { formatUsd, getSolUsd, getStockPrice } from '@/lib/prices'

export const revalidate = 60

const EXAMPLE_USD = 25

export default async function HomePage() {
  const example = STOCKS[0]
  const [price, sol] = await Promise.all([getStockPrice(example), getSolUsd()])

  return (
    <div>
      <div className="relative overflow-hidden border-b border-line">
        <div className="ticker-track flex w-max py-3 text-12 text-dim">
          {[0, 1].map((half) => (
            <div
              key={half}
              className="flex shrink-0 gap-8 pr-8"
              aria-hidden={half === 1 ? true : undefined}
            >
              {Array.from({ length: 2 }, () => ASSETS)
                .flat()
                .map((stock, i) => (
                  <span
                    key={`${half}-${stock.symbol}-${i}`}
                    className="inline-flex items-center gap-2"
                  >
                    <StockLogo symbol={stock.symbol} size={16} className="rounded-sm" />
                    <span className="font-mono text-text">{stock.ticker}</span>
                    <span>on {CHAIN_NAME}</span>
                  </span>
                ))}
            </div>
          ))}
        </div>
      </div>

      <section className="relative mx-auto max-w-[1120px] px-5 pt-16 text-center sm:pt-24">
        <h1 className="mx-auto max-w-[16ch] text-44 font-normal text-balance sm:text-60">
          Send memecoins and stocks as easy as an SMS
        </h1>
        <p className="mx-auto mt-5 max-w-[48ch] text-17 text-dim">
          The trenches dried up. Liquidity is thin and almost no new traders are left. Time to
          onboard again. Pay with {NATIVE_SYMBOL}, send the link, and it lands in their wallet.
        </p>
        <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
          <Link
            href="/send"
            className="inline-flex h-11 items-center rounded-button bg-accent px-6 text-15 font-normal text-on-accent transition-colors duration-150 hover:bg-accent-hover"
          >
            Send a gift
          </Link>
          <Link
            href="/app"
            className="inline-flex h-11 items-center rounded-button bg-raised px-6 text-15 font-normal text-text transition-colors duration-150 hover:bg-line"
          >
            Get the app
          </Link>
          {githubUrl && (
            <a
              href={githubUrl}
              rel="noreferrer noopener"
              target="_blank"
              className="inline-flex h-11 items-center gap-2 rounded-button bg-raised px-5 text-15 font-normal text-text transition-colors duration-150 hover:bg-line"
            >
              <GitHubMark size={18} />
              GitHub
            </a>
          )}
        </div>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <Link href="/app" aria-label="Get the Android APK" className="transition-opacity duration-150 hover:opacity-85">
            <Image src="/badges/android-apk.svg" alt="Now on Android" width={162} height={48} className="h-11 w-auto" />
          </Link>
          <span aria-label="Coming soon on the App Store" className="opacity-55">
            <Image src="/badges/app-store-coming-soon.svg" alt="Coming soon on the App Store" width={162} height={48} className="h-11 w-auto" />
          </span>
        </div>
        <CoinAddress className="mt-6" />
      </section>

      <div className="mx-auto max-w-[1120px] px-5">
        <section className="mt-14 sm:mt-20">
          <div aria-hidden className="pointer-events-none mx-auto w-full max-w-[880px] select-none">
            <div className="overflow-hidden rounded-hero border border-line bg-surface">
              <div className="relative flex h-11 items-center border-b border-line bg-raised px-4">
                <span className="flex items-center gap-1.5">
                  <i className="size-2 rounded-full bg-dim/40" />
                  <i className="size-2 rounded-full bg-dim/40" />
                  <i className="size-2 rounded-full bg-dim/40" />
                </span>
                <span className="absolute left-1/2 flex -translate-x-1/2 items-center gap-1.5 rounded-button bg-canvas px-3 py-1 font-mono text-12 text-dim">
                  {brand.wordmark}/claim#•••••
                </span>
              </div>

              <div className="grid sm:grid-cols-2">
                <div className="border-b border-line p-6 sm:border-b-0 sm:border-r sm:p-8">
                  <p className="font-mono text-12 uppercase tracking-[0.12em] text-dim">You send</p>
                  <div className="mt-5 flex items-center gap-3.5">
                    <StockLogo symbol={example.symbol} size={40} className="rounded-card" />
                    <div className="text-left">
                      <p className="text-15 font-medium">{example.name}</p>
                      <p className="text-13 text-dim">
                        {price.ok ? `${formatUsd(price.usd)} a share` : 'price unavailable'}
                      </p>
                    </div>
                    <span className="ml-auto rounded-button bg-raised px-3 py-1.5 font-mono text-13">
                      ${EXAMPLE_USD}
                    </span>
                  </div>
                  <dl className="mt-6 space-y-3 border-t border-line pt-5 font-mono text-13">
                    <div className="flex justify-between">
                      <dt className="text-dim">you pay</dt>
                      <dd>
                        {sol.ok ? `≈ ${(EXAMPLE_USD / sol.usd).toFixed(4)} ${NATIVE_SYMBOL}` : '–'}
                      </dd>
                    </div>
                    <div className="flex justify-between">
                      <dt className="text-dim">they get</dt>
                      <dd>
                        {price.ok ? `≈ ${(EXAMPLE_USD / price.usd).toFixed(4)} ${example.ticker}` : '–'}
                      </dd>
                    </div>
                    <div className="flex justify-between">
                      <dt className="text-dim">you get back</dt>
                      <dd className="text-text">one link</dd>
                    </div>
                  </dl>
                </div>

                <div className="flex flex-col justify-center p-6 sm:p-8">
                  <p className="font-mono text-12 uppercase tracking-[0.12em] text-dim">They receive</p>
                  <div className="mt-5 text-left">
                    <p className="text-13 text-dim">You have been sent</p>
                    {price.ok ? (
                      <>
                        <p className="mt-1.5 text-30 font-normal">
                          {(EXAMPLE_USD / price.usd).toFixed(4)}{' '}
                          <span className="font-normal text-dim">{example.ticker}</span>
                        </p>
                        <p className="mt-1 text-13 text-dim">About {formatUsd(EXAMPLE_USD)} today</p>
                      </>
                    ) : (
                      <p className="mt-1 text-15 text-dim">
                        Live price unavailable, so sending is paused rather than mispriced.
                      </p>
                    )}
                  </div>
                  <div className="mt-6 flex h-11 items-center justify-center rounded-button bg-accent text-15 font-normal text-on-accent">
                    Claim it
                  </div>
                  <p className="mt-3 text-center text-12 text-dim">Their wallet. They pay no gas.</p>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section className="mt-24 sm:mt-32">
          <p className="text-center font-mono text-12 uppercase tracking-[0.14em] text-dim">How it works</p>
          <h2 className="mt-3 text-center text-30 font-normal">Three moves</h2>
          <ol className="mt-10 grid gap-3 sm:grid-cols-3">
            <li className="overflow-hidden rounded-hero border border-line bg-surface">
              <div aria-hidden className="flex h-32 items-center justify-center border-b border-line bg-raised">
                <div className="flex items-center gap-2">
                  <StockLogo symbol={MEMES[0].symbol} size={34} className="opacity-40" />
                  <span className="rounded-card p-0.5 ring-2 ring-text">
                    <StockLogo symbol={example.symbol} size={42} />
                  </span>
                  <StockLogo symbol={STOCKS[1].symbol} size={34} className="opacity-40" />
                </div>
              </div>
              <div className="p-5">
                <p className="font-mono text-12 text-dim">01</p>
                <h3 className="mt-2 font-medium">Pick a token</h3>
                <p className="mt-1.5 text-13 leading-[1.7] text-dim">
                  Listed memecoins and tokenized stocks with live liquidity on Solana. From $10 up.
                </p>
              </div>
            </li>
            <li className="overflow-hidden rounded-hero border border-line bg-surface">
              <div aria-hidden className="flex h-32 items-center justify-center border-b border-line bg-raised px-5">
                <div className="flex items-center gap-2 rounded-button border border-line bg-surface py-2 pl-3 pr-1.5">
                  <LogoMark size={14} className="shrink-0 text-text" />
                  <span className="font-mono text-12 text-dim">{brand.wordmark}/claim#f4a9</span>
                  <span className="rounded-button bg-accent px-2 py-1 text-12 font-normal text-on-accent">
                    Copy
                  </span>
                </div>
              </div>
              <div className="p-5">
                <p className="font-mono text-12 text-dim">02</p>
                <h3 className="mt-2 font-medium">Pay once, get a link</h3>
                <p className="mt-1.5 text-13 leading-[1.7] text-dim">
                  One {NATIVE_SYMBOL} payment buys the token and parks it. The link is the gift.
                </p>
              </div>
            </li>
            <li className="overflow-hidden rounded-hero border border-line bg-surface">
              <div aria-hidden className="flex h-32 flex-col items-center justify-center gap-2 border-b border-line bg-raised">
                <span className="flex h-9 items-center rounded-button bg-accent px-6 text-13 font-normal text-on-accent">
                  Claim it
                </span>
                <span className="font-mono text-12 text-dim">no gas, no account</span>
              </div>
              <div className="p-5">
                <p className="font-mono text-12 text-dim">03</p>
                <h3 className="mt-2 font-medium">They tap claim</h3>
                <p className="mt-1.5 text-13 leading-[1.7] text-dim">
                  The token moves into their wallet. Unopened gifts come back to you.
                </p>
              </div>
            </li>
          </ol>
        </section>

        <section className="mt-24 sm:mt-32">
          <p className="text-center font-mono text-12 uppercase tracking-[0.14em] text-dim">Listed</p>
          <h2 className="mt-3 text-center text-30 font-normal">What you can send</h2>
          <ul className="mt-10 divide-y divide-line overflow-hidden rounded-hero border border-line bg-surface">
            {ASSETS.map((stock) => (
              <li key={stock.symbol} className="flex items-center gap-4 px-5 py-4">
                <StockLogo symbol={stock.symbol} size={36} className="rounded-card" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-15 font-medium">{stock.ticker}</span>
                  <span className="block truncate text-12 text-dim">{stock.name}</span>
                </span>
                <span className="font-mono text-12 text-dim">{stock.symbol}</span>
              </li>
            ))}
          </ul>
          <p className="measure mx-auto mt-6 text-center text-13 text-dim">
            A short list that always works beats a long one that fails. Price impact is checked
            before anything is sent. If the pool cannot absorb the amount fairly, sending is blocked.
          </p>
        </section>

        <section className="mt-24 sm:mt-32">
          <p className="text-center font-mono text-12 uppercase tracking-[0.14em] text-dim">The trick</p>
          <h2 className="mt-3 text-center text-30 font-normal">The whole gift is in the link</h2>

          <div className="mt-10 overflow-hidden rounded-hero border border-line bg-surface">
            <div className="border-b border-line bg-raised px-6 py-10 sm:py-12">
              <p className="text-center font-mono text-15 tracking-tight break-all sm:text-22">
                <span className="text-dim">{brand.wordmark}.app/</span>
                <span className="font-medium">claim</span>
                <span className="mx-1.5 font-medium text-text sm:text-30">#</span>
                <span className="rounded-input bg-surface px-2 py-0.5 font-medium text-text">
                  f4a9…c1d8
                </span>
              </p>
            </div>
            <div className="grid divide-y divide-line sm:grid-cols-3 sm:divide-x sm:divide-y-0">
              <div className="p-6">
                <code className="rounded-input bg-raised px-1.5 py-0.5 font-mono text-12 text-dim">
                  {brand.wordmark}.app/claim
                </code>
                <h3 className="mt-3.5 font-medium">Goes to the server</h3>
                <p className="mt-1.5 text-13 leading-[1.7] text-dim">
                  Public and harmless. It only loads the page.
                </p>
              </div>
              <div className="p-6">
                <code className="rounded-input bg-raised px-1.5 py-0.5 font-mono text-12 font-medium text-text">
                  #
                </code>
                <h3 className="mt-3.5 font-medium">The fence</h3>
                <p className="mt-1.5 text-13 leading-[1.7] text-dim">
                  Browsers never send anything after this mark to any server.
                </p>
              </div>
              <div className="p-6">
                <code className="rounded-input bg-raised px-1.5 py-0.5 font-mono text-12 text-text">
                  f4a9…c1d8
                </code>
                <h3 className="mt-3.5 font-medium">The money</h3>
                <p className="mt-1.5 text-13 leading-[1.7] text-dim">
                  The key that unlocks the gift. Nobody without the link can touch it. Including us.
                </p>
              </div>
            </div>
          </div>

          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <div className="rounded-hero border border-line bg-surface p-6 sm:p-7">
              <h3 className="font-medium">Nothing gets stuck</h3>
              <p className="mt-1.5 text-13 leading-[1.7] text-dim">
                Until it is claimed, the token sits at the gift&apos;s own address. Keep the link and
                take it back whenever you like.
              </p>
              <div aria-hidden className="mt-8 select-none">
                <div className="relative">
                  <div className="absolute inset-x-1 top-[5px] h-px bg-line" />
                  <div className="absolute left-1 top-[5px] h-px w-1/4 bg-text" />
                  <div className="relative flex justify-between">
                    <span className="flex flex-col items-start gap-2.5">
                      <i className="size-[11px] rounded-full bg-positive" />
                      <span className="text-12 text-dim">Sent</span>
                    </span>
                    <span className="flex flex-col items-center gap-2.5">
                      <i className="size-[11px] rounded-full border-2 border-line bg-surface" />
                      <span className="text-12 text-dim">Unclaimed? Take it back</span>
                    </span>
                    <span className="flex flex-col items-end gap-2.5">
                      <i className="size-[11px] rounded-full border-2 border-line bg-surface" />
                      <span className="text-12 text-dim">Claimed, theirs</span>
                    </span>
                  </div>
                </div>
              </div>
            </div>
            <div className="rounded-hero border border-line bg-surface p-6 sm:p-7">
              <h3 className="font-medium">Check it yourself</h3>
              <p className="mt-1.5 text-13 leading-[1.7] text-dim">
                Every gift is a public address on {CHAIN_NAME}. Watch it on{' '}
                <a
                  href={EXPLORER_URL}
                  target="_blank"
                  rel="noreferrer noopener"
                  className="text-text underline underline-offset-4"
                >
                  Solscan
                </a>
                .
              </p>
              <div
                aria-hidden
                className="mt-6 select-none divide-y divide-line rounded-card border border-line font-mono text-12"
              >
                <p className="flex items-center justify-between px-4 py-2.5">
                  <span>Bought and parked</span>
                  <span className="text-dim">onchain</span>
                </p>
                <p className="flex items-center justify-between px-4 py-2.5">
                  <span>Held at the gift address</span>
                  <span className="text-dim">onchain</span>
                </p>
                <p className="flex items-center justify-between px-4 py-2.5">
                  <span>Claimed to their wallet</span>
                  <span className="text-dim">onchain</span>
                </p>
              </div>
            </div>
          </div>
        </section>
      </div>

      <section className="relative mt-24 border-t border-line sm:mt-32">
        <div className="relative mx-auto flex max-w-[1120px] flex-col items-center px-5 py-20 text-center sm:py-24">
          <h2 className="max-w-[16ch] text-30 font-normal text-balance sm:text-44">
            Send it like a text
          </h2>
          <p className="mt-4 text-15 text-dim">It takes about a minute.</p>
          <Link
            href="/send"
            className="mt-8 inline-flex h-11 items-center rounded-button bg-accent px-8 text-15 font-normal text-on-accent transition-colors duration-150 hover:bg-accent-hover"
          >
            Send a gift
          </Link>
        </div>
      </section>
    </div>
  )
}
