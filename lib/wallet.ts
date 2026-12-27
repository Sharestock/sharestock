'use client'

import type { PublicKey, Transaction, VersionedTransaction } from '@solana/web3.js'

/**
 * Wallet connection via the injected providers the Solana wallets actually
 * ship. No wallet SDK is pulled in: the receiver flow has to work for someone
 * who has never used a wallet before, and shipping a megabyte of connector code
 * to that person makes the experience worse, not better.
 */

/** The provider surface Phantom, Solflare and Backpack all expose. */
export type SolanaProvider = {
  publicKey: PublicKey | null
  isConnected?: boolean
  connect: (options?: { onlyIfTrusted?: boolean }) => Promise<{ publicKey: PublicKey } | void>
  signAndSendTransaction: (
    tx: Transaction | VersionedTransaction,
  ) => Promise<{ signature: string }>
  /**
   * Optional: sends a whole batch to the wallet as one approval. Every wallet
   * worth supporting has it, but a wallet that does not is still usable, so
   * splitting falls back to one approval per transaction rather than refusing.
   */
  signAllTransactions?: <T extends Transaction | VersionedTransaction>(txs: T[]) => Promise<T[]>
  on?: (event: 'accountChanged' | 'disconnect' | 'connect', handler: (publicKey: PublicKey | null) => void) => void
  off?: (event: 'accountChanged' | 'disconnect' | 'connect', handler: (publicKey: PublicKey | null) => void) => void
  removeListener?: (
    event: 'accountChanged' | 'disconnect' | 'connect',
    handler: (publicKey: PublicKey | null) => void,
  ) => void
}

export type DiscoveredWallet = {
  id: string
  name: string
  provider: SolanaProvider
}

type WindowWithWallets = Window & {
  phantom?: { solana?: SolanaProvider & { isPhantom?: boolean } }
  solana?: SolanaProvider & { isPhantom?: boolean }
  solflare?: SolanaProvider & { isSolflare?: boolean }
  backpack?: SolanaProvider & { isBackpack?: boolean }
}

export function discoverWallets(): Promise<DiscoveredWallet[]> {
  if (typeof window === 'undefined') return Promise.resolve([])

  // Providers inject before load, but a short settle keeps slow extensions in.
  return new Promise((resolve) => {
    const read = () => {
      const w = window as WindowWithWallets
      const found: DiscoveredWallet[] = []

      const phantom = w.phantom?.solana ?? (w.solana?.isPhantom ? w.solana : undefined)
      if (phantom) found.push({ id: 'phantom', name: 'Phantom', provider: phantom })
      if (w.solflare) found.push({ id: 'solflare', name: 'Solflare', provider: w.solflare })
      if (w.backpack) found.push({ id: 'backpack', name: 'Backpack', provider: w.backpack })

      if (found.length === 0 && w.solana) {
        found.push({ id: 'injected', name: 'Browser wallet', provider: w.solana })
      }
      resolve(found)
    }
    if (document.readyState === 'complete') setTimeout(read, 150)
    else window.addEventListener('load', () => setTimeout(read, 150), { once: true })
  })
}

export async function connect(provider: SolanaProvider): Promise<string> {
  const result = await provider.connect()
  const publicKey = (result && 'publicKey' in result && result.publicKey) || provider.publicKey
  if (!publicKey) throw new Error('No account was returned by the wallet.')
  return publicKey.toBase58()
}

/**
 * Phantom returns 4100 when the site is no longer a trusted app for the
 * account that is selected right now. That happens after the approval is
 * revoked, the account is switched, or the injected session drops while the
 * page still shows the old address. Connecting again restores the approval
 * before a signature is requested.
 */
export function isUnauthorized(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false
  const code = 'code' in error ? (error as { code?: unknown }).code : undefined
  const message =
    error instanceof Error
      ? error.message
      : 'message' in error
        ? String((error as { message?: unknown }).message ?? '')
        : ''
  return code === 4100 || /not been authorized/i.test(message)
}

/** Re-reads the injected wallet. Extensions replace the provider object on reload. */
export function currentProvider(id: string | null): SolanaProvider | null {
  if (!id || typeof window === 'undefined') return null
  const w = window as WindowWithWallets
  if (id === 'phantom') return w.phantom?.solana ?? (w.solana?.isPhantom ? w.solana : undefined) ?? null
  if (id === 'solflare') return w.solflare ?? null
  if (id === 'backpack') return w.backpack ?? null
  if (id === 'injected') return w.solana ?? null
  return null
}

