import { Connection } from '@solana/web3.js'
import { RPC_URLS } from './config'

/**
 * Connection handling. One Connection per RPC URL, created lazily and reused.
 *
 * In the browser we only talk to `/api/rpc`, which forwards to Helius from the
 * server. Direct calls to public Solana RPCs fail CORS or hang, which is what
 * made the claim page spin forever.
 */

const connections = new Map<string, Connection>()

const RPC_TIMEOUT_MS = 12_000
function browserRpc(): string {
  return `${window.location.origin}/api/rpc`
}

function endpoints(): readonly string[] {
  return typeof window === 'undefined' ? RPC_URLS : [browserRpc()]
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('RPC timed out')), ms)
    promise.then(
      (value) => {
        clearTimeout(timer)
        resolve(value)
      },
      (error) => {
        clearTimeout(timer)
        reject(error)
      },
    )
  })
}

export function getConnection(url: string = endpoints()[0]): Connection {
  let conn = connections.get(url)
  if (!conn) {
    conn = new Connection(url, {
      commitment: 'confirmed',
      disableRetryOnRateLimit: true,
    })
    connections.set(url, conn)
  }
  return conn
}

export async function withConnection<T>(call: (conn: Connection) => Promise<T>): Promise<T> {
  let lastError: unknown
  for (const url of endpoints()) {
    try {
      return await withTimeout(call(getConnection(url)), RPC_TIMEOUT_MS)
    } catch (error) {
      lastError = error
    }
  }
  throw lastError
}

/** Submit a transaction the wallet has already signed. */
export function sendRaw(raw: Uint8Array): Promise<string> {
  return withConnection((conn) => conn.sendRawTransaction(raw, { maxRetries: 3 }))
}

/**
 * Wait until `signature` is confirmed. Public RPCs often report "block height
 * exceeded" for a transaction that actually landed, so expiry is treated as
 * "look it up again", not as failure.
 */
export async function confirmSignature(
  signature: string,
  lastValidBlockHeight: number,
): Promise<void> {
  const started = Date.now()
  const timeoutMs = 90_000
  const graceBlocks = 32

  while (Date.now() - started < timeoutMs) {
    let height = 0
    for (const url of endpoints()) {
      const conn = getConnection(url)
      try {
        const status = await conn.getSignatureStatus(signature, { searchTransactionHistory: true })
        const value = status.value
        if (value?.err) throw new Error('The transaction landed but failed on chain.')
        if (value?.confirmationStatus === 'confirmed' || value?.confirmationStatus === 'finalized') {
          return
        }
        height = Math.max(height, await conn.getBlockHeight('confirmed'))
      } catch (error) {
        if (error instanceof Error && /landed but failed/.test(error.message)) throw error
      }
    }

    if (height > lastValidBlockHeight + graceBlocks) {
      const landed = await findLanded(signature)
      if (landed === 'ok') return
      if (landed === 'failed') throw new Error('The transaction landed but failed on chain.')
      throw new Error('The network took too long to confirm. Try sending again.')
    }

    await new Promise((resolve) => setTimeout(resolve, 400))
  }

  const landed = await findLanded(signature)
  if (landed === 'ok') return
  if (landed === 'failed') throw new Error('The transaction landed but failed on chain.')
  throw new Error('The network took too long to confirm. Try sending again.')
}

async function findLanded(signature: string): Promise<'ok' | 'failed' | 'missing'> {
  for (const url of endpoints()) {
    try {
      const tx = await getConnection(url).getTransaction(signature, {
        commitment: 'confirmed',
        maxSupportedTransactionVersion: 0,
      })
      if (!tx) continue
      return tx.meta?.err ? 'failed' : 'ok'
    } catch {
      // The next RPC may have seen it.
    }
  }
  return 'missing'
}
