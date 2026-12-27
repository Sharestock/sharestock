import type { Metadata } from 'next'
import { Warning } from '@/components/ui'
import { brand } from '@/lib/brand'
import {
  CHAIN_NAME,
  EXPLORER_URL,
  FEE_BPS,
  MAX_GIFT_USD,
  MAX_PRICE_IMPACT_BPS,
  MIN_GIFT_USD,
  NATIVE_SYMBOL,
  SLIPPAGE_BPS,
  ASSETS,
} from '@/lib/config'

export const metadata: Metadata = {
  title: 'How it works',
  description: 'What happens onchain when you send a gift, what it costs, and what can go wrong.',
}

/** Anchor targets for the pill row under the title. */
const SECTIONS = [
  { id: 'mechanics', label: 'The mechanics' },
  { id: 'guardrails', label: 'The guardrails' },
  { id: 'costs', label: 'What it costs' },
  { id: 'risk', label: 'The risks' },
]

export default function DocsPage() {
  return (
    <div className="mx-auto w-full max-w-[720px] px-5 pb-24 pt-14 sm:pt-20 [&_a]:underline [&_a]:underline-offset-4 [&_code]:text-text">
      <header className="text-center">
        <p className="font-mono text-12 uppercase tracking-[0.14em] text-dim">The manual</p>
        <h1 className="mt-3 text-30 font-normal sm:text-44">How it works</h1>
        <p className="mx-auto mt-4 max-w-[44ch] text-17 text-dim">
          The whole mechanism, including the parts that could cost you money.
        </p>
        <nav className="mt-8 flex flex-wrap items-center justify-center gap-2 [&_a]:no-underline">
          {SECTIONS.map((s) => (
            <a
              key={s.id}
              href={`#${s.id}`}
              className="rounded-button border border-line bg-surface px-4 py-1.5 text-13 font-medium text-dim transition-colors duration-150 hover:bg-raised hover:text-text"
            >
              {s.label}
            </a>
          ))}
        </nav>
      </header>

      {/* The short version, as a floating panel the rest of the page expands on. */}
      <div className="mt-14 rounded-hero border border-line bg-surface p-7 sm:p-9">
        <p className="text-12 font-medium uppercase tracking-[0.1em] text-dim">The short version</p>
        <p className="mt-3 text-17 leading-[1.65]">
          You pay in {NATIVE_SYMBOL}. In a single transaction it is swapped for a memecoin or a
          tokenized stock and parked at a brand new address on {CHAIN_NAME} that only your link can
          unlock. You get back that one link. Whoever opens it can move the token into their own
          wallet without paying anything.
        </p>
      </div>

      <div className="mt-16 space-y-16 leading-[1.75] text-dim [&_h3]:text-15 [&_h3]:font-medium [&_h3]:text-text [&_p]:mt-4">
        <section id="mechanics" className="scroll-mt-24">
          <p className="font-mono text-12 text-dim">01</p>
          <h2 className="mt-2 text-22 font-normal text-text">The mechanics</h2>

          <h3 className="mt-8">The link is the key</h3>
          <p>
            When you create a gift, your browser generates a fresh keypair. The token is bought and
            delivered to that keypair&apos;s own address onchain. The secret half of the keypair is
            placed after the <code>#</code> in your link, and nowhere else.
          </p>
          <p>
            Browsers never send the part of a URL after the <code>#</code> to a web server. That is
            not a policy of ours, it is how the web works. So {brand.name} genuinely cannot claim
            your gift: the secret never reaches our servers, which means there is nothing for us to
            misuse and nothing for anyone to steal from us.
          </p>
          <p>
            The flip side matters just as much.{' '}
            <strong className="font-medium text-text">
              Anyone holding the link can claim the gift.
            </strong>{' '}
            Treat it like cash in an envelope. Do not post it publicly unless you mean for the
            fastest stranger to get it.
          </p>

          <h3 className="mt-8">Why the receiver pays nothing</h3>
          <p>
            The receiver&apos;s browser uses the key from the link to sign one transaction: the
            transfer of the token from the gift address into the receiver&apos;s own wallet. That
            signed transaction goes to our relayer, which checks it instruction by instruction,
            adds its own signature as the fee payer, and submits it.
          </p>
          <p>
            The key signs the exact transaction that pays the receiver and nothing else, so the
            relayer cannot redirect the token anywhere. And because the secret itself never leaves
            the receiver&apos;s browser, neither can anyone who compromises the relayer.
          </p>
          <p>
            If the receiver does not have a wallet, the claim page can create one in the browser.
            The seed phrase is shown once and is never stored. After it is saved, the prize is sent
            to that new wallet automatically. Lose those words and the wallet cannot be recovered.
          </p>

          <h3 className="mt-8">Getting your money back</h3>
          <p>
            An unclaimed gift is still yours. The same link that claims it for a receiver claims it
            back for you: open your own copy, connect your wallet, and take it home. Until someone
            claims it, the token sits untouched at the gift address, publicly visible and moved by
            nothing except the key in the link.
          </p>
          <p>
            A giveaway uses one link split into equal shares. Each wallet can claim one share.
            Refreshing the page does not let the same wallet claim again.
          </p>
        </section>

        <section id="guardrails" className="scroll-mt-24">
          <p className="font-mono text-12 text-dim">02</p>
          <h2 className="mt-2 text-22 font-normal text-text">The guardrails</h2>

          <h3 className="mt-8">When we refuse to trade</h3>
          <p>
            Every send is quoted live against the same markets the swap will execute on, routed by
            Jupiter across every major Solana exchange. If the route would move the price by more
            than {(MAX_PRICE_IMPACT_BPS / 100).toFixed(1)}%, the send is blocked with an
            explanation rather than executed at a price we cannot stand behind.
          </p>
          <p>
            Quotes go out with {(SLIPPAGE_BPS / 100).toFixed(1)}% slippage tolerance, enforced
            onchain: if the swap would return less than that, the whole transaction fails and you
            keep your {NATIVE_SYMBOL}.
          </p>
          <p>
            Only {ASSETS.length} tickers are listed and the bar is deliberately high: real
            Jupiter-routable liquidity, checked with a live quote before listing. You can also paste a
            custom mint; it still has to clear the same live quote. Gifts are limited to $
            {MIN_GIFT_USD} to ${MAX_GIFT_USD.toLocaleString('en-US')}.
          </p>

          <h3 className="mt-8">Verify it yourself</h3>
          <p>
            Every gift lives at a public address you can look up on{' '}
            <a href={EXPLORER_URL} target="_blank" rel="noreferrer noopener">
              Solscan
            </a>
            : the purchase, the balance sitting there, and the claim are all ordinary public
            transactions. Stocks are xStocks, issued by Backed. Memecoins are ordinary Solana tokens
            with live markets.
          </p>
        </section>

        <section id="costs" className="scroll-mt-24">
          <p className="font-mono text-12 text-dim">03</p>
          <h2 className="mt-2 text-22 font-normal text-text">What it costs</h2>
          <p>
            A {(FEE_BPS / 100).toFixed(0)}% protocol fee is taken when the gift is created, shown
            in your wallet before you sign, plus the pool&apos;s own fee and the {CHAIN_NAME}{' '}
            network fee, which is a fraction of a cent. Claiming is free for the receiver.
          </p>
        </section>

        <section id="risk" className="scroll-mt-24">
          <p className="font-mono text-12 text-dim">04</p>
          <h2 className="mt-2 text-22 font-normal text-text">The risks</h2>

          <div className="mt-8 rounded-hero border border-line bg-raised p-7 sm:p-8">
            <Warning>
              <p>
                <strong>This is not investment advice, and you can lose money.</strong> Tokenized
                shares are issued by a third party, not by us and not by the company whose name they
                carry. Memecoins have no issuer standing behind the price. What you hold is a token,
                and it is not the same as holding the underlying share.
              </p>
            </Warning>

            <dl className="mt-7 grid gap-x-8 gap-y-5 sm:grid-cols-2">
              <Risk term="Issuer risk">
                The issuer can freeze a token account or halt transfers. If that happens while your
                gift sits unclaimed, claims stop working until it is lifted, and reclaiming it faces
                the same restriction.
              </Risk>
              <Risk term="Market risk">
                Prices move, including while a gift sits unclaimed. Tokenized equities also trade
                around the clock while the underlying market is shut, which can widen the gap
                between the two.
              </Risk>
              <Risk term="Liquidity risk">
                Selling is a separate act on a DEX and depth is far thinner than a real exchange.
                Assume the exit is worse than the entry.
              </Risk>
              <Risk term="Custody risk">
                Lose the link before it is claimed and nobody can recover the funds, including us:
                the link is the only key to the gift address. Lose the receiving wallet afterwards
                and the same is true.
              </Risk>
              <Risk term="Counterparty risk">
                The relayer only ever co-signs a transaction the receiver already signed, so it
                cannot steal. But if it goes offline, gasless claiming pauses until it is back.
              </Risk>
              <Risk term="Regulatory risk">
                Tokenized equities are not available everywhere. Whether you may buy, hold or
                receive one is your responsibility.
              </Risk>
            </dl>
          </div>
        </section>
      </div>
    </div>
  )
}

function Risk({ term, children }: { term: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="text-13 font-medium text-text">{term}</dt>
      <dd className="mt-1 text-13 leading-[1.7]">{children}</dd>
    </div>
  )
}
