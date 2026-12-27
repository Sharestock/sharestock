import type { Metadata } from 'next'
import Link from 'next/link'
import { StockLogo } from '@/components/StockLogo'
import {
  CHAIN_NAME,
  EXPLORER_URL,
  FEE_BPS,
  JUPITER_QUOTE_URL,
  MAX_GIFT_USD,
  MAX_PRICE_IMPACT_BPS,
  MIN_GIFT_USD,
  SLIPPAGE_BPS,
  ASSETS,
  TOKEN_PROGRAM,
  TOKEN_2022_PROGRAM,
  WSOL_MINT,
} from '@/lib/config'

export const metadata: Metadata = {
  title: 'Docs',
  description:
    'The technical reference: the gift address model, listed tokens, protocol parameters and the relayer API.',
}

const SECTIONS = [
  { id: 'model', label: 'The gift model' },
  { id: 'network', label: 'Network' },
  { id: 'tokens', label: 'Listed tokens' },
  { id: 'parameters', label: 'Parameters' },
  { id: 'protocol', label: 'Claim protocol' },
]

export default function DocsPage() {
  return (
    <div className="mx-auto w-full max-w-[840px] px-5 pb-24 pt-14 sm:pt-20">
      <header className="text-center">
        <p className="font-mono text-12 uppercase tracking-[0.14em] text-dim">For developers</p>
        <h1 className="mt-3 text-30 font-normal sm:text-44">Docs</h1>
        <p className="mx-auto mt-4 max-w-[46ch] text-17 text-dim">
          Every address, parameter and mechanism, straight from the same configuration the app runs
          on. The human explanation lives in{' '}
          <Link href="/how-it-works" className="underline underline-offset-4">
            How it works
          </Link>
          .
        </p>
        <nav className="mt-8 flex flex-wrap items-center justify-center gap-2">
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

      <div className="mt-14 space-y-14">
        <section id="model" className="scroll-mt-24">
          <SectionTitle index="01" title="The gift model" />
          <Panel>
            <Row label="Escrow">
              a fresh Solana keypair per gift; its token account holds the token
            </Row>
            <Row label="Custody">
              only the keypair can move the token, and its secret exists only in the link
            </Row>
            <Row label="Claim">
              a transfer signed by the gift keypair, co-signed and fee-paid by the relayer
            </Row>
            <Row label="Refund">the sender&apos;s own copy of the link, claimed back the same way</Row>
            <Row label="Protocol fee">
              {(FEE_BPS / 100).toFixed(0)}% at creation, a plain SOL transfer visible in the wallet
              preview before signing
            </Row>
          </Panel>
          <p className="mt-4 text-13 leading-[1.7] text-dim">
            There is no custom program and therefore no program to audit, upgrade or exploit. A
            gift is an ordinary account holding an ordinary token balance, moved by ordinary
            transfers. Everything this product promises reduces to one fact anyone can check on{' '}
            <a
              href={EXPLORER_URL}
              target="_blank"
              rel="noreferrer noopener"
              className="text-text underline underline-offset-4"
            >
              Solscan
            </a>
            : the token sits at the gift address until the key in the link signs it away.
          </p>
        </section>

        <section id="network" className="scroll-mt-24">
          <SectionTitle index="02" title="Network" />
          <Panel>
            <Row label="Chain">{CHAIN_NAME} mainnet</Row>
            <Row label="Routing">
              Jupiter aggregator ·{' '}
              <code className="break-all font-mono text-12">{JUPITER_QUOTE_URL}</code>
            </Row>
            <Row label="Stock program">
              <AddressLink address={TOKEN_2022_PROGRAM} />
            </Row>
            <Row label="Memecoin program">
              <AddressLink address={TOKEN_PROGRAM} />
            </Row>
            <Row label="Wrapped SOL">
              <AddressLink address={WSOL_MINT} />
            </Row>
            <Row label="Stock issuer">Backed Finance (xStocks), a regulated Swiss issuer</Row>
          </Panel>
          <p className="mt-4 text-13 leading-[1.7] text-dim">
            Every mint was verified onchain before being written down. Listed stocks are
            Token-2022 mints; the issuer retains a freeze authority, which is standard for
            regulated tokenized equities and is listed under issuer risk in{' '}
            <Link href="/how-it-works" className="underline underline-offset-4">
              How it works
            </Link>
            .
          </p>
        </section>

        <section id="tokens" className="scroll-mt-24">
          <SectionTitle index="03" title="Listed tokens" />
          <Panel>
            {ASSETS.map((stock) => (
              <div
                key={stock.symbol}
                className="flex flex-col gap-3 border-b border-line px-5 py-4 last:border-b-0 sm:flex-row sm:items-center sm:px-6"
              >
                <div className="flex w-44 shrink-0 items-center gap-3">
                  <StockLogo symbol={stock.symbol} size={30} className="rounded-input" />
                  <div>
                    <p className="text-13 font-medium">{stock.ticker}</p>
                    <p className="text-12 text-dim">{stock.symbol}</p>
                  </div>
                </div>
                <dl className="grid flex-1 gap-1.5 font-mono text-12">
                  <div className="flex flex-wrap gap-x-3">
                    <dt className="w-12 shrink-0 text-dim">mint</dt>
                    <dd className="min-w-0">
                      <AddressLink address={stock.mint} token />
                    </dd>
                  </div>
                </dl>
              </div>
            ))}
          </Panel>
          <p className="mt-4 text-13 leading-[1.7] text-dim">
            A ticker is listed only with real Jupiter-routable liquidity on {CHAIN_NAME}, and every
            send is guarded by the price impact ceiling below. Stocks use 8 decimals. Memecoins use
            the decimals of their own mint.
          </p>
        </section>

        <section id="parameters" className="scroll-mt-24">
          <SectionTitle index="04" title="Parameters" />
          <Panel>
            <Row label="Gift size">
              ${MIN_GIFT_USD} to ${MAX_GIFT_USD.toLocaleString('en-US')}
            </Row>
            <Row label="Slippage tolerance">
              {(SLIPPAGE_BPS / 100).toFixed(1)}%, enforced by the swap onchain
            </Row>
            <Row label="Max price impact">
              {(MAX_PRICE_IMPACT_BPS / 100).toFixed(1)}%, or the route is refused
            </Row>
            <Row label="Protocol fee">{(FEE_BPS / 100).toFixed(0)}% at creation</Row>
            <Row label="Expiry">none; an unclaimed gift stays claimable, and reclaimable, forever</Row>
          </Panel>
        </section>

        <section id="protocol" className="scroll-mt-24">
          <SectionTitle index="05" title="Claim protocol" />
          <div className="space-y-4 text-15 leading-[1.75] text-dim">
            <p>
              Creating a gift generates a fresh keypair in the sender&apos;s browser. The token is
              swapped and delivered to that keypair&apos;s associated token account in the same
              transaction the sender signs. The keypair&apos;s seed goes after the{' '}
              <code className="text-text">#</code> in the link and never reaches a server. A giveaway
              puts one master seed in the link and derives each share from it, so one URL unlocks
              every share and each wallet can claim only one.
            </p>
            <p>
              To claim, the receiver&apos;s browser builds one transaction: create the
              receiver&apos;s token account if needed, transfer the full balance from the gift
              address, and close the emptied gift account. It signs that transaction with the key
              from the link and posts it to the relayer with the fee payer left open. The relayer
              validates every instruction against a whitelist, adds its signature, and submits.
              The key signs this exact transaction and nothing else, so the relayer cannot redirect
              the token, and the seed itself never leaves the browser.
            </p>
            <p>
              A receiver without a wallet can create one on the claim page. The browser generates a
              12-word phrase, derives the first Solana account at <code className="text-text">m/44&apos;/501&apos;/0&apos;/0&apos;</code>,
              and shows the phrase once. The phrase is not stored and is not sent to the relayer.
              After the phrase is copied, the claim pays that new address automatically.
            </p>
          </div>

          <h3 className="mt-8 text-15 font-medium">Relayer endpoint</h3>
          <Panel className="mt-3">
            <div className="px-5 py-4 font-mono text-13 sm:px-6">
              <p>
                <span className="rounded-md bg-raised px-1.5 py-0.5 text-12 font-medium">GET</span>{' '}
                /api/claim
              </p>
              <pre className="mt-3 overflow-x-auto text-12 leading-[1.8] text-dim">{`{ "ok": true, "relayer": "…" }  // the fee payer address to build against`}</pre>
              <p className="mt-5">
                <span className="rounded-md bg-raised px-1.5 py-0.5 text-12 font-medium">POST</span>{' '}
                /api/claim
              </p>
              <pre className="mt-3 overflow-x-auto text-12 leading-[1.8] text-dim">{`{
  "tx": "…",  // base64 transaction, signed by the gift key, fee payer = relayer
  "recipient": "…",  // required for a giveaway claim
  "batchGifts": ["…"]  // the giveaway's gift addresses, required for a giveaway claim
}`}</pre>
            </div>
          </Panel>
          <p className="mt-4 text-13 leading-[1.7] text-dim">
            The relayer refuses any transaction containing an instruction outside its whitelist:
            token account creation it funds, token transfers that do not involve its own key, and
            account closures whose rent returns to it. A request that would fail onchain is
            rejected with the reason instead of submitted.
          </p>
        </section>
      </div>
    </div>
  )
}

function SectionTitle({ index, title }: { index: string; title: string }) {
  return (
    <div className="mb-5">
      <p className="font-mono text-12 text-dim">{index}</p>
      <h2 className="mt-2 text-22 font-normal">{title}</h2>
    </div>
  )
}

/** A floating panel of definition rows, the same surface language as the product cards. */
function Panel({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  return (
    <div
      className={`overflow-hidden rounded-hero border border-line bg-surface ${className}`}
    >
      {children}
    </div>
  )
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1 border-b border-line px-5 py-3.5 text-13 last:border-b-0 sm:flex-row sm:items-baseline sm:px-6">
      <span className="w-56 shrink-0 font-medium">{label}</span>
      <span className="min-w-0 text-dim">{children}</span>
    </div>
  )
}

function AddressLink({ address, token = false }: { address: string; token?: boolean }) {
  return (
    <a
      href={`${EXPLORER_URL}/${token ? 'token' : 'account'}/${address}`}
      target="_blank"
      rel="noreferrer noopener"
      className="break-all font-mono text-12 text-text underline underline-offset-4 decoration-line hover:decoration-text"
    >
      {address}
    </a>
  )
}
