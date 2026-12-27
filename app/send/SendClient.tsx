'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { PublicKey } from '@solana/web3.js'
import { brand } from '@/lib/brand'
import { confirmSignature, getConnection, sendRaw } from '@/lib/chain'
import { buildBatchClaimLink, buildClaimLink, deriveBatchKeys, generateClaimKey, type ClaimKey } from '@/lib/claimKey'
import {
  EXPLORER_URL,
  FEE_BPS,
  FEE_WALLET,
  MAX_GIFT_USD,
  MAX_WINNERS,
  MIN_GIFT_USD,
  NATIVE_SYMBOL,
  SOL_DECIMALS,
  MEMES,
  STOCKS,
  type Stock,
} from '@/lib/config'
import { resolveMint } from '@/lib/customMint'
import {
  GIFTS_PER_TRANSACTION,
  buildDistributionTransactions,
  buildSwapTransaction,
  giftAccountRent,
  tokenBalance,
} from '@/lib/giftTx'
import { formatUsd, getSolUsd, getStockPrice, type PriceResult } from '@/lib/prices'
import { formatImpact, netAfterFee, quoteSolToToken, type QuoteResult } from '@/lib/quotes'
import { formatTokenAmount } from '@/lib/tokenInfo'
import { signVolumeProof } from '@/lib/volumeProof'
import {
  connect,
  currentProvider,
  discoverWallets,
  ensureConnected,
  isUnauthorized,
  shortAddress,
  signAll,
  signAndSend,
  watchAccount,
  type DiscoveredWallet,
  type SolanaProvider,
} from '@/lib/wallet'
import { StockLogo } from '@/components/StockLogo'
import { Button, Card, ErrorNote, Label, Skeleton, Spinner, Tag, Unavailable, Warning } from '@/components/ui'

const PRESET_USD = [10, 25, 50, 100]
const PRESET_SHARES = [0.1, 0.5, 1, 5]
const PRESET_SPLITS = [1, 2, 5, 10, 20]

type Stage = 'compose' | 'swapping' | 'distributing' | 'done'
type AmountMode = 'usd' | 'shares'

/** One gift in a batch, and whether its share has actually landed on chain. */
type Batch = {
  keys: ClaimKey[]
  fundedThrough: number
  amountPerGift: bigint
  masterSecret: string
}

