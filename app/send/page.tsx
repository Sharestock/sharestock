import type { Metadata } from 'next'
import { SendClient } from './SendClient'
import { NATIVE_SYMBOL } from '@/lib/config'

export const metadata: Metadata = {
  title: 'Send a gift',
  description: `Buy a memecoin or a tokenized stock with ${NATIVE_SYMBOL} and send it to anyone as a single link.`,
}

export default function SendPage() {
  return (
    <div className="mx-auto w-full max-w-[520px] px-5 pb-24 pt-14 sm:pt-20">
      <header className="mb-10 text-center">
        <p className="font-mono text-12 uppercase tracking-[0.14em] text-dim">The gift shop</p>
        <h1 className="mt-3 text-30 font-normal sm:text-44">Send a gift</h1>
        <p className="mx-auto mt-4 max-w-[40ch] text-15 text-dim">
          Pick a memecoin or a stock, choose an amount, get a link back. Whoever opens it claims without paying gas.
        </p>
      </header>
      <SendClient />
    </div>
  )
}
