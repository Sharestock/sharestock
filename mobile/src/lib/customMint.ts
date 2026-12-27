import { PublicKey, type Connection } from '@solana/web3.js'
import {
  TOKEN_2022_PROGRAM,
  TOKEN_PROGRAM,
  WSOL_MINT,
  findStockByMint,
  type Stock,
} from './config'

export type MintLookup = { ok: true; stock: Stock } | { ok: false; reason: string }

type ParsedMint = {
  decimals?: number
  freezeAuthority?: string | null
  isInitialized?: boolean
  extensions?: { extension?: string }[]
}

/**
 * Resolve a pasted mint into something the send page can quote and swap.
 *
 * Listed tokens are returned as-is. Anything else must be a real mint, have no
 * freeze authority, and have no Token-2022 transfer fee. The live Jupiter quote
 * on the send page is what decides whether the route is deep enough.
 */
export async function resolveMint(connection: Connection, mintAddress: string): Promise<MintLookup> {
  const trimmed = mintAddress.trim()
  let mint: PublicKey
  try {
    mint = new PublicKey(trimmed)
  } catch {
    return { ok: false, reason: 'That is not a Solana mint address.' }
  }

  if (mint.toBase58() === WSOL_MINT) {
    return { ok: false, reason: 'Wrapped SOL cannot be sent as a gift.' }
  }

  const listed = findStockByMint(mint.toBase58())
  if (listed) return { ok: true, stock: listed }

  const account = await connection.getParsedAccountInfo(mint, 'confirmed')
  const value = account.value
  if (!value) return { ok: false, reason: 'No token exists at that address.' }

  const program = value.owner.toBase58()
  if (program !== TOKEN_PROGRAM && program !== TOKEN_2022_PROGRAM) {
    return { ok: false, reason: 'That address is not a token mint.' }
  }

  const parsed = value.data
  if (typeof parsed !== 'object' || parsed === null || !('parsed' in parsed)) {
    return { ok: false, reason: 'That mint could not be read.' }
  }

  const info = (parsed as { parsed?: { type?: string; info?: ParsedMint } }).parsed
  if (info?.type !== 'mint' || !info.info || info.info.isInitialized === false) {
    return { ok: false, reason: 'That address is not a token mint.' }
  }

  if (info.info.freezeAuthority) {
    return {
      ok: false,
      reason: 'That token has a freeze authority, so a gift of it could be frozen before it is claimed.',
    }
  }

  if (info.info.extensions?.some((extension) => extension.extension === 'transferFeeConfig')) {
    return { ok: false, reason: 'Tokens with a transfer fee cannot be sent as a gift.' }
  }

  const decimals = info.info.decimals
  if (typeof decimals !== 'number' || decimals < 0 || decimals > 18) {
    return { ok: false, reason: 'That mint has decimals we cannot send.' }
  }

  const meta = await lookupTokenMeta(mint.toBase58())
  const ticker = (meta?.symbol ?? mint.toBase58().slice(0, 4)).toUpperCase()
  const name = meta?.name ?? 'Custom token'

  return {
    ok: true,
    stock: {
      symbol: ticker,
      name,
      ticker,
      mint: mint.toBase58(),
      decimals,
      kind: 'meme',
      tokenProgram: program,
    },
  }
}

async function lookupTokenMeta(mint: string): Promise<{ symbol?: string; name?: string } | null> {
  try {
    const res = await fetch(`https://lite-api.jup.ag/tokens/v2/search?query=${mint}`, {
      headers: { accept: 'application/json' },
    })
    if (!res.ok) return null
    const rows = (await res.json()) as { id?: string; symbol?: string; name?: string }[]
    const match = rows.find((row) => row.id === mint)
    if (!match) return null
    return { symbol: match.symbol, name: match.name }
  } catch {
    return null
  }
}