export function SendClient() {
  const [wallets, setWallets] = useState<DiscoveredWallet[]>([])
  const [walletId, setWalletId] = useState<string | null>(null)
  const [provider, setProvider] = useState<SolanaProvider | null>(null)
  const [account, setAccount] = useState<string | null>(null)
  const [connectError, setConnectError] = useState<string | null>(null)

  const [stock, setStock] = useState<Stock>(STOCKS[0])
  const [amountModeChoice, setAmountModeChoice] = useState<AmountMode>('usd')
  const [usdInput, setUsdInput] = useState('25')
  const [sharesInput, setSharesInput] = useState('1')
  const [splitsInput, setSplitsInput] = useState('1')
  const [isPrivate, setIsPrivate] = useState(false)
  const [mintInput, setMintInput] = useState('')
  const [mintError, setMintError] = useState<string | null>(null)
  const [mintLooking, setMintLooking] = useState(false)

  const [solPrice, setSolPrice] = useState<PriceResult | null>(null)
  // Keyed by the input they describe, so a result belonging to a previous stock or
  // amount can never be read as if it applied to the current one.
  const [stockPriceState, setStockPriceState] = useState<{ mint: string; result: PriceResult } | null>(null)
  const [quoteState, setQuoteState] = useState<{ key: string; result: QuoteResult } | null>(null)
  const [rentLamports, setRentLamports] = useState<number | null>(null)

  const [stage, setStage] = useState<Stage>('compose')
  const [txSig, setTxSig] = useState<string | null>(null)
  const [claimLink, setClaimLink] = useState<string | null>(null)
  const [batch, setBatch] = useState<Batch | null>(null)
  const [sendError, setSendError] = useState<string | null>(null)

  /**
   * The batch as it stands right now. State is a render behind, and the failure
   * path has to know how far the batch actually got in order to show the right
   * links, so progress is tracked here and mirrored into state for rendering.
   */
  const batchRef = useRef<Batch | null>(null)
  const distributionSigs = useRef<string[]>([])

  useEffect(() => {
    void discoverWallets().then(setWallets)
  }, [])

  useEffect(() => {
    let cancelled = false
    void getSolUsd().then((r) => !cancelled && setSolPrice(r))
    void giftAccountRent(getConnection(), new PublicKey(stock.tokenProgram)).then(
      (r) => !cancelled && setRentLamports(r),
    )
    return () => {
      cancelled = true
    }
  }, [stock.tokenProgram])

  useEffect(() => {
    let cancelled = false
    void getStockPrice(stock).then((r) => {
      if (!cancelled) setStockPriceState({ mint: stock.mint, result: r })
    })
    return () => {
      cancelled = true
    }
  }, [stock])

  // Token counts are not comparable across assets. A BONK amount left in the
  // box after switching to WIF would silently become a different gift.
  useEffect(() => {
    setAmountModeChoice('usd')
  }, [stock.symbol])

  const stockPrice = stockPriceState?.mint === stock.mint ? stockPriceState.result : null
  const stockUsd = stockPrice?.ok ? stockPrice.usd : null

  /**
   * Shares can only be priced when the stock can be priced, so a stock we have
   * no price for falls back to dollars rather than leaving the toggle sitting
   * in a mode with nothing to convert with.
   */
  const sharesUnpriceable = stockPrice != null && !stockPrice.ok
  const amountMode: AmountMode = amountModeChoice === 'shares' && sharesUnpriceable ? 'usd' : amountModeChoice

  /**
   * The amount is always settled in dollars, whichever way it was typed: the
   * swap is priced in SOL, and a share count is only a way of writing a dollar
   * figure down.
   */
  const usd = useMemo(() => {
    if (amountMode === 'usd') return Number.parseFloat(usdInput)
    const shares = Number.parseFloat(sharesInput)
    return stockUsd && Number.isFinite(shares) ? shares * stockUsd : Number.NaN
  }, [amountMode, usdInput, sharesInput, stockUsd])

  const splits = Number.parseInt(splitsInput, 10)
  const splitsValid = Number.isInteger(splits) && splits >= 1 && splits <= MAX_WINNERS
  const perWinnerUsd = Number.isFinite(usd) && splitsValid ? usd / splits : Number.NaN
  const amountEntered = (amountMode === 'usd' ? usdInput : sharesInput) !== ''
  const usdValid = Number.isFinite(usd) && perWinnerUsd >= MIN_GIFT_USD && usd <= MAX_GIFT_USD

  /** Gross lamports the sender pays, including the protocol fee. */
  const grossLamports = useMemo(() => {
    if (!usdValid || !solPrice?.ok) return null
    const lamports = Math.round((usd / solPrice.usd) * 10 ** SOL_DECIMALS)
    return lamports > 0 ? BigInt(lamports) : null
  }, [usd, usdValid, solPrice])

  const netLamports = grossLamports ? netAfterFee(grossLamports) : null

  const quoteKey = netLamports ? `${stock.mint}:${netLamports}` : null
  const quote = quoteKey && quoteState?.key === quoteKey ? quoteState.result : null
  const quoting = quoteKey !== null && quote === null

  // Debounced so typing an amount does not fire a request per keystroke.
  useEffect(() => {
    if (!quoteKey || !netLamports) return
    let cancelled = false
    const timer = setTimeout(async () => {
      const result = await quoteSolToToken(stock.mint, netLamports)
      if (!cancelled) setQuoteState({ key: quoteKey, result })
    }, 350)
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [quoteKey, netLamports, stock.mint])

  const onConnect = useCallback(async (wallet: DiscoveredWallet) => {
    setConnectError(null)
    try {
      const live = currentProvider(wallet.id) ?? wallet.provider
      const addr = await connect(live)
      setWalletId(wallet.id)
      setProvider(live)
      setAccount(addr)
    } catch (error) {
      setConnectError(error instanceof Error ? error.message : 'Could not connect to that wallet.')
    }
  }, [])

  useEffect(() => {
    if (!provider) return
    return watchAccount(provider, (address) => {
      if (!address) {
        setAccount(null)
        setProvider(null)
        setWalletId(null)
        return
      }
      setAccount(address)
    })
  }, [provider])

  const blockingReason = useMemo(() => {
    if (solPrice && !solPrice.ok) return solPrice.reason
    if (stockPrice && !stockPrice.ok) return stockPrice.reason
    if (quote && !quote.ok) return quote.reason
    return null
  }, [solPrice, stockPrice, quote])

  /**
   * A greyed-out button with no explanation is a dead end, so the reason it
   * cannot be pressed is always spelled out next to it.
   */
  const cannotSend =
    blockingReason ??
    (!account
      ? 'Connect a wallet to send.'
      : !amountEntered
        ? 'Enter an amount first.'
        : !Number.isFinite(usd)
          ? 'Enter an amount first.'
          : !splitsValid
            ? `Enter a winner count from 1 to ${MAX_WINNERS}.`
            : usd > MAX_GIFT_USD
            ? `The most you can send at once is $${MAX_GIFT_USD.toLocaleString('en-US')}.`
            : perWinnerUsd < MIN_GIFT_USD
              ? splits > 1
                ? `Split ${splits} ways that is under $${MIN_GIFT_USD} each. Raise the amount or cut the number of winners.`
                : `The smallest gift is $${MIN_GIFT_USD}.`
              : quoting
                ? 'Working out the price.'
                : !quote?.ok
                  ? 'Waiting for a price we can stand behind.'
                  : null)

  const canSend = stage === 'compose' && cannotSend === null && !!provider && !!grossLamports

  /**
   * Hands the batch out chunk by chunk, marking each gift funded only once its
   * transaction has confirmed, so a failure halfway through leaves an accurate
   * record of which links are real.
   */
  const distribute = useCallback(
    async (current: Batch, sender: PublicKey, wallet: SolanaProvider) => {
      const pending = current.keys.slice(current.fundedThrough)
      const { transactions, lastValidBlockHeight } = await buildDistributionTransactions({
        connection: getConnection(),
        sender,
        mint: new PublicKey(stock.mint),
        tokenProgram: new PublicKey(stock.tokenProgram),
        decimals: stock.decimals,
        giftOwners: pending.map((k) => k.keypair.publicKey),
        amountPerGift: current.amountPerGift,
      })

      const signed = await signAll(wallet, transactions)

      let funded = current.fundedThrough
      for (let i = 0; i < transactions.length; i++) {
        const signature = signed
          ? await sendRaw(signed[i].serialize())
          : await signAndSend(wallet, transactions[i])
        await confirmSignature(signature, lastValidBlockHeight)
        distributionSigs.current = [...distributionSigs.current, signature]
        funded = Math.min(current.keys.length, funded + GIFTS_PER_TRANSACTION)
        batchRef.current = { ...current, fundedThrough: funded }
        setBatch(batchRef.current)
      }
    },
    [stock.mint, stock.decimals, stock.tokenProgram],
  )

  async function onSend() {
    if (!canSend || !provider || !account || !grossLamports || !quote?.ok) return
    setSendError(null)
    setStage('swapping')

    const mint = new PublicKey(stock.mint)
    const feeLamports = grossLamports - netAfterFee(grossLamports)
    const feeWallet = FEE_WALLET ? new PublicKey(FEE_WALLET) : null

    try {
      // The fee payer has to be the account the wallet authorizes right now.
      // A stale address is what Phantom rejects as unauthorized.
      const wallet = currentProvider(walletId) ?? provider
      const senderAddress = await ensureConnected(wallet)
      const sender = new PublicKey(senderAddress)
      setProvider(wallet)
      setAccount(senderAddress)

      // Generated in the browser. The secrets go into the URL fragments and are
      // never sent anywhere. A giveaway derives every share from one master seed.
      const master = splits > 1 ? generateClaimKey() : null
      const keys = master ? await deriveBatchKeys(master.secret, splits) : [generateClaimKey()]

      if (splits === 1) {
        const { transaction, lastValidBlockHeight } = await buildSwapTransaction({
          connection: getConnection(),
          sender,
          destinationOwner: keys[0].keypair.publicKey,
          mint,
          tokenProgram: new PublicKey(stock.tokenProgram),
          quote: quote.raw,
          feeLamports,
          feeWallet,
        })

        const signature = await signAndSend(wallet, transaction)
        setTxSig(signature)
        setClaimLink(buildClaimLink(brand.baseUrl, keys[0].secret))
        try {
          await confirmSignature(signature, lastValidBlockHeight)
        } catch {
          // The wallet already submitted it. Public RPCs often report expiry
          // for a transaction that landed; the link is the gift either way.
        }
        void publishGift({
          keys: [keys[0]],
          mint: stock.mint,
          signatures: [signature],
          private: isPrivate,
        })
        setStage('done')
        return
      }

      // A split buys the whole batch in one swap, so everyone gets the same
      // price, and then hands out equal shares from the sender's own account.
      const tokenProgram = new PublicKey(stock.tokenProgram)
      const before = await tokenBalance(getConnection(), sender, mint, tokenProgram)
      const { transaction, lastValidBlockHeight } = await buildSwapTransaction({
        connection: getConnection(),
        sender,
        destinationOwner: sender,
        mint,
        tokenProgram,
        quote: quote.raw,
        feeLamports,
        feeWallet,
      })

      const signature = await signAndSend(wallet, transaction)
      setTxSig(signature)
      try {
        await confirmSignature(signature, lastValidBlockHeight)
      } catch {
        // Fall through to the balance poll, which is the real answer.
      }

      setStage('distributing')
      const received = await waitForBalanceAbove(sender, mint, tokenProgram, before)
      const amountPerGift = received / BigInt(splits)
      const fresh: Batch = { keys, fundedThrough: 0, amountPerGift, masterSecret: master!.secret }
      batchRef.current = fresh
      distributionSigs.current = []
      setBatch(fresh)

      await distribute(fresh, sender, wallet)
      const funded = batchRef.current
      if (funded && funded.fundedThrough > 0 && distributionSigs.current.length > 0) {
        void publishGift({
          keys: funded.keys.slice(0, funded.fundedThrough),
          mint: stock.mint,
          signatures: distributionSigs.current,
          private: isPrivate,
        })
      }
      setStage('done')
    } catch (error) {
      setSendError(readableError(error))
      // Once the swap has landed the stock exists, so the result screen is the
      // right place to be even on failure: it shows the links that are real and
      // offers to finish the rest.
      setStage(batchRef.current ? 'done' : 'compose')
    }
  }

  async function onRetryBatch() {
    const current = batchRef.current
    if (!current || !provider || !account) return
    setSendError(null)
    setStage('distributing')
    try {
      const wallet = currentProvider(walletId) ?? provider
      const senderAddress = await ensureConnected(wallet)
      setProvider(wallet)
      setAccount(senderAddress)
      await distribute(current, new PublicKey(senderAddress), wallet)
      const funded = batchRef.current
      if (funded && funded.fundedThrough > 0 && distributionSigs.current.length > 0) {
        void publishGift({
          keys: funded.keys.slice(0, funded.fundedThrough),
          mint: stock.mint,
          signatures: distributionSigs.current,
          private: isPrivate,
        })
      }
      setStage('done')
    } catch (error) {
      setSendError(readableError(error))
      setStage('done')
    }
  }

  if (stage === 'done' && claimLink) {
    return <GiftReady link={claimLink} txSig={txSig} stock={stock} usd={usd} />
  }

  if (stage === 'done' && batch) {
    return (
      <BatchReady
        batch={batch}
        txSig={txSig}
        stock={stock}
        perWinnerUsd={perWinnerUsd}
        error={sendError}
        onRetry={() => void onRetryBatch()}
      />
    )
  }

  const busy = stage === 'swapping' || stage === 'distributing'

  return (
    <div className="rise space-y-4">
      <Card className="p-6">
        <div className="flex items-center justify-between gap-4">
          <Label>Wallet</Label>
          {account && (
            <span className="text-13 text-dim">
              <span className="mr-2 inline-block size-1.5 translate-y-[-1px] rounded-full bg-positive" />
              {shortAddress(account)}
            </span>
          )}
        </div>
        {!account && (
          <div className="mt-3 space-y-2">
            {wallets.length > 0 ? (
              wallets.map((wallet) => (
                <Button
                  key={wallet.id}
                  variant="secondary"
                  className="w-full"
                  onClick={() => void onConnect(wallet)}
                >
                  {wallet.name}
                </Button>
              ))
            ) : (
              <p className="text-13 text-dim">
                No Solana wallet detected here. Install Phantom, or open this page inside a wallet app.
              </p>
            )}
            {connectError && <ErrorNote>{connectError}</ErrorNote>}
          </div>
        )}
      </Card>

      <Card className="p-6">
        <Label>What to send</Label>
        <AssetGroup
          label="Stocks"
          options={STOCKS}
          selected={stock}
          onSelect={(next) => {
            setStock(next)
            setMintInput('')
            setMintError(null)
          }}
        />
        <AssetGroup
          label="Memecoins"
          options={MEMES}
          selected={stock}
          onSelect={(next) => {
            setStock(next)
            setMintInput('')
            setMintError(null)
          }}
        />
        <div className="mt-4">
          <p className="mb-2 font-mono text-12 uppercase tracking-[0.14em] text-dim">Custom mint</p>
          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              value={mintInput}
              onChange={(e) => setMintInput(e.target.value.trim())}
              placeholder="Paste a Solana mint address"
              aria-label="Custom token mint address"
              className="h-10 min-w-0 flex-1 rounded-input border border-line bg-canvas px-3 font-mono text-12 outline-none transition-colors duration-150 focus:border-dim/40"
            />
            <Button
              variant="secondary"
              disabled={!mintInput || mintLooking}
              onClick={() => {
                setMintLooking(true)
                setMintError(null)
                void resolveMint(getConnection(), mintInput).then((result) => {
                  setMintLooking(false)
                  if (!result.ok) {
                    setMintError(result.reason)
                    return
                  }
                  setStock(result.stock)
                })
              }}
            >
              {mintLooking ? 'Checking' : 'Use mint'}
            </Button>
          </div>
          {mintError && <div className="mt-3">{<ErrorNote>{mintError}</ErrorNote>}</div>}
          {!findListed(stock) && (
            <p className="mt-3 text-13 text-dim">
              Sending {stock.name} ({stock.ticker}). The live quote still has to clear the price-impact limit.
            </p>
          )}
        </div>
      </Card>

      <Card className="p-6">
        <div className="flex items-center justify-between gap-4">
          <Label>How much</Label>
          <div className="flex rounded-full border border-line p-0.5">
            {(['usd', 'shares'] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => switchAmountMode(mode)}
                aria-pressed={amountMode === mode}
                disabled={mode === 'shares' && (sharesUnpriceable || stockUsd === null)}
                className={`h-7 rounded-full px-3 text-12 transition-colors duration-150 disabled:cursor-not-allowed disabled:text-dim/50 ${
                  amountMode === mode ? 'bg-raised text-text' : 'text-dim hover:text-text'
                }`}
              >
                {mode === 'usd' ? 'Dollars' : stock.kind === 'meme' ? 'Tokens' : 'Shares'}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-2">
          {(amountMode === 'usd' ? PRESET_USD : stock.kind === 'meme' ? memePresets(stockUsd) : PRESET_SHARES).map((preset) => {
            const value = String(preset)
            const active = (amountMode === 'usd' ? usdInput : sharesInput) === value
            return (
              <button
                key={`${amountMode}-${preset}`}
                type="button"
                onClick={() => (amountMode === 'usd' ? setUsdInput(value) : setSharesInput(value))}
                aria-pressed={active}
                className={`h-10 rounded-input border px-4 text-13 transition-colors duration-150 ${
                  active
                    ? 'border-text/50 bg-raised text-text'
                    : 'border-line text-dim hover:border-dim/40 hover:text-text'
                }`}
              >
                {amountMode === 'usd' ? `$${preset}` : preset}
              </button>
            )
          })}
          <div className="relative">
            {amountMode === 'usd' && (
              <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-dim">$</span>
            )}
            <input
              inputMode="decimal"
              value={amountMode === 'usd' ? usdInput : sharesInput}
              onChange={(e) => {
                const cleaned = e.target.value.replace(/[^0-9.]/g, '')
                if (amountMode === 'usd') setUsdInput(cleaned)
                else setSharesInput(cleaned)
              }}
              aria-label={
                amountMode === 'usd'
                  ? 'Amount in US dollars'
                  : `Number of ${stock.ticker} ${stock.kind === 'meme' ? 'tokens' : 'shares'}`
              }
              className={`h-10 w-32 rounded-input border border-line bg-canvas pr-3 text-13 outline-none transition-colors duration-150 focus:border-dim/40 ${
                amountMode === 'usd' ? 'pl-7' : 'pl-3'
              }`}
            />
            {amountMode === 'shares' && (
              <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-12 text-dim">
                {stock.ticker}
              </span>
            )}
          </div>
        </div>

        {amountMode === 'shares' && Number.isFinite(usd) && (
          <p className="mt-3 text-13 text-dim">
            {sharesInput || 0} {stock.ticker} is about {formatUsd(usd)} right now.
          </p>
        )}
      </Card>

      <Card className="p-6">
        <div className="flex items-center justify-between gap-4">
          <Label>Winners</Label>
          {splitsValid && splits > 1 && <Tag>One link, {splits} shares</Tag>}
        </div>
        <p className="measure mt-2 text-13 text-dim">
          Split it across several people. You get one link. Each wallet can claim one share, and
          anything nobody opens still comes back to you.
        </p>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          {PRESET_SPLITS.map((n) => (
            <button
              key={n}
              type="button"
              onClick={() => setSplitsInput(String(n))}
              aria-pressed={splits === n}
              className={`h-10 rounded-input border px-4 text-13 transition-colors duration-150 ${
                splits === n
                  ? 'border-text/50 bg-raised text-text'
                  : 'border-line text-dim hover:border-dim/40 hover:text-text'
              }`}
            >
              {n === 1 ? '1 winner' : n}
            </button>
          ))}
          <input
            inputMode="numeric"
            value={splitsInput}
            onChange={(e) => setSplitsInput(e.target.value.replace(/[^0-9]/g, ''))}
            aria-label="Custom number of winners"
            className="h-10 w-24 rounded-input border border-line bg-canvas px-3 text-13 outline-none transition-colors duration-150 focus:border-dim/40"
          />
        </div>
        {splits > 1 && Number.isFinite(perWinnerUsd) && (
          <p className="mt-3 text-13 text-dim">
            About {formatUsd(perWinnerUsd)} of {stock.ticker} each.
          </p>
        )}
      </Card>

      <Card className="p-6">
        <div className="flex items-center justify-between gap-4">
          <div>
            <Label>Private</Label>
            <p className="measure mt-2 text-13 text-dim">
              Hide this gift from the Volume page. The transaction is still public on Solana.
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-label="Private"
            aria-checked={isPrivate}
            onClick={() => setIsPrivate((value) => !value)}
            className={`h-8 w-14 shrink-0 rounded-full border transition-colors duration-150 ${
              isPrivate ? 'border-text bg-accent' : 'border-line bg-raised'
            }`}
          >
            <span
              className={`block size-6 rounded-full bg-surface transition-transform duration-150 ${
                isPrivate ? 'translate-x-7' : 'translate-x-1'
              }`}
            />
          </button>
        </div>
      </Card>

      <Card className="p-6">
        <Label>Before you commit</Label>
        <dl className="mt-4 space-y-3 text-13">
          <Row label={`${stock.ticker} price`}>
            {stockPrice == null ? (
              <Skeleton className="ml-auto h-4 w-24" />
            ) : stockPrice.ok ? (
              <span>{formatUsd(stockPrice.usd)}</span>
            ) : (
              <span className="text-dim">unavailable</span>
            )}
          </Row>

          <Row label={`You pay`}>
            {grossLamports ? (
              <span>
                {(Number(grossLamports) / 10 ** SOL_DECIMALS).toFixed(5)} {NATIVE_SYMBOL}
              </span>
            ) : (
              <span className="text-dim">–</span>
            )}
          </Row>

          <Row label={splits > 1 ? 'They receive, in total' : 'They receive'}>
            {quoting ? (
              <Skeleton className="ml-auto h-4 w-32" />
            ) : quote?.ok ? (
              <span>
                ≈ {formatTokenAmount(quote.amountOut, stock.decimals)} {stock.ticker}
              </span>
            ) : (
              <span className="text-dim">–</span>
            )}
          </Row>

          {splits > 1 && (
            <Row label="Each winner">
              {quote?.ok ? (
                <span>
                  ≈ {formatTokenAmount(quote.amountOut / BigInt(splits), stock.decimals)} {stock.ticker}
                </span>
              ) : (
                <span className="text-dim">–</span>
              )}
            </Row>
          )}

          <Row label="Price impact">
            {quoting ? (
              <Skeleton className="ml-auto h-4 w-14" />
            ) : quote?.ok ? (
              <span className={quote.priceImpactBps > 100 ? 'text-negative' : undefined}>
                {formatImpact(quote.priceImpactBps)}
              </span>
            ) : (
              <span className="text-dim">–</span>
            )}
          </Row>

          <Row label="Route">
            {quote?.ok ? <span className="text-dim">{quote.route.label}</span> : <span className="text-dim">–</span>}
          </Row>

          <Row label="Protocol fee">
            <span>{(FEE_BPS / 100).toFixed(2)}%</span>
          </Row>

          <Row label={splits > 1 ? `Account rent, ${splits} accounts` : 'Account rent'}>
            {rentLamports == null ? (
              <Skeleton className="ml-auto h-4 w-20" />
            ) : (
              <span>
                {((rentLamports * splits) / 10 ** SOL_DECIMALS).toFixed(5)} {NATIVE_SYMBOL}
              </span>
            )}
          </Row>
        </dl>

        {splits > 1 && (
          <p className="measure mt-4 text-13 text-dim">
            Each gift is a real account on Solana, so each one needs rent to exist. It is returned when
            the gift is claimed, and that refund is what pays for claims being free for the person
            opening them.
          </p>
        )}

        {blockingReason && (
          <div className="mt-5">
            <Unavailable reason={blockingReason} />
          </div>
        )}
        {sendError && <div className="mt-5">{<ErrorNote>{sendError}</ErrorNote>}</div>}

        <div className="mt-6 space-y-2">
          <Button
            size="lg"
            className="w-full"
            onClick={() => void onSend()}
            disabled={!canSend}
            disabledReason={cannotSend ?? undefined}
          >
            {busy && <Spinner />}
            {stage === 'swapping'
              ? 'Confirm in your wallet'
              : stage === 'distributing'
                ? 'Handing out the shares'
                : splits > 1
                  ? `Create a ${splits}-winner link`
                  : 'Create the gift link'}
          </Button>
          {cannotSend && !blockingReason && <p className="text-13 text-dim">{cannotSend}</p>}
        </div>

        {txSig && busy && (
          <p className="mt-4 text-13 text-dim">
            Waiting for the chain.{' '}
            <a
              href={`${EXPLORER_URL}/tx/${txSig}`}
              target="_blank"
              rel="noreferrer noopener"
              className="underline underline-offset-4 hover:text-text"
            >
              Follow it on Solscan
            </a>
          </p>
        )}
      </Card>
    </div>
  )

  /** Carries the value across so switching units never silently changes the amount. */
  function switchAmountMode(next: AmountMode) {
    if (next === amountMode) return
    if (next === 'shares' && stockUsd) {
      const value = Number.parseFloat(usdInput)
      setSharesInput(Number.isFinite(value) ? trimNumber(value / stockUsd) : '')
    }
    if (next === 'usd' && stockUsd) {
      const value = Number.parseFloat(sharesInput)
      setUsdInput(Number.isFinite(value) ? trimNumber(value * stockUsd) : '')
    }
    setAmountModeChoice(next)
  }
}

/**
 * The swap's exact output is only known once it has landed, and the confirmation
 * call can time out on a transaction that succeeded, so the balance itself is
 * the thing worth waiting on.
 */
async function waitForBalanceAbove(
  owner: PublicKey,
  mint: PublicKey,
  tokenProgram: PublicKey,
  before: bigint,
): Promise<bigint> {
  const deadline = Date.now() + 90_000
  while (Date.now() < deadline) {
    const now = await tokenBalance(getConnection(), owner, mint, tokenProgram)
    if (now > before) return now - before
    await new Promise((resolve) => setTimeout(resolve, 1_000))
  }
  throw new Error('The swap did not show up in your wallet in time. Check Solscan before retrying.')
}

function findListed(stock: Stock): boolean {
  return STOCKS.some((item) => item.mint === stock.mint) || MEMES.some((item) => item.mint === stock.mint)
}

function AssetGroup({
  label,
  options,
  selected,
  onSelect,
}: {
  label: string
  options: readonly Stock[]
  selected: Stock
  onSelect: (stock: Stock) => void
}) {
  return (
    <div className="mt-4">
      <p className="mb-2 font-mono text-12 uppercase tracking-[0.14em] text-dim">{label}</p>
      <div className="grid grid-cols-2 gap-2">
        {options.map((option) => {
          const active = option.mint === selected.mint
          return (
            <button
              key={option.symbol}
              type="button"
              onClick={() => onSelect(option)}
              aria-pressed={active}
              className={`flex items-center gap-2.5 rounded-input border px-3 py-2.5 text-left transition-colors duration-150 ${
                active ? 'border-text/50 bg-raised' : 'border-line hover:border-dim/40'
              }`}
            >
              <StockLogo symbol={option.symbol} size={28} />
              <span className="min-w-0">
                <span className="block truncate text-13 font-medium">{option.ticker}</span>
                <span className="block truncate text-12 text-dim">{option.name}</span>
              </span>
            </button>
          )
        })}
      </div>
    </div>
  )
}

/** Token presets that land near the same dollar amounts as the stock presets. */
function memePresets(usdPrice: number | null): number[] {
  if (!usdPrice || usdPrice <= 0) return [1_000, 10_000, 100_000, 1_000_000]
  return PRESET_USD.map((usd) => {
    const tokens = usd / usdPrice
    if (tokens >= 1000) return Math.round(tokens)
    if (tokens >= 1) return Number(tokens.toPrecision(3))
    return Number(tokens.toPrecision(2))
  })
}

function trimNumber(value: number): string {
  return String(Number(value.toFixed(6)))
}

async function publishGift(input: {
  keys: ClaimKey[]
  mint: string
  signatures: string[]
  private: boolean
}) {
  const gifts = input.keys.map((key) => key.keypair.publicKey.toBase58())
  const proofs = input.keys.map((key, index) =>
    signVolumeProof(key.keypair.secretKey, gifts[index], input.mint, input.private),
  )
  const body = JSON.stringify({
    gifts,
    mint: input.mint,
    signatures: input.signatures,
    proofs,
    private: input.private,
  })

  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      const response = await fetch('/api/volume', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body,
      })
      if (response.ok) return
    } catch {
      // The gift itself is already on chain. Volume is a public record, not the gift.
    }
    await new Promise((resolve) => setTimeout(resolve, 1500))
  }
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4">
      <dt className="text-dim">{label}</dt>
      <dd className="text-right">{children}</dd>
    </div>
  )
}

