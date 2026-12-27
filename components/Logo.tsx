import { brand } from '@/lib/brand'
import { MARK_FILL_RULE, MARK_PATHS, MARK_VIEWBOX } from '@/lib/mark.mjs'

/**
 * The mark inherits `currentColor`, so the green and monochrome variants are a
 * text colour rather than two drawings that can drift apart.
 */
export function LogoMark({ size = 24, className = '' }: { size?: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox={MARK_VIEWBOX}
      fill="currentColor"
      fillRule={MARK_FILL_RULE}
      className={className}
      role="img"
      aria-label={`${brand.name} logo`}
    >
      {MARK_PATHS.map((d) => (
        <path key={d} d={d} />
      ))}
    </svg>
  )
}

export function Wordmark({ className = '' }: { className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2 ${className}`}>
      <LogoMark size={22} className="-mt-px text-text" />
      <span className="text-15 font-medium tracking-[-0.01em]">{brand.wordmark}</span>
    </span>
  )
}
