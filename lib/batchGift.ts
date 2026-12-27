import { PublicKey, type Connection, type ParsedTransactionWithMeta } from '@solana/web3.js'
import { deriveBatchKeys, type ClaimKey } from './claimKey'
import { findStockByMint, type Stock } from './config'
import { readGiftHoldings, type GiftHolding } from './giftTx'

export type BatchShare = {
  key: ClaimKey
  holding: GiftHolding | null
}

export type LoadedBatch = {
  shares: BatchShare[]
  open: BatchShare[]
  holding: GiftHolding
  symbol: string
  ticker: string
  name: string
  listed: Stock | undefined
  funder: string | null
}

function accountKey(key: unknown): string | null {
  if (!key) return null
  if (typeof key === 'string') return key
  if (typeof key === 'object' && 'pubkey' in key) {
    const pubkey = (key as { pubkey: PublicKey | string }).pubkey
    return typeof pubkey === 'string' ? pubkey : pubkey.toBase58()
  }
  return null
}

/** Load every derived share. Empty accounts are claimed or not yet funded. */
export async function loadBatchShares(
  connection: Connection,
  masterSecret: string,
  count: number,
): Promise<BatchShare[]> {
  const keys = await deriveBatchKeys(masterSecret, count)
  return Promise.all(
    keys.map(async (key) => {
      const holdings = await readGiftHoldings(connection, key.keypair.publicKey)
      return { key, holding: holdings[0] ?? null }
    }),
  )
}

/**
 * The wallet that funded the first share. For a giveaway that is the sender,
 * who is allowed to take back whatever nobody claimed.
 */
export async function findGiftFunder(connection: Connection, giftOwner: PublicKey): Promise<string | null> {
  const signatures = await connection.getSignaturesForAddress(giftOwner, { limit: 25 })
  if (signatures.length === 0) return null
  const oldest = [...signatures].reverse().find((entry) => !entry.err) ?? signatures[signatures.length - 1]
  const tx = await connection.getParsedTransaction(oldest.signature, {
    maxSupportedTransactionVersion: 0,
  })
  if (!tx) return null
  return accountKey(tx.transaction.message.accountKeys[0])
}

function recipientReceived(tx: ParsedTransactionWithMeta, recipient: string, mint: string): boolean {
  const before = new Map<number, bigint>()
  for (const balance of tx.meta?.preTokenBalances ?? []) {
    if (balance.owner === recipient && balance.mint === mint) {
      before.set(balance.accountIndex, BigInt(balance.uiTokenAmount.amount))
    }
  }
  for (const balance of tx.meta?.postTokenBalances ?? []) {
    if (balance.owner !== recipient || balance.mint !== mint) continue
    const previous = before.get(balance.accountIndex) ?? 0n
    if (BigInt(balance.uiTokenAmount.amount) > previous) return true
  }
  return false
}

function giftSigned(tx: ParsedTransactionWithMeta, gift: string): boolean {
  return tx.transaction.message.accountKeys.some((key) => {
    const pubkey = typeof key === 'string' ? key : key.pubkey.toBase58()
    const signer = typeof key === 'string' ? false : key.signer
    return signer && pubkey === gift
  })
}

/**
 * True when this wallet already received a share from the giveaway.
 * Open shares are skipped. A claim is a transaction signed by the gift key
 * that increases this wallet's balance, so funding the share does not count.
 */
export async function walletClaimedFromBatch(
  connection: Connection,
  giftOwners: PublicKey[],
  recipient: PublicKey,
  mint: string,
): Promise<boolean> {
  const wallet = recipient.toBase58()
  for (const gift of giftOwners) {
    const holdings = await readGiftHoldings(connection, gift)
    if (holdings.some((holding) => holding.mint === mint && holding.amount > 0n)) continue

    const giftAddress = gift.toBase58()
    const signatures = await connection.getSignaturesForAddress(gift, { limit: 8 })
    for (const signature of signatures) {
      if (signature.err) continue
      const tx = await connection.getParsedTransaction(signature.signature, {
        maxSupportedTransactionVersion: 0,
      })
      if (tx && giftSigned(tx, giftAddress) && recipientReceived(tx, wallet, mint)) return true
    }
  }
  return false
}

export async function loadGiveaway(
  connection: Connection,
  masterSecret: string,
  count: number,
): Promise<{ ok: true; batch: LoadedBatch } | { ok: false; reason: string; claimed: boolean }> {
  try {
    const shares = await loadBatchShares(connection, masterSecret, count)
    const open = shares.filter((share) => share.holding)
    if (open.length === 0) {
      return {
        ok: false,
        claimed: true,
        reason: 'Everything has been claimed',
      }
    }

    const holding = open[0].holding!
    const listed = findStockByMint(holding.mint)
    const funder = await findGiftFunder(connection, shares[0].key.keypair.publicKey)

    return {
      ok: true,
      batch: {
        shares,
        open,
        holding,
        symbol: listed?.symbol ?? 'tokens',
        ticker: listed?.ticker ?? 'tokens',
        name: listed?.name ?? 'A token',
        listed,
        funder,
      },
    }
  } catch {
    return {
      ok: false,
      claimed: false,
      reason: 'Could not read this giveaway from the network. Check your connection and try again.',
    }
  }
}