function GiftReady({
  link,
  txSig,
  stock,
  usd,
}: {
  link: string
  txSig: string | null
  stock: Stock
  usd: number
}) {
  const [copied, setCopied] = useState(false)
  const shareText = `I sent you ${formatUsd(usd)} of ${stock.name}. Claim it here:`

  return (
    <div className="rise space-y-4">
      <Card className="p-6 sm:p-8">
        <div className="flex items-center gap-3">
          <StockLogo symbol={stock.symbol} size={40} />
          <div>
            <p className="font-medium">Your gift is ready</p>
            <p className="text-13 text-dim">{formatUsd(usd)} of {stock.name}, waiting to be claimed.</p>
          </div>
        </div>

        <div className="mt-6">
          <Label>The link is the gift</Label>
          <div className="mt-2 flex flex-col gap-2 sm:flex-row">
            <input
              readOnly
              value={link}
              aria-label="Your claim link"
              onFocus={(e) => e.currentTarget.select()}
              className="min-w-0 flex-1 rounded-input border border-line bg-canvas px-4 py-3 font-mono text-12 outline-none"
            />
            <Button
              size="lg"
              onClick={() => {
                void navigator.clipboard.writeText(link).then(() => {
                  setCopied(true)
                  setTimeout(() => setCopied(false), 2000)
                })
              }}
            >
              {copied ? 'Copied' : 'Copy'}
            </Button>
          </div>
        </div>

        <div className="mt-5">
          <Warning>
            <p>
              <strong>Anyone who has this link can claim it.</strong> The key that unlocks the gift is in
              the link itself, after the <code className="text-text">#</code>. That part never reaches our
              servers, which is why we cannot take it for you, and why we cannot get it back if you post
              it somewhere public. Send it the way you would send cash, and keep your own copy: the same
              link is how you take the gift back if it goes unclaimed.
            </p>
          </Warning>
        </div>

        <div className="mt-5 flex flex-wrap gap-2">
          <Button
            variant="secondary"
            href={`https://x.com/intent/tweet?text=${encodeURIComponent(shareText)}&url=${encodeURIComponent(link)}`}
          >
            Share on X
          </Button>
          <Button variant="secondary" href={`https://wa.me/?text=${encodeURIComponent(`${shareText} ${link}`)}`}>
            WhatsApp
          </Button>
          {txSig && (
            <Button variant="ghost" href={`${EXPLORER_URL}/tx/${txSig}`}>
              View transaction
            </Button>
          )}
        </div>
      </Card>

      <Card className="p-6">
        <p className="font-medium">Changed your mind?</p>
        <p className="measure mt-2 text-13 text-dim">
          Open your own copy of the link and claim it into your own wallet. Until someone claims it, the
          share sits untouched at the gift address, and the link is the only thing that can move it.
        </p>
      </Card>

      <Button variant="secondary" href="/send">
        Send another
      </Button>
    </div>
  )
}

