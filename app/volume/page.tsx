import type { Metadata } from 'next'
import { VolumeClient } from './VolumeClient'

export const metadata: Metadata = {
  title: 'Volume',
  description: 'Public claims on Sharestock, with the wallet that took each gift and the transaction that moved it.',
}

export default function VolumePage() {
  return (
    <div className="mx-auto w-full max-w-[760px] px-5 pb-24 pt-14 sm:pt-20">
      <header className="mb-10 text-center">
        <p className="font-mono text-12 uppercase tracking-[0.14em] text-dim">The public book</p>
        <h1 className="mt-3 text-30 font-normal sm:text-44">Volume</h1>
        <p className="mx-auto mt-4 max-w-[46ch] text-15 text-dim">
          Every public claim, who took it, and the transaction that moved it. Private gifts stay off this page.
        </p>
      </header>
      <VolumeClient />
    </div>
  )
}
