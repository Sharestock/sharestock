import { Keypair } from '@solana/web3.js'
import bs58 from 'bs58'
import * as Crypto from 'expo-crypto'

/**
 * The claim key: the mechanism the whole product rests on.
 *
 * Creating a gift generates a fresh random keypair. The gift's tokens are
 * held by that keypair's token account onchain. The **seed** of the keypair is
 * placed in the URL fragment, after the `#`.
 *
 * Browsers never send a URL fragment to a server. The key that unlocks a gift
 * therefore never touches our backend, and the relayer genuinely cannot claim
 * anyone's gift. The unavoidable corollary, which the UI states plainly: whoever
 * holds the link can claim the gift. The link is the money.
 *
 * A giveaway uses one master seed. Each share's keypair is derived from that
 * seed and the share index, so one link can unlock every share without putting
 * N secrets in the URL. The seed must never be logged, stored, or put in any
 * request body, query string, or analytics event.
 */

export type ClaimKey = {
  keypair: Keypair
  /** Base58 of the 32-byte seed; what goes into the link. */
  secret: string
}

export type ClaimFragment =
  | { kind: 'single'; secret: string }
  | { kind: 'batch'; secret: string; count: number }

export function generateClaimKey(): ClaimKey {
  const seed = new Uint8Array(32)
  crypto.getRandomValues(seed)
  return { keypair: Keypair.fromSeed(seed), secret: bs58.encode(seed) }
}

/** Rebuild the keypair from the secret carried in a link. */
export function keypairFromSecret(secret: string): Keypair | null {
  try {
    const bytes = bs58.decode(secret)
    if (bytes.length === 32) return Keypair.fromSeed(bytes)
    if (bytes.length === 64) return Keypair.fromSecretKey(bytes)
    return null
  } catch {
    return null
  }
}

const BATCH_DOMAIN = new TextEncoder().encode('sharestock-batch-v1')

async function sha256(bytes: Uint8Array): Promise<Uint8Array> {
  const copy = new Uint8Array(bytes.byteLength)
  copy.set(bytes)
  const digest = await Crypto.digest(Crypto.CryptoDigestAlgorithm.SHA256, copy)
  return new Uint8Array(digest)
}

/**
 * Derive the N gift keypairs for a giveaway from one master seed.
 * Index is little-endian so web and the app produce the same keys.
 */
export async function deriveBatchKeys(masterSecret: string, count: number): Promise<ClaimKey[]> {
  const master = bs58.decode(masterSecret)
  if (master.length !== 32) throw new Error('That giveaway link could not be unlocked.')
  if (!Number.isInteger(count) || count < 2 || count > 50) {
    throw new Error('That giveaway link could not be unlocked.')
  }

  const keys: ClaimKey[] = []
  for (let index = 0; index < count; index++) {
    const payload = new Uint8Array(master.length + 4 + BATCH_DOMAIN.length)
    payload.set(master, 0)
    payload[master.length] = index & 0xff
    payload[master.length + 1] = (index >> 8) & 0xff
    payload[master.length + 2] = (index >> 16) & 0xff
    payload[master.length + 3] = (index >> 24) & 0xff
    payload.set(BATCH_DOMAIN, master.length + 4)
    const seed = await sha256(payload)
    keys.push({ keypair: Keypair.fromSeed(seed), secret: bs58.encode(seed) })
  }
  return keys
}

// ─────────────────────────────────────────────
//                  The link
// ─────────────────────────────────────────────

/** `s1` marks a single Solana gift; `b1` marks a giveaway split across shares. */
const FRAGMENT_VERSION = 's1'
const BATCH_FRAGMENT_VERSION = 'b1'

const SECRET_RE = /^[1-9A-HJ-NP-Za-km-z]{40,90}$/

/** Build the shareable claim link. The secret lives only after the `#`. */
export function buildClaimLink(baseUrl: string, secret: string): string {
  return `${baseUrl}/claim#${FRAGMENT_VERSION}:${secret}`
}

/** One giveaway link. The master seed unlocks every share; the count is public. */
export function buildBatchClaimLink(baseUrl: string, masterSecret: string, count: number): string {
  return `${baseUrl}/claim#${BATCH_FRAGMENT_VERSION}:${masterSecret}:${count}`
}

/**
 * Read the claim secret out of the current URL fragment.
 *
 * Returns null rather than throwing, because a malformed fragment is a normal
 * thing for a user to arrive with, not an exceptional condition.
 */
export function readClaimFragment(hash: string): ClaimFragment | null {
  const compact = hash.replace(/[\s\u200b\u200c\u200d\ufeff]+/g, '')
  const raw = compact.startsWith('#') ? compact.slice(1) : compact
  if (!raw) return null

  if (raw.startsWith(`${BATCH_FRAGMENT_VERSION}:`)) {
    const body = raw.slice(BATCH_FRAGMENT_VERSION.length + 1)
    const split = body.lastIndexOf(':')
    if (split <= 0) return null
    const secret = body.slice(0, split)
    const count = Number.parseInt(body.slice(split + 1), 10)
    if (!SECRET_RE.test(secret) || !Number.isInteger(count) || count < 2 || count > 50) return null
    return { kind: 'batch', secret, count }
  }

  const body = raw.startsWith(`${FRAGMENT_VERSION}:`) ? raw.slice(FRAGMENT_VERSION.length + 1) : raw
  if (!SECRET_RE.test(body)) return null
  return { kind: 'single', secret: body }
}

/** Single-gift helper kept for callers that only understand the old link. */
export function readClaimSecretFromFragment(hash: string): string | null {
  const parsed = readClaimFragment(hash)
  return parsed?.kind === 'single' ? parsed.secret : null
}