/**
 * A split's result. Only the gifts that actually landed are shown as links,
 * because handing someone a link to an empty account is worse than telling them
 * the batch stopped early.
 */
function BatchReady({
  batch,
  txSig,
  stock,
  perWinnerUsd,
  error,
  onRetry,
}: {
  batch: Batch
  txSig: string | null
  stock: Stock
  perWinnerUsd: number
  error: string | null
  onRetry: () => void
}) {
  const remaining = batch.keys.length - batch.fundedThrough
  const ready = remaining === 0
  const link = ready ? buildBatchClaimLink(brand.baseUrl, batch.masterSecret, batch.keys.length) : null
  const [copied, setCopied] = useState(false)

  return (
    <div className="rise space-y-4">
      <Card className="p-6 sm:p-8">
        <div className="flex items-center gap-3">
          <StockLogo symbol={stock.symbol} size={40} />
          <div>
            <p className="font-medium">
              {ready ? `${batch.keys.length} shares are ready` : 'The giveaway is not finished yet'}
            </p>
            <p className="text-13 text-dim">
              {Number.isFinite(perWinnerUsd) ? `About ${formatUsd(perWinnerUsd)} of ${stock.name} each.` : stock.name}
            </p>
          </div>
        </div>

        {remaining > 0 && (
          <div className="mt-5 space-y-3">
            {error && <ErrorNote>{error}</ErrorNote>}
            <Warning>
              <p>
                <strong>{remaining} of them did not go out.</strong> That part of the stock is still in
                your wallet, untouched. Finishing the batch funds the remaining {remaining}{' '}
                {remaining === 1 ? 'share' : 'shares'}; the giveaway link is only safe to share once every
                share has landed.
              </p>
            </Warning>
            <Button onClick={onRetry}>Finish the remaining {remaining}</Button>
          </div>
        )}

        {link && (
          <>
            <div className="mt-6 flex items-center justify-between gap-4">
              <Label>One giveaway link</Label>
              <Button
                variant="secondary"
                onClick={() => {
                  void navigator.clipboard.writeText(link).then(() => {
                    setCopied(true)
                    setTimeout(() => setCopied(false), 2000)
                  })
                }}
              >
                {copied ? 'Copied' : 'Copy'}
              </Button>
            </div>
            <input
              readOnly
              value={link}
              aria-label="Giveaway claim link"
              onFocus={(e) => e.currentTarget.select()}
              className="mt-3 w-full rounded-input border border-line bg-canvas px-3 py-2 font-mono text-12 outline-none"
            />
          </>
        )}

        <div className="mt-5">
          <Warning>
            <p>
              <strong>The link is the giveaway.</strong> Share that one link. Each wallet can claim one
              share. Keep your own copy: the same link is how you take back anything nobody opens.
            </p>
          </Warning>
        </div>

        {txSig && (
          <div className="mt-5">
            <Button variant="ghost" href={`${EXPLORER_URL}/tx/${txSig}`}>
              View the purchase
            </Button>
          </div>
        )}
      </Card>

      <Button variant="secondary" href="/send">
        Send another
      </Button>
    </div>
  )
}

/** Wallet errors are long and technical; the first line is the part a person can act on. */
function readableError(error: unknown): string {
  if (!(error instanceof Error)) return 'The transaction failed.'
  const first = error.message.split('\n')[0]
  if (/user rejected|denied|declined/i.test(first)) return 'You cancelled the transaction in your wallet.'
  if (isUnauthorized(error) || /not been authorized/i.test(first)) {
    return 'Your wallet needs to approve this site again. Connect the wallet, then send.'
  }
  if (/insufficient|not enough/i.test(first)) return `Not enough ${NATIVE_SYMBOL} in that wallet to cover this.`
  if (/expired|block height exceeded|too long to confirm/i.test(first)) {
    return 'The network took too long to confirm. Try sending again.'
  }
  return first
}
