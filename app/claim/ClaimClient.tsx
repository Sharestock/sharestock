'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { PublicKey, type Keypair } from '@solana/web3.js'
import Image from 'next/image'
import { loadGiveaway, walletClaimedFromBatch, type LoadedBatch } from '@/lib/batchGift'
import { getConnection, withConnection } from '@/lib/chain'
import { keypairFromSecret, readClaimFragment } from '@/lib/claimKey'
import { EXPLORER_URL, findStockByMint, type Stock } from '@/lib/config'
import { buildClaimTransaction, readGiftHoldings, type GiftHolding } from '@/lib/giftTx'
import { formatUsd, getStockPrice } from '@/lib/prices'
import { formatTokenAmount } from '@/lib/tokenInfo'
import { useClientValue, useClientValueOnHashChange } from '@/lib/useClientValue'
import {
  connect,
  discoverWallets,
  isMobile,
  shortAddress,
  WALLET_OPTIONS,
  type DiscoveredWallet,
} from '@/lib/wallet'
import { FreshWalletPanel } from '@/components/FreshWalletPanel'
import { StockLogo } from '@/components/StockLogo'
import { Button, Card, ErrorNote, Label, Skeleton, Spinner, Unavailable, Warning } from '@/components/ui'

type GiftState = {
  holding: GiftHolding
  /** What the token calls itself, and what the logo lookup keys on. */
  symbol: string
  /** What a person calls it. Falls back to the symbol for unlisted tokens. */
  ticker: string
  name: string
  listed: Stock | undefined
}

type Phase = 'reading' | 'ready' | 'claiming' | 'claimed' | 'error'

