import { NextResponse } from 'next/server'
import { RPC_URLS } from '@/lib/config'

/**
 * Browser wallets cannot talk to most Solana RPCs because of CORS, and a
 * hanging public endpoint leaves the claim page spinning. The client posts
 * JSON-RPC here; we forward it to Helius and the fallbacks from the server.
 */

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const UPSTREAM_TIMEOUT_MS = 8_000

export async function POST(request: Request) {
  const body = await request.text()
  if (!body || body.length > 100_000) {
    return NextResponse.json({ jsonrpc: '2.0', error: { code: -32600, message: 'Invalid request' }, id: null }, { status: 400 })
  }

  let lastStatus = 502
  for (const url of RPC_URLS) {
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body,
        signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
      })
      if (!res.ok) {
        lastStatus = res.status
        continue
      }
      const data = await res.text()
      return new NextResponse(data, {
        status: 200,
        headers: { 'content-type': 'application/json' },
      })
    } catch {
      lastStatus = 502
    }
  }

  return NextResponse.json(
    { jsonrpc: '2.0', error: { code: -32603, message: 'All RPC endpoints failed' }, id: null },
    { status: lastStatus },
  )
}
