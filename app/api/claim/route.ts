import { NextResponse } from 'next/server'
import { Keypair, PublicKey, Transaction } from '@solana/web3.js'
import { getAssociatedTokenAddressSync } from '@solana/spl-token'
import bs58 from 'bs58'
import { walletClaimedFromBatch } from '@/lib/batchGift'
import { getConnection, withConnection } from '@/lib/chain'

/**
 * The gasless relayer.
 *
 * The client builds the claim transaction, signs it with the gift keypair, and
 * sends it here with the fee payer left as our address. This endpoint spends
 * our money on someone else's transaction, so the rule is simple: never sign
 * anything we have not fully inspected. Every instruction is checked against a
 * whitelist before our signature is added; anything else is refused. A caller
 * who cannot get a claim through should cost us one RPC round trip, not a
 * failed transaction's worth of fees.
 *
 * The gift keypair's secret never appears here. Its signature over this exact
 * transaction travels with the request; the secret does not.
 */

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const RATE_LIMIT_WINDOW_MS = 60_000
const RATE_LIMIT_MAX = 5

const TOKEN_PROGRAM = 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA'
const TOKEN_2022_PROGRAM = 'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb'
const ATA_PROGRAM = 'ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL'
const COMPUTE_BUDGET_PROGRAM = 'ComputeBudget111111111111111111111111111111'

/** SPL Token instruction discriminators. */
const IX_TRANSFER_CHECKED = 12
const IX_CLOSE_ACCOUNT = 9

/**
 * In-memory rate limit. Adequate for a single instance; a multi-instance
 * deployment needs a shared store, which is noted in .env.example.
 */
const hits = new Map<string, number[]>()

/** Same-wallet batch claims in flight on this instance. Cross-instance races remain possible. */
const batchInflight = new Set<string>()

function rateLimited(key: string): boolean {
  const now = Date.now()
  const recent = (hits.get(key) ?? []).filter((t) => now - t < RATE_LIMIT_WINDOW_MS)
  recent.push(now)
  hits.set(key, recent)

  if (hits.size > 10_000) {
    for (const [k, v] of hits) if (v.every((t) => now - t >= RATE_LIMIT_WINDOW_MS)) hits.delete(k)
  }
  return recent.length > RATE_LIMIT_MAX
}

function fail(status: number, error: string) {
  return NextResponse.json({ ok: false, error }, { status })
}

function readRelayer(): Keypair | null {
  const raw = process.env.RELAYER_PRIVATE_KEY?.trim()
  if (!raw) return null
  try {
    const bytes = bs58.decode(raw)
    if (bytes.length === 64) return Keypair.fromSecretKey(bytes)
    if (bytes.length === 32) return Keypair.fromSeed(bytes)
    return null
  } catch {
    return null
  }
}

/** The claim page needs the fee payer's address to build the transaction. */
export async function GET() {
  const relayer = readRelayer()
  if (!relayer) return fail(503, 'The relayer is not configured, so gasless claims are unavailable.')
  return NextResponse.json({ ok: true, relayer: relayer.publicKey.toBase58() })
}

export async function POST(request: Request) {
  const relayer = readRelayer()
  if (!relayer) return fail(503, 'The relayer is not configured, so gasless claims are unavailable.')

  const ip =
    request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ??
    request.headers.get('x-real-ip') ??
    'unknown'
  if (rateLimited(ip)) {
    return fail(429, 'Too many claim attempts. Wait a minute and try again.')
  }

  let body: { tx?: string; recipient?: string; batchGifts?: string[] }
  try {
    body = (await request.json()) as typeof body
  } catch {
    return fail(400, 'Malformed request.')
  }
  if (!body.tx || typeof body.tx !== 'string' || body.tx.length > 8_192) {
    return fail(400, 'Malformed request.')
  }

  let tx: Transaction
  try {
    tx = Transaction.from(Buffer.from(body.tx, 'base64'))
  } catch {
    return fail(400, 'That is not a valid transaction.')
  }

  const rejection = inspect(tx, relayer.publicKey)
  if (rejection) return fail(400, rejection)

  // The gift key must already have signed; the chain would reject it anyway,
  // but failing here is free and failing there costs our fee.
  if (!tx.verifySignatures(false)) {
    return fail(400, 'The claim could not be verified. Open the original link again.')
  }

  let batchLock: string | null = null
  if (body.batchGifts) {
    const batchCheck = await enforceBatchClaim(tx, body.recipient, body.batchGifts)
    if (batchCheck.error) return fail(batchCheck.status, batchCheck.error)
    batchLock = batchCheck.lock
    if (batchLock) {
      if (batchInflight.has(batchLock)) {
        return fail(429, 'This wallet already has a claim in progress for that giveaway.')
      }
      batchInflight.add(batchLock)
    }
  }

  tx.partialSign(relayer)

  try {
    const raw = tx.serialize()
    const signature = await withConnection((conn) => conn.sendRawTransaction(raw, { maxRetries: 3 }))
    try {
      await getConnection().confirmTransaction(
        {
          signature,
          blockhash: tx.recentBlockhash!,
          lastValidBlockHeight: tx.lastValidBlockHeight ?? (await getConnection().getBlockHeight()) + 150,
        },
        'confirmed',
      )
    } catch {
      // Submitted but confirmation timed out; the signature is still the truth.
    }
    return NextResponse.json({ ok: true, signature })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'unknown'
    if (/insufficient/i.test(message)) {
      return fail(503, 'The relayer is out of fee funds. Please report this.')
    }
    return fail(502, 'The claim transaction could not be submitted. Try again shortly.')
  } finally {
    if (batchLock) batchInflight.delete(batchLock)
  }
}