export function ClaimClient() {
  const [gift, setGift] = useState<GiftState | null>(null)
  const [giftKeypair, setGiftKeypair] = useState<Keypair | null>(null)
  const [batch, setBatch] = useState<LoadedBatch | null>(null)
  const [phase, setPhase] = useState<Phase>('reading')
  const [loadError, setLoadError] = useState<string | null>(null)
  const [allClaimed, setAllClaimed] = useState(false)
  const [usdValue, setUsdValue] = useState<number | null>(null)

  const [wallets, setWallets] = useState<DiscoveredWallet[]>([])
  const [account, setAccount] = useState<string | null>(null)
  const [freshWallet, setFreshWallet] = useState(false)
  const [claimedAccount, setClaimedAccount] = useState<string | null>(null)
  const [checkedWallet, setCheckedWallet] = useState<string | null>(null)

  const [claimError, setClaimError] = useState<string | null>(null)
  const [claimTx, setClaimTx] = useState<string | null>(null)

  // The fragment is only ever read in the browser. It is never put into a request,
  // never logged, and never written to storage.
  const hash = useClientValueOnHashChange(() => window.location.hash)
  const fragment = useMemo(() => (hash === null ? null : readClaimFragment(hash)), [hash])
  const keyMissing = hash !== null && fragment === null

  useEffect(() => {
    void discoverWallets().then(setWallets)
  }, [])

  useEffect(() => {
    if (hash === null) return
    if (!fragment) return
    const current = fragment
    let cancelled = false

    async function load() {
      setAllClaimed(false)
      if (current.kind === 'single') {
        const keypair = keypairFromSecret(current.secret)
        if (!keypair) {
          setLoadError('This link could not be unlocked.')
          setPhase('error')
          return
        }
        const result = await loadGift(keypair.publicKey)
        if (cancelled) return
        if (result.ok) {
          setGift(result.gift)
          setGiftKeypair(keypair)
          setBatch(null)
          setPhase((currentPhase) => (currentPhase === 'reading' ? 'ready' : currentPhase))
        } else {
          setAllClaimed(result.claimed)
          setLoadError(result.reason)
          setPhase('error')
        }
        return
      }

      const result = await withConnection((conn) => loadGiveaway(conn, current.secret, current.count))
      if (cancelled) return
      if (!result.ok) {
        setAllClaimed(result.claimed)
        setLoadError(result.reason)
        setPhase('error')
        return
      }
      const next = result.batch.open[0]
      setBatch(result.batch)
      setGift({
        holding: next.holding!,
        symbol: result.batch.symbol,
        ticker: result.batch.ticker,
        name: result.batch.name,
        listed: result.batch.listed,
      })
      setGiftKeypair(next.key.keypair)
      setPhase((current) => (current === 'reading' ? 'ready' : current))
    }

    void load()
    return () => {
      cancelled = true
    }
  }, [hash, fragment])

  const claimCheckKey = batch && account && gift ? `${account}:${gift.holding.mint}` : null

  useEffect(() => {
    if (!claimCheckKey || !batch || !account || !gift) return
    let cancelled = false
    const owners = batch.shares.map((share) => share.key.keypair.publicKey)
    void withConnection((conn) =>
      walletClaimedFromBatch(conn, owners, new PublicKey(account), gift.holding.mint),
    )
      .then((claimed) => {
        if (cancelled) return
        setClaimedAccount(claimed ? account : null)
        setCheckedWallet(claimCheckKey)
      })
      .catch(() => {
        if (cancelled) return
        setClaimedAccount(null)
        setCheckedWallet(claimCheckKey)
      })
    return () => {
      cancelled = true
    }
  }, [claimCheckKey, batch, account, gift])

  const claimCheckPending = Boolean(claimCheckKey && checkedWallet !== claimCheckKey)
  const alreadyClaimed = Boolean(account && claimedAccount === account && !claimCheckPending)

  // A USD figure is a courtesy, not a precondition: if the price source is down
  // it is simply left out rather than shown with a caveat nobody reads.
  const listed = gift?.listed
  const amount = gift?.holding.amount
  const decimals = gift?.holding.decimals
  useEffect(() => {
    if (!listed || amount === undefined || decimals === undefined) return
    let cancelled = false
    void getStockPrice(listed).then((price) => {
      if (cancelled || !price.ok) return
      setUsdValue((Number(amount) / 10 ** decimals) * price.usd)
    })
    return () => {
      cancelled = true
    }
  }, [listed, amount, decimals])

  const onConnect = useCallback(async (wallet: DiscoveredWallet) => {
    setClaimError(null)
    try {
      const addr = await connect(wallet.provider)
      setFreshWallet(false)
      setAccount(addr)
    } catch (error) {
      setClaimError(error instanceof Error ? error.message : 'Could not connect to that wallet.')
    }
  }, [])

  async function onClaim(recipient = account) {
    if (!giftKeypair || !recipient || !gift) return
    // A wallet just created on this page is claimed immediately, before the
    // connected-wallet check has had a chance to run. The batch check below
    // still refuses a second share.
    if (recipient === account && (alreadyClaimed || claimCheckPending)) return
    setClaimError(null)
    setPhase('claiming')
    if (batch) {
      try {
        const claimed = await withConnection((conn) =>
          walletClaimedFromBatch(
            conn,
            batch.shares.map((share) => share.key.keypair.publicKey),
            new PublicKey(recipient),
            gift.holding.mint,
          ),
        )
        if (claimed) {
          setClaimedAccount(recipient)
          setClaimError('This wallet already claimed a share from this giveaway.')
          setPhase('ready')
          return
        }
      } catch {
        setClaimError('Could not check this giveaway right now. Try again shortly.')
        setPhase('ready')
        return
      }
    }
    try {
      // The relayer pays the fee, so its address anchors the transaction.
      const info = await fetch('/api/claim')
      const infoBody = (await info.json()) as { ok?: boolean; relayer?: string; error?: string }
      if (!info.ok || !infoBody.ok || !infoBody.relayer) {
        setClaimError(infoBody.error ?? 'Gasless claiming is unavailable right now.')
        setPhase('ready')
        return
      }

      // Signed locally with the key from the fragment. The signed transaction
      // travels to the relayer; the key never does.
      const tx = await buildClaimTransaction({
        connection: getConnection(),
        giftKeypair,
        mint: new PublicKey(gift.holding.mint),
        tokenProgram: new PublicKey(gift.holding.tokenProgram),
        amount: gift.holding.amount,
        decimals: gift.holding.decimals,
        recipient: new PublicKey(recipient),
        relayer: new PublicKey(infoBody.relayer),
      })

      const res = await fetch('/api/claim', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          tx: Buffer.from(tx.serialize({ requireAllSignatures: false })).toString('base64'),
          ...(batch
            ? {
                recipient,
                batchGifts: batch.shares.map((share) => share.key.keypair.publicKey.toBase58()),
              }
            : {}),
        }),
      })
      const body = (await res.json()) as { ok?: boolean; signature?: string; error?: string }

      if (!res.ok || !body.ok || !body.signature) {
        if (await giftIsGone(giftKeypair, batch)) {
          setAllClaimed(true)
          setLoadError('Everything has been claimed')
          setPhase('error')
          return
        }
        setClaimError(body.error ?? 'The claim could not be completed.')
        setPhase('ready')
        return
      }
      setClaimTx(body.signature)
      setPhase('claimed')
    } catch (error) {
      if (await giftIsGone(giftKeypair, batch)) {
        setAllClaimed(true)
        setLoadError('Everything has been claimed')
        setPhase('error')
        return
      }
      setClaimError(error instanceof Error ? error.message : 'The claim could not be completed.')
      setPhase('ready')
    }
  }

  if (keyMissing) return <NoKey />
  if (phase === 'reading') return <LoadingGift />
  if (phase === 'error' || !gift) {
    if (allClaimed) return <AllClaimed />
    return <Unavailable reason={loadError ?? 'This gift could not be loaded.'} />
  }

  const amountText = formatTokenAmount(gift.holding.amount, gift.holding.decimals)
  const claimed = phase === 'claimed'

  return (
    <div className="space-y-4">
      <Card className="rise p-6 sm:p-8">
        <div className="flex items-center gap-3">
          <StockLogo symbol={gift.symbol} size={44} />
          <div className="min-w-0">
            <p className="truncate font-medium">{gift.name}</p>
            <p className="truncate text-13 text-dim">
              {gift.listed?.kind === 'meme' ? 'A memecoin on Solana' : 'A real tokenized share on Solana'}
            </p>
          </div>
        </div>

        <div className="mt-7">
          <Label>{claimed ? 'You claimed' : batch ? 'Your share' : 'You have been sent'}</Label>
          <p className="mt-2 text-30 font-normal sm:text-44">
            {amountText} <span className="text-dim">{gift.ticker}</span>
          </p>
          <p className="mt-1 text-15 text-dim">
            {usdValue === null ? <span className="opacity-0">–</span> : `About ${formatUsd(usdValue)} today`}
          </p>
          {batch && (
            <p className="mt-2 text-13 text-dim">
              {batch.open.length} of {batch.shares.length} shares still unclaimed. One wallet can claim one share.
            </p>
          )}
        </div>

        <div className="mt-7" aria-live="polite">
          {claimed ? (
            <div className="space-y-3">
              <p className="text-15">It is in your wallet now, and you paid nothing to receive it.</p>
              {freshWallet && (
                <p className="rounded-input border border-negative/40 bg-negative/10 px-4 py-3 text-13 text-negative">
                  <strong>Important.</strong> Keep the seed phrase you saved. It is the only way back
                  into this wallet. This page no longer shows it.
                </p>
              )}
              {claimTx && (
                <a
                  href={`${EXPLORER_URL}/tx/${claimTx}`}
                  target="_blank"
                  rel="noreferrer noopener"
                  className="inline-block text-13 text-dim underline underline-offset-4 hover:text-text"
                >
                  See it on Solscan
                </a>
              )}
            </div>
          ) : account && alreadyClaimed ? (
            <div className="space-y-3">
              <p className="text-15">This wallet already claimed a share from this giveaway.</p>
              <p className="text-13 text-dim">
                Connected as <span className="text-text">{shortAddress(account)}</span>. Each wallet can take one share.
              </p>
            </div>
          ) : account && claimCheckPending ? (
            <div className="space-y-3">
              <Button size="lg" className="w-full" disabled>
                <Spinner />
                Checking this wallet
              </Button>
            </div>
          ) : account ? (
            <div className="space-y-3">
              <Button size="lg" className="w-full" onClick={() => void onClaim()} disabled={phase === 'claiming'}>
                {phase === 'claiming' && <Spinner />}
                {phase === 'claiming'
                  ? freshWallet
                    ? 'Sending it to your new wallet'
                    : 'Claiming'
                  : 'Claim it'}
              </Button>
              <p className="text-13 text-dim">
                Going to <span className="text-text">{shortAddress(account)}</span>. You pay no fees.
              </p>
              {freshWallet && (
                <p className="rounded-input border border-negative/40 bg-negative/10 px-4 py-3 text-13 text-negative">
                  <strong>Important.</strong> Keep the seed phrase you saved. Without it, this wallet
                  cannot be opened again.
                </p>
              )}
            </div>
          ) : (
            <ConnectOrOnboard
              wallets={wallets}
              onConnect={onConnect}
              onFreshWallet={(address) => {
                setClaimError(null)
                setFreshWallet(true)
                setAccount(address)
                void onClaim(address)
              }}
            />
          )}

          {claimError && <div className="mt-4">{<ErrorNote>{claimError}</ErrorNote>}</div>}
        </div>
      </Card>

      <Card className="divide-y divide-line">
        <Detail label="Token">
          <a
            href={`${EXPLORER_URL}/token/${gift.holding.mint}`}
            target="_blank"
            rel="noreferrer noopener"
            className="underline underline-offset-4 hover:text-text"
          >
            {shortAddress(gift.holding.mint)}
          </a>
        </Detail>
        <Detail label="Held at">
          <a
            href={`${EXPLORER_URL}/account/${gift.holding.tokenAccount}`}
            target="_blank"
            rel="noreferrer noopener"
            className="underline underline-offset-4 hover:text-text"
          >
            {shortAddress(gift.holding.tokenAccount)}
          </a>
        </Detail>
      </Card>

      <Card className="p-6">
        <p className="font-medium">Sent this yourself?</p>
        <p className="measure mt-2 text-13 text-dim">
          {batch
            ? 'Each wallet can claim one share, including the wallet that sent the giveaway. Refreshing the page does not unlock another share.'
            : 'This same page is how you take it back: connect the wallet you want it returned to and claim it. Until someone does, the token sits untouched at the gift address.'}
        </p>
      </Card>
    </div>
  )
}

