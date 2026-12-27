import Link from 'next/link'
import type { ReactNode } from 'react'

/** Product surface: white panel on linen, hairline border, no shadow. */
export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <div className={`rounded-hero border border-line bg-surface ${className}`}>
      {children}
    </div>
  )
}

type ButtonProps = {
  children: ReactNode
  onClick?: () => void
  href?: string
  type?: 'button' | 'submit'
  variant?: 'primary' | 'secondary' | 'ghost'
  disabled?: boolean
  /** Announced to screen readers and shown as a tooltip when the button is disabled. */
  disabledReason?: string
  size?: 'md' | 'lg'
  className?: string
}

/**
 * Graphite is reserved for the primary action, and there is one of those per screen.
 */
const VARIANTS = {
  primary: 'bg-accent text-on-accent font-normal hover:bg-accent-hover',
  secondary: 'bg-raised text-text hover:bg-line',
  ghost: 'border border-text/70 text-text hover:bg-raised',
} as const

/**
 * A disabled action drops out of the graphite fill so it cannot be mistaken
 * for the one primary control on the screen.
 */
const DISABLED = 'disabled:cursor-not-allowed disabled:border disabled:border-line disabled:bg-surface disabled:text-dim disabled:hover:bg-surface'

const SIZES = {
  md: 'h-10 px-4 text-13',
  lg: 'h-12 px-5 text-15',
} as const

export function Button({
  children,
  onClick,
  href,
  type = 'button',
  variant = 'primary',
  disabled = false,
  disabledReason,
  size = 'md',
  className = '',
}: ButtonProps) {
  const base =
    `inline-flex items-center justify-center gap-2 rounded-button transition-colors duration-150 ` +
    `${SIZES[size]} ${VARIANTS[variant]} ${DISABLED} ${className}`

  if (href && !disabled) {
    return (
      <Link href={href} className={base}>
        {children}
      </Link>
    )
  }
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      title={disabled ? disabledReason : undefined}
      aria-describedby={undefined}
      className={base}
    >
      {children}
    </button>
  )
}

/**
 * Used wherever a value could not be determined. Showing this is always correct;
 * substituting a zero or a guess is not.
 */
export function Unavailable({ reason }: { reason: string }) {
  return (
    <p className="rounded-input border border-line bg-raised px-4 py-3 text-13 text-dim">{reason}</p>
  )
}

export function Warning({ children }: { children: ReactNode }) {
  return (
    <div className="space-y-1 rounded-input border border-line bg-raised px-4 py-3 text-13 text-dim [&_strong]:text-text">
      {children}
    </div>
  )
}

export function ErrorNote({ children }: { children: ReactNode }) {
  return (
    <p className="rounded-input border border-negative/40 bg-negative/10 px-4 py-3 text-13 text-negative">
      {children}
    </p>
  )
}

export function Label({ children }: { children: ReactNode }) {
  return (
    <span className="text-12 font-medium uppercase tracking-[0.08em] text-dim">{children}</span>
  )
}

/** Loading data has a shape, so it gets a skeleton. Spinners are for pending transactions only. */
export function Skeleton({ className = '' }: { className?: string }) {
  return <span aria-hidden className={`skeleton block ${className}`} />
}

export function Spinner({ className = '' }: { className?: string }) {
  return (
    <span
      aria-hidden
      className={`inline-block size-4 shrink-0 rounded-full border-2 border-on-accent/25 border-t-on-accent ${className}`}
      style={{ animation: 'spin 700ms linear infinite' }}
    />
  )
}

export function Tag({ children, tone = 'neutral' }: { children: ReactNode; tone?: 'neutral' | 'positive' }) {
  const tones = {
    neutral: 'border-line bg-raised text-dim',
    positive: 'border-line bg-raised text-text',
  } as const
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-1 text-12 font-medium ${tones[tone]}`}
    >
      {children}
    </span>
  )
}
