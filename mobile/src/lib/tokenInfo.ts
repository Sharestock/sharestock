/**
 * Amount formatting for SPL token balances. Decimals always travel with the
 * amount they describe, read from the token account itself, so an unlisted
 * mint still formats correctly.
 */

export function formatTokenAmount(amount: bigint, decimals: number): string {
  const value = Number(amount) / 10 ** decimals
  if (value === 0) return '0'
  if (value < 0.000001) return value.toExponential(2)
  const digits = value >= 100 ? 2 : value >= 1 ? 4 : 6
  return value.toLocaleString('en-US', { maximumFractionDigits: digits })
}
