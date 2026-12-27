/**
 * Sharestock palette — linen canvas, graphite actions, lime only as status.
 */
export const colors = {
  bg: "#edede8",
  bgWash: "#e4e4de",
  card: "#ffffff",
  text: "#292929",
  secondary: "#6f6f6e",
  faint: "#8a8a88",
  border: "#d0d0c8",
  hairline: "#dbdbd2",
  accent: "#141414",
  accentSoft: "#dbdbd2",
  accentDeep: "#292929",
  danger: "#8a3b32",
  dangerBg: "#f3e6e3",
  success: "#4cc02b",
  successBg: "#e5f3df",
  pillBg: "#141414",
  pillText: "#ffffff",
} as const;

export const radius = {
  card: 12,
  pill: 200,
  input: 6,
} as const;

export function shortAddress(address: string): string {
  return `${address.slice(0, 4)}…${address.slice(-4)}`;
}

export function formatUsd(value: number, digits?: number): string {
  if (!Number.isFinite(value)) return "–";
  const places =
    digits ?? (value >= 1000 ? 0 : value >= 1 ? 2 : value >= 0.01 ? 4 : 8);
  return `$${value.toLocaleString("en-US", {
    minimumFractionDigits: value >= 1 ? Math.min(places, 2) : 0,
    maximumFractionDigits: places,
  })}`;
}
