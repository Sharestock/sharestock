'use client'

import { useEffect, useState } from 'react'
import { EXPLORER_URL } from '@/lib/config'
import { formatTokenAmount } from '@/lib/tokenInfo'
import { shortAddress } from '@/lib/wallet'
import { Card, Unavailable } from '@/components/ui'
import type { VolumeClaim, VolumeWaiting } from '@/lib/volumeTypes'

type VolumeResponse = {
  ok?: boolean
  claims?: VolumeClaim[]
  waiting?: VolumeWaiting[]
  error?: string
}

export function VolumeClient() {
  const [claims, setClaims] = useState<VolumeClaim[] | null>(null)
  const [waiting, setWaiting] = useState<VolumeWaiting[]>([])
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    void fetch('/api/volume')
      .then(async (response) => {
        const body = (await response.json()) as VolumeResponse
        if (cancelled) return
        if (!response.ok || !body.ok || !body.claims) {
          setError(body.error ?? 'Could not read claims right now.')
          return
        }
        setClaims(body.claims)
        setWaiting(body.waiting ?? [])
      })
      .catch(() => {
        if (!cancelled) setError('Could not read claims right now.')
      })
    return () => {
      cancelled = true
    }
  }, [])

  if (error) return <Unavailable reason={error} />
  if (!claims) return <p className="text-center text-13 text-dim">Reading claims from Solana.</p>

  return (
    <div className="space-y-4">
      <Card className="grid grid-cols-2 divide-x divide-line">
        <Stat label="Claims" value={String(claims.length)} />
        <Stat label="Waiting" value={String(waiting.length)} />
      </Card>

      <Card className="p-6">
        <p className="text-13 text-dim">
          The claim link itself is not listed. The key that unlocks a gift lives in that link, and
          anyone who has it can take the gift. Each row links to the public transaction instead.
        </p>
      </Card>

      {waiting.length > 0 && (
        <Card className="divide-y divide-line">
          <div className="px-6 py-4">
            <p className="font-medium">Waiting to be claimed</p>
          </div>
          {waiting.map((gift) => (
            <div key={gift.gift} className="flex flex-col gap-1 px-6 py-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-15">
                  {formatTokenAmount(BigInt(gift.amount), gift.decimals)} {gift.ticker}
                </p>
                <p className="text-13 text-dim">{gift.name}</p>
              </div>
              <a
                href={`${EXPLORER_URL}/account/${gift.gift}`}
                target="_blank"
                rel="noreferrer noopener"
                className="text-13 text-dim underline underline-offset-4 hover:text-text"
              >
                {shortAddress(gift.gift)}
              </a>
            </div>
          ))}
        </Card>
      )}

      <Card className="divide-y divide-line">
        <div className="px-6 py-4">
          <p className="font-medium">Claims</p>
        </div>
        {claims.length === 0 ? (
          <p className="px-6 py-4 text-13 text-dim">No public claims yet.</p>
        ) : (
          claims.map((claim) => (
            <div key={claim.signature} className="space-y-2 px-6 py-4">
              <div className="flex flex-col gap-1 sm:flex-row sm:items-baseline sm:justify-between">
                <p className="text-15">
                  {formatTokenAmount(BigInt(claim.amount), claim.decimals)} {claim.ticker}
                </p>
                <p className="text-13 text-dim">{claim.time ? formatTime(claim.time) : 'Time unknown'}</p>
              </div>
              <p className="text-13 text-dim">
                Claimed by{' '}
                <a
                  href={`${EXPLORER_URL}/account/${claim.claimer}`}
                  target="_blank"
                  rel="noreferrer noopener"
                  className="text-text underline underline-offset-4"
                >
                  {shortAddress(claim.claimer)}
                </a>
              </p>
              <div className="flex flex-wrap gap-x-4 gap-y-1 text-13">
                <a
                  href={`${EXPLORER_URL}/tx/${claim.signature}`}
                  target="_blank"
                  rel="noreferrer noopener"
                  className="underline underline-offset-4 hover:text-text"
                >
                  Claim transaction
                </a>
                <a
                  href={`${EXPLORER_URL}/account/${claim.gift}`}
                  target="_blank"
                  rel="noreferrer noopener"
                  className="text-dim underline underline-offset-4 hover:text-text"
                >
                  Gift {shortAddress(claim.gift)}
                </a>
              </div>
            </div>
          ))
        )}
      </Card>
    </div>
  )
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="px-6 py-5">
      <p className="text-12 font-medium uppercase tracking-[0.08em] text-dim">{label}</p>
      <p className="mt-2 text-30 font-normal">{value}</p>
    </div>
  )
}

function formatTime(seconds: number): string {
  return new Date(seconds * 1000).toLocaleString('en-GB', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  })
}