/**
 * A giveaway is one link and N gift accounts. The relayer still never sees the
 * master seed; the client names the gift addresses. One wallet may take one
 * share. Refreshing the page does not create a second claim.
 */
async function enforceBatchClaim(
  tx: Transaction,
  recipientRaw: string | undefined,
  batchGifts: string[],
): Promise<{ error: string; status: number; lock: string | null } | { error: null; status: 200; lock: string | null }> {
  if (!recipientRaw || typeof recipientRaw !== 'string') {
    return { error: 'Malformed request.', status: 400, lock: null }
  }
  if (!Array.isArray(batchGifts) || batchGifts.length < 2 || batchGifts.length > 50) {
    return { error: 'Malformed request.', status: 400, lock: null }
  }

  let recipient: PublicKey
  let gifts: PublicKey[]
  try {
    recipient = new PublicKey(recipientRaw)
    gifts = batchGifts.map((gift) => new PublicKey(gift))
  } catch {
    return { error: 'Malformed request.', status: 400, lock: null }
  }

  const unique = new Set(gifts.map((gift) => gift.toBase58()))
  if (unique.size !== gifts.length) {
    return { error: 'Malformed request.', status: 400, lock: null }
  }

  const claim = readClaimAccounts(tx)
  if (!claim) return { error: 'Unexpected transaction shape.', status: 400, lock: null }
  if (!unique.has(claim.giftOwner.toBase58())) {
    return { error: 'That share is not part of this giveaway.', status: 400, lock: null }
  }

  const expectedAta = getAssociatedTokenAddressSync(claim.mint, recipient, false, claim.tokenProgram)
  if (!claim.destination.equals(expectedAta)) {
    return { error: 'The claim could not be verified. Open the original link again.', status: 400, lock: null }
  }

  try {
    const already = await withConnection((conn) =>
      walletClaimedFromBatch(conn, gifts, recipient, claim.mint.toBase58()),
    )
    if (already) {
      return { error: 'This wallet already claimed a share from this giveaway.', status: 409, lock: null }
    }
  } catch {
    return { error: 'Could not check this giveaway right now. Try again shortly.', status: 502, lock: null }
  }

  return { error: null, status: 200, lock: `${recipient.toBase58()}:${gifts.map((g) => g.toBase58()).sort().join(',')}` }
}

function readClaimAccounts(tx: Transaction): {
  giftOwner: PublicKey
  destination: PublicKey
  mint: PublicKey
  tokenProgram: PublicKey
} | null {
  let giftOwner: PublicKey | null = null
  let destination: PublicKey | null = null
  let mint: PublicKey | null = null
  let tokenProgram: PublicKey | null = null

  for (const ix of tx.instructions) {
    const program = ix.programId.toBase58()
    if (program !== TOKEN_PROGRAM && program !== TOKEN_2022_PROGRAM) continue
    const kind = ix.data[0]
    if (kind === IX_TRANSFER_CHECKED) {
      mint = ix.keys[1]?.pubkey ?? null
      destination = ix.keys[2]?.pubkey ?? null
      tokenProgram = ix.programId
    }
    if (kind === IX_CLOSE_ACCOUNT) {
      giftOwner = ix.keys[2]?.pubkey ?? null
    }
  }

  if (!giftOwner || !destination || !mint || !tokenProgram) return null
  return { giftOwner, destination, mint, tokenProgram }
}

/**
 * The whitelist. A transaction we sign may contain only:
 *   - compute budget settings,
 *   - at most one "create associated token account (idempotent)" where we fund the rent,
 *   - SPL transferChecked instructions that do not involve our key at all,
 *   - SPL closeAccount instructions whose rent comes back to us and whose
 *     authority is not us.
 * Anything else, including any System Program transfer, is refused: our
 * signature covers the whole transaction, so an unchecked instruction would be
 * an instruction anyone could use to spend from the relayer.
 */
function inspect(tx: Transaction, relayer: PublicKey): string | null {
  if (!tx.feePayer?.equals(relayer)) return 'The fee payer is not the relayer.'
  if (tx.instructions.length === 0 || tx.instructions.length > 6) {
    return 'Unexpected transaction shape.'
  }

  let ataCreates = 0
  for (const ix of tx.instructions) {
    const program = ix.programId.toBase58()

    if (program === COMPUTE_BUDGET_PROGRAM) continue

    if (program === ATA_PROGRAM) {
      // Create (no data / [0]) or CreateIdempotent ([1]); we pay rent as accounts[0].
      const kind = ix.data.length === 0 ? 0 : ix.data[0]
      if (kind !== 0 && kind !== 1) return 'Unsupported account instruction.'
      if (++ataCreates > 1) return 'Too many account creations.'
      continue
    }

    if (program === TOKEN_PROGRAM || program === TOKEN_2022_PROGRAM) {
      const kind = ix.data[0]
      if (kind === IX_TRANSFER_CHECKED) {
        if (ix.keys.some((k) => k.pubkey.equals(relayer))) {
          return 'The relayer cannot be part of a transfer.'
        }
        continue
      }
      if (kind === IX_CLOSE_ACCOUNT) {
        const destination = ix.keys[1]?.pubkey
        const owner = ix.keys[2]?.pubkey
        if (!destination?.equals(relayer)) return 'Closed account rent must return to the relayer.'
        if (owner?.equals(relayer)) return 'The relayer cannot be a close authority.'
        continue
      }
      return 'Unsupported token instruction.'
    }

    return 'Unsupported program in transaction.'
  }
  return null
}
