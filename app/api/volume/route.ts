import { NextResponse } from 'next/server'
import { PublicKey } from '@solana/web3.js'
import { withConnection } from '@/lib/chain'
import { loadVolumeIndex } from '@/lib/volumeIndex'
import { verifyVolumeProof } from '@/lib/volumeProof'
import { readRegistry, writeRegistry, type VolumeRecord } from '@/lib/volumeRegistry'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 60

const MAX_GIFTS = 50

export async function GET() {
  try {
    const index = await loadVolumeIndex()
    return NextResponse.json({ ok: true, ...index })
  } catch {
    return NextResponse.json({ ok: false, error: 'Could not read claims right now.' }, { status: 502 })
  }
}

export async function POST(request: Request) {
  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ ok: false, error: 'Malformed request.' }, { status: 400 })
  }

  const parsed = parseBody(body)
  if (!parsed) return NextResponse.json({ ok: false, error: 'Malformed request.' }, { status: 400 })

  try {
    const signed = parsed.gifts.every((gift, index) =>
      verifyVolumeProof(gift, parsed.mint, parsed.private, parsed.proofs[index] ?? ''),
    )
    if (!signed) {
      return NextResponse.json({ ok: false, error: 'Those gifts could not be verified.' }, { status: 400 })
    }

    const verified = await giftsAppearInTransactions(parsed.gifts, parsed.signatures)
    if (!verified) {
      return NextResponse.json({ ok: false, error: 'Those gifts could not be verified.' }, { status: 400 })
    }

    const records = await readRegistry()
    const next: VolumeRecord = {
      gifts: parsed.gifts,
      mint: parsed.mint,
      private: parsed.private,
      signatures: parsed.signatures,
      createdAt: Date.now(),
    }
    const withoutSame = records.filter(
      (record) => !record.gifts.some((gift) => parsed.gifts.includes(gift)),
    )
    await writeRegistry([next, ...withoutSame])
    return NextResponse.json({ ok: true })
  } catch {
    return NextResponse.json({ ok: false, error: 'Could not save this gift.' }, { status: 502 })
  }
}

function parseBody(body: unknown): {
  gifts: string[]
  mint: string
  private: boolean
  signatures: string[]
  proofs: string[]
} | null {
  if (!body || typeof body !== 'object') return null
  const value = body as Record<string, unknown>
  if ('secret' in value || 'link' in value || 'fragment' in value) return null
  if (!Array.isArray(value.gifts) || value.gifts.length < 1 || value.gifts.length > MAX_GIFTS) return null
  if (!Array.isArray(value.signatures) || value.signatures.length < 1 || value.signatures.length > 20) return null
  if (!Array.isArray(value.proofs) || value.proofs.length !== value.gifts.length) return null
  if (typeof value.mint !== 'string' || typeof value.private !== 'boolean') return null

  const gifts: string[] = []
  for (const gift of value.gifts) {
    if (typeof gift !== 'string' || gift.includes('#') || gift.includes('s1:') || gift.includes('b1:')) return null
    try {
      gifts.push(new PublicKey(gift).toBase58())
    } catch {
      return null
    }
  }

  const signatures: string[] = []
  for (const signature of value.signatures) {
    if (typeof signature !== 'string' || signature.length < 64 || signature.length > 128) return null
    signatures.push(signature)
  }

  const proofs: string[] = []
  for (const proof of value.proofs) {
    if (typeof proof !== 'string' || proof.length < 64 || proof.length > 128) return null
    proofs.push(proof)
  }

  try {
    const uniqueGifts = [...new Set(gifts)]
    if (uniqueGifts.length !== gifts.length) return null
    return {
      gifts: uniqueGifts,
      mint: new PublicKey(value.mint).toBase58(),
      private: value.private,
      signatures: [...new Set(signatures)],
      proofs,
    }
  } catch {
    return null
  }
}

async function giftsAppearInTransactions(gifts: string[], signatures: string[]): Promise<boolean> {
  const seen = new Set<string>()
  for (const signature of signatures) {
    const tx = await withConnection((conn) =>
      conn.getParsedTransaction(signature, { maxSupportedTransactionVersion: 0 }),
    )
    if (!tx || tx.meta?.err) continue
    for (const key of tx.transaction.message.accountKeys) {
      seen.add(key.pubkey.toBase58())
    }
  }
  return gifts.every((gift) => seen.has(gift))
}