function Detail({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4 px-6 py-3.5 text-13">
      <dt className="text-dim">{label}</dt>
      <dd className="text-right">{children}</dd>
    </div>
  )
}

function LoadingGift() {
  return (
    <Card className="p-6 sm:p-8">
      <div className="flex items-center gap-3">
        <Skeleton className="size-11 rounded-input" />
        <div className="space-y-2">
          <Skeleton className="h-4 w-28" />
          <Skeleton className="h-3 w-40" />
        </div>
      </div>
      <div className="mt-7 space-y-3">
        <Skeleton className="h-3 w-24" />
        <Skeleton className="h-10 w-56" />
        <Skeleton className="h-4 w-32" />
      </div>
      <Skeleton className="mt-7 h-12 w-full rounded-button" />
    </Card>
  )
}

function ConnectOrOnboard({
  wallets,
  onConnect,
  onFreshWallet,
}: {
  wallets: DiscoveredWallet[]
  onConnect: (w: DiscoveredWallet) => Promise<void>
  onFreshWallet: (address: string) => void
}) {
  const [showOnboarding, setShowOnboarding] = useState(false)
  const [creatingWallet, setCreatingWallet] = useState(false)

  if (creatingWallet) {
    return (
      <FreshWalletPanel
        onReady={onFreshWallet}
        onCancel={() => setCreatingWallet(false)}
      />
    )
  }

  if (wallets.length === 0) {
    return (
      <div className="space-y-3">
        <Button size="lg" className="w-full" onClick={() => setCreatingWallet(true)}>
          Don&apos;t have a wallet?
        </Button>
        <WalletOnboarding />
      </div>
    )
  }

  return (
    <div className="space-y-3">
      {wallets.map((wallet, index) => (
        <Button
          key={wallet.id}
          size="lg"
          variant={index === 0 ? 'primary' : 'secondary'}
          className="w-full"
          onClick={() => void onConnect(wallet)}
        >
          Claim with {wallet.name}
        </Button>
      ))}
      <button
        type="button"
        onClick={() => setCreatingWallet(true)}
        className="rounded-input text-13 text-dim underline underline-offset-4 transition-colors duration-150 hover:text-text"
      >
        Don&apos;t have a wallet?
      </button>
      <button
        type="button"
        onClick={() => setShowOnboarding((v) => !v)}
        className="block rounded-input text-13 text-dim underline underline-offset-4 transition-colors duration-150 hover:text-text"
      >
        I already have a wallet app to install
      </button>
      {showOnboarding && <WalletOnboarding />}
    </div>
  )
}