/**
 * Makes sure the wallet still trusts this site, and returns the account that
 * is authorized now. A trusted site reconnects without a prompt.
 */
export async function ensureConnected(provider: SolanaProvider): Promise<string> {
  try {
    return await connect(provider)
  } catch (error) {
    // Some wallets reject a second connect while the session is still open.
    // A rejection from the user is not that case, and must stop the send.
    if (isUserRejected(error)) throw error
    if (provider.isConnected && provider.publicKey) return provider.publicKey.toBase58()
    throw error
  }
}

function isUserRejected(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false
  const code = 'code' in error ? (error as { code?: unknown }).code : undefined
  const message = error instanceof Error ? error.message : ''
  return code === 4001 || /user rejected|denied|declined/i.test(message)
}

function feePayerOf(transaction: Transaction | VersionedTransaction): string | null {
  if ('version' in transaction) {
    return transaction.message.staticAccountKeys[0]?.toBase58() ?? null
  }
  return transaction.feePayer?.toBase58() ?? null
}

function assertSameAccount(provider: SolanaProvider, transaction: Transaction | VersionedTransaction) {
  const payer = feePayerOf(transaction)
  const current = provider.publicKey?.toBase58()
  if (payer && current && payer !== current) {
    throw new Error('The wallet account changed. Send again.')
  }
}

export async function signAndSend(
  provider: SolanaProvider,
  transaction: Transaction | VersionedTransaction,
): Promise<string> {
  await ensureConnected(provider)
  assertSameAccount(provider, transaction)
  try {
    const { signature } = await provider.signAndSendTransaction(transaction)
    return signature
  } catch (error) {
    if (!isUnauthorized(error)) throw error
    await connect(provider)
    assertSameAccount(provider, transaction)
    const { signature } = await provider.signAndSendTransaction(transaction)
    return signature
  }
}

export async function signAll(
  provider: SolanaProvider,
  transactions: VersionedTransaction[],
): Promise<VersionedTransaction[] | null> {
  if (!provider.signAllTransactions) return null
  await ensureConnected(provider)
  if (transactions[0]) assertSameAccount(provider, transactions[0])
  try {
    return await provider.signAllTransactions(transactions)
  } catch (error) {
    if (!isUnauthorized(error)) throw error
    await connect(provider)
    if (transactions[0]) assertSameAccount(provider, transactions[0])
    return provider.signAllTransactions(transactions)
  }
}

export function watchAccount(
  provider: SolanaProvider,
  onChange: (address: string | null) => void,
): () => void {
  const handleAccount = (publicKey: PublicKey | null) => {
    onChange(publicKey ? publicKey.toBase58() : null)
  }
  const handleDisconnect = () => onChange(null)
  provider.on?.('accountChanged', handleAccount)
  provider.on?.('disconnect', handleDisconnect)
  return () => {
    const stop = provider.off ?? provider.removeListener
    stop?.('accountChanged', handleAccount)
    stop?.('disconnect', handleDisconnect)
  }
}

// ─────────────────────────────────────────────
//        Onboarding a receiver with no wallet
// ─────────────────────────────────────────────

export type WalletOption = {
  id: string
  name: string
  blurb: string
  /** Opens the wallet's in-app browser at the given URL. Mobile only. */
  deepLink: (url: string) => string
  /** Install page, shown as a QR code on desktop. */
  installUrl: string
}

/** The wallets that actually matter on this chain. */
export const WALLET_OPTIONS: readonly WalletOption[] = [
  {
    id: 'phantom',
    name: 'Phantom',
    blurb: 'The default choice on Solana.',
    deepLink: (url) =>
      `https://phantom.app/ul/browse/${encodeURIComponent(url)}?ref=${encodeURIComponent(new URL(url).origin)}`,
    installUrl: 'https://phantom.com/download',
  },
  {
    id: 'solflare',
    name: 'Solflare',
    blurb: 'Solana-native, browser extension or app.',
    deepLink: (url) =>
      `https://solflare.com/ul/v1/browse/${encodeURIComponent(url)}?ref=${encodeURIComponent(new URL(url).origin)}`,
    installUrl: 'https://www.solflare.com/download/',
  },
]

export function isMobile(): boolean {
  if (typeof navigator === 'undefined') return false
  return /android|iphone|ipad|ipod/i.test(navigator.userAgent)
}

export function shortAddress(address: string): string {
  return `${address.slice(0, 4)}…${address.slice(-4)}`
}
