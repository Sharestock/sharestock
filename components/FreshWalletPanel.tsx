'use client'

import { useEffect, useState } from 'react'
import { createFreshWallet } from '@/lib/freshWallet'
import { Button } from '@/components/ui'

/**
 * Creates a wallet in this browser and shows the seed phrase once.
 * The phrase is never stored. Claiming stays locked until it has been copied.
 */
export function FreshWalletPanel({
  onReady,
  onCancel,
}: {
  onReady: (address: string) => void
  onCancel: () => void
}) {
  const [wallet] = useState(() => createFreshWallet())
  const [copied, setCopied] = useState(false)
  const [copyError, setCopyError] = useState<string | null>(null)
  const [leaveWarning, setLeaveWarning] = useState(false)

  useEffect(() => {
    const warn = (event: BeforeUnloadEvent) => {
      if (copied) return
      event.preventDefault()
      event.returnValue = ''
    }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [copied])

  async function copyPhrase() {
    try {
      await navigator.clipboard.writeText(wallet.mnemonic)
      setCopied(true)
      setCopyError(null)
      setLeaveWarning(false)
    } catch {
      setCopyError('Could not copy. Select the words and copy them yourself.')
    }
  }

  function confirmSaved() {
    if (!copied) {
      setLeaveWarning(true)
      return
    }
    onReady(wallet.address)
  }

  function cancel() {
    onCancel()
  }

  const words = wallet.mnemonic.split(' ')

  return (
    <div className="space-y-4">
      <p className="rounded-input border border-negative/40 bg-negative/10 px-4 py-3 text-13 text-negative">
        <strong>Important.</strong> Save these 12 words now. The prize is sent to this new wallet, and
        this page will not show the words again. Without them, the wallet cannot be opened.
      </p>

      <ol className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {words.map((word, index) => (
          <li
            key={`${index}-${word}`}
            className="rounded-input border border-line bg-raised px-3 py-2 text-13"
          >
            <span className="mr-2 text-dim">{index + 1}</span>
            {word}
          </li>
        ))}
      </ol>

      <Button size="lg" variant="secondary" className="w-full" onClick={() => void copyPhrase()}>
        {copied ? 'Seed phrase copied' : 'Copy seed phrase'}
      </Button>

      {copyError && (
        <div className="space-y-2">
          <p className="text-13 text-negative">{copyError}</p>
          <button
            type="button"
            onClick={() => {
              setCopied(true)
              setLeaveWarning(false)
            }}
            className="rounded-input text-13 text-dim underline underline-offset-4 transition-colors duration-150 hover:text-text"
          >
            I copied the words myself
          </button>
        </div>
      )}

      {leaveWarning && (
        <p className="rounded-input border border-negative/40 bg-negative/10 px-4 py-3 text-13 text-negative">
          <strong>Important.</strong> Copy the seed phrase before you continue. This page will not keep
          it. Without those words, nobody can open this wallet again.
        </p>
      )}

      <Button size="lg" className="w-full" onClick={confirmSaved} disabled={!copied}>
        I saved the seed phrase
      </Button>
      <button
        type="button"
        onClick={cancel}
        className="rounded-input text-13 text-dim underline underline-offset-4 transition-colors duration-150 hover:text-text"
      >
        Use my own wallet instead
      </button>
    </div>
  )
}