/**
 * Device-aware onboarding. On a phone the useful action is a deep link that
 * reopens this page inside the wallet app; on a desktop it is a QR code the
 * person can point their phone at.
 */
function WalletOnboarding() {
  const mobile = useClientValue(isMobile) ?? false
  const href = useClientValue(() => window.location.href)
  const [qr, setQr] = useState<string | null>(null)

  // The URL contains the claim key, so the QR code is rendered from a local
  // encoder. Handing this link to a hosted QR service would give that service
  // the gift.
  useEffect(() => {
    if (!href || mobile) return
    let cancelled = false
    void import('qrcode').then(async ({ default: QRCode }) => {
      const url = await QRCode.toDataURL(href, {
        width: 400,
        margin: 1,
        errorCorrectionLevel: 'L',
        color: { dark: '#1C1E21', light: '#FFFFFF' },
      })
      if (!cancelled) setQr(url)
    })
    return () => {
      cancelled = true
    }
  }, [href, mobile])

  return (
    <div className="space-y-4">
      <p className="text-13 text-dim">
        {mobile
          ? 'You need a wallet to hold the token. Install one, then open this same link inside it.'
          : 'You need a wallet to hold the token. Install one, or scan this with your phone to carry on there.'}
      </p>

      <div className="space-y-2">
        {WALLET_OPTIONS.map((option) => (
          <a
            key={option.id}
            href={mobile && href ? option.deepLink(href) : option.installUrl}
            target="_blank"
            rel="noreferrer noopener"
            className="flex items-center gap-3 rounded-input border border-line bg-raised px-4 py-3 transition-colors duration-150 hover:border-dim/40"
          >
            <Image src={`/wallets/${option.id}.png`} alt="" width={24} height={24} className="shrink-0" />
            <span className="min-w-0">
              <span className="block text-13 font-medium">{option.name}</span>
              <span className="block truncate text-12 text-dim">{option.blurb}</span>
            </span>
          </a>
        ))}
      </div>

      {!mobile && qr && (
        <div className="flex flex-col items-center gap-2 pt-1">
          {/* Generated in this browser from a data URI; an optimizer cannot help. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={qr} alt="QR code that opens this gift" width={160} height={160} className="rounded-input" />
          <span className="text-12 text-dim">Scan to open this gift on your phone</span>
        </div>
      )}
    </div>
  )
}

function AllClaimed() {
  return (
    <Card className="p-6 sm:p-8">
      <p className="text-22 font-normal tracking-[-0.01em]">Everything has been claimed</p>
      <p className="measure mt-3 text-15 text-dim">There is nothing left on this link.</p>
    </Card>
  )
}

function NoKey() {
  return (
    <Card className="p-6 sm:p-8">
      <p className="text-22 font-normal tracking-[-0.01em]">This link is incomplete</p>
      <p className="measure mt-3 text-15 text-dim">
        The part that unlocks a gift lives after the <code className="text-text">#</code> in the address,
        and it is missing here.
      </p>
      <div className="mt-5">
        <Warning>
          <p>
            <strong>Some apps shorten links and cut that part off.</strong> Ask whoever sent it to paste
            the full link again as plain text.
          </p>
        </Warning>
      </div>
    </Card>
  )
}

type GiftLoad = { ok: true; gift: GiftState } | { ok: false; reason: string; claimed: boolean }

/** True when the gift, or every share of the giveaway, is already gone. */
async function giftIsGone(giftKeypair: Keypair, batch: LoadedBatch | null): Promise<boolean> {
  try {
    if (batch) {
      const shares = await withConnection((conn) =>
        Promise.all(batch.shares.map((share) => readGiftHoldings(conn, share.key.keypair.publicKey))),
      )
      return shares.every((holdings) => holdings.length === 0)
    }
    const holdings = await withConnection((conn) => readGiftHoldings(conn, giftKeypair.publicKey))
    return holdings.length === 0
  } catch {
    return false
  }
}

/**
 * Reads what the gift address actually holds. An empty address is the normal
 * end state of a claimed or reclaimed gift, and the message says so instead of
 * pretending it is an error.
 */
async function loadGift(giftOwner: PublicKey): Promise<GiftLoad> {
  try {
    const holdings = await withConnection((conn) => readGiftHoldings(conn, giftOwner))

    if (holdings.length === 0) {
      return {
        ok: false,
        claimed: true,
        reason: 'Everything has been claimed',
      }
    }

    const holding = holdings[0]
    const listed = findStockByMint(holding.mint)

    return {
      ok: true,
      gift: {
        holding,
        symbol: listed?.symbol ?? 'tokens',
        ticker: listed?.ticker ?? 'tokens',
        name: listed?.name ?? 'A token',
        listed,
      },
    }
  } catch {
    return {
      ok: false,
      claimed: false,
      reason: 'Could not read this gift from the network. Check your connection and try again.',
    }
  }
}
