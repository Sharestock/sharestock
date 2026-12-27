import { Keypair, PublicKey, type ParsedTransactionWithMeta, type TokenBalance } from '@solana/web3.js'
import bs58 from 'bs58'
import { findStockByMint } from './config'
import { withConnection } from './chain'
import { readGiftHoldings } from './giftTx'
import { readRegistry } from './volumeRegistry'
import type { VolumeClaim, VolumeIndex, VolumeWaiting } from './volumeTypes'

export type { VolumeClaim, VolumeIndex, VolumeWaiting }

function relayerAddress(): string | null {
  const raw = process.env.RELAYER_PRIVATE_KEY?.trim()
  if (!raw) return null
  try {
    const bytes = bs58.decode(raw)
    if (bytes.length === 64) return Keypair.fromSecretKey(bytes).publicKey.toBase58()
    if (bytes.length === 32) return Keypair.fromSeed(bytes).publicKey.toBase58()
    return null
  } catch {
    return null
  }
}

function tokenAmount(
  balances: TokenBalance[] | null | undefined,
  owner: string,
  mint: string,
): { amount: bigint; decimals: number } | null {
  let total = 0n
  let decimals = 0
  let found = false
  for (const balance of balances ?? []) {
    if (balance.owner !== owner || balance.mint !== mint) continue
    total += BigInt(balance.uiTokenAmount.amount)
    decimals = balance.uiTokenAmount.decimals
    found = true
  }
  return found ? { amount: total, decimals } : null
}

function readClaim(tx: ParsedTransactionWithMeta, signature: string, relayer: string): VolumeClaim | null {
  if (!tx.meta || tx.meta.err) return null
  const keys = tx.transaction.message.accountKeys
  const signers = keys.filter((key) => key.signer).map((key) => key.pubkey.toBase58())
  if (!signers.includes(relayer)) return null
  const gift = signers.find((signer) => signer !== relayer)
  if (!gift) return null

  const mints = new Set<string>()
  for (const balance of [...(tx.meta.preTokenBalances ?? []), ...(tx.meta.postTokenBalances ?? [])]) {
    mints.add(balance.mint)
  }

  for (const mint of mints) {
    const giftBefore = tokenAmount(tx.meta.preTokenBalances, gift, mint)
    const giftAfter = tokenAmount(tx.meta.postTokenBalances, gift, mint)
    if (!giftBefore || giftBefore.amount <= 0n) continue
    if (giftAfter && giftAfter.amount >= giftBefore.amount) continue

    const owners = new Set<string>()
    for (const balance of tx.meta.postTokenBalances ?? []) {
      if (balance.mint === mint && balance.owner && balance.owner !== gift) owners.add(balance.owner)
    }

    for (const owner of owners) {
      const before = tokenAmount(tx.meta.preTokenBalances, owner, mint)?.amount ?? 0n
      const after = tokenAmount(tx.meta.postTokenBalances, owner, mint)
      if (!after || after.amount <= before) continue
      const listed = findStockByMint(mint)
      const gained = after.amount - before
      return {
        signature,
        time: tx.blockTime ?? null,
        gift,
        claimer: owner,
        mint,
        amount: gained.toString(),
        decimals: after.decimals,
        ticker: listed?.ticker ?? 'tokens',
        name: listed?.name ?? 'A token',
      }
    }
  }

  return null
}

export async function loadVolumeIndex(): Promise<VolumeIndex> {
  const relayer = relayerAddress()
  const registry = await readRegistry()
  const hidden = new Set(registry.filter((record) => record.private).flatMap((record) => record.gifts))

  const claims: VolumeClaim[] = []
  if (relayer) {
    const signatures = await withConnection((conn) =>
      conn.getSignaturesForAddress(new PublicKey(relayer), { limit: 1000 }),
    )
    const parsed = await mapPool(signatures, 6, async (entry) => {
      if (entry.err) return null
      const tx = await withConnection((conn) =>
        conn.getParsedTransaction(entry.signature, { maxSupportedTransactionVersion: 0 }),
      )
      if (!tx) return null
      return readClaim(tx, entry.signature, relayer)
    })
    for (const claim of parsed) {
      if (!claim || hidden.has(claim.gift)) continue
      claims.push(claim)
    }
  }

  const claimedGifts = new Set(claims.map((claim) => claim.gift))
  const waiting: VolumeWaiting[] = []
  for (const record of registry) {
    if (record.private) continue
    for (const gift of record.gifts) {
      if (claimedGifts.has(gift) || hidden.has(gift)) continue
      const holdings = await withConnection((conn) => readGiftHoldings(conn, new PublicKey(gift)))
      const holding = holdings.find((item) => item.mint === record.mint) ?? holdings[0]
      if (!holding) continue
      const listed = findStockByMint(holding.mint)
      waiting.push({
        gift,
        mint: holding.mint,
        amount: holding.amount.toString(),
        decimals: holding.decimals,
        ticker: listed?.ticker ?? 'tokens',
        name: listed?.name ?? 'A token',
      })
    }
  }

  return { claims, waiting }
}

async function mapPool<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const out = new Array<R>(items.length)
  let next = 0
  async function worker() {
    while (next < items.length) {
      const index = next
      next += 1
      out[index] = await fn(items[index])
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, () => worker()))
  return out
}
