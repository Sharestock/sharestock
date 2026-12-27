/**
 * Chain constants and the listed tokens.
 *
 * Every mint here was verified onchain and quoted live before being written
 * down. xStocks are Token-2022 mints with 8 decimals, issued by Backed Finance.
 * The memecoins below are classic SPL Token mints with no freeze authority,
 * and each one cleared a live $25 Jupiter quote under the price-impact ceiling.
 */

export const CHAIN_NAME = 'Solana'
export const NATIVE_SYMBOL = 'SOL'
export const EXPLORER_URL = 'https://solscan.io'

function rpcUrls(): string[] {
  const key = process.env.HELIUS_API_KEY?.trim()
  const urls: string[] = []
  // Server only. The browser talks to /api/rpc, so this key never ships to the page.
  if (key) urls.push(`https://mainnet.helius-rpc.com/?api-key=${key}`)
  urls.push('https://api.mainnet-beta.solana.com', 'https://solana.drpc.org')
  return urls
}

export const RPC_URLS = rpcUrls()

/** Wrapped SOL, the input side of every swap. */
export const WSOL_MINT = 'So11111111111111111111111111111111111111112'
export const SOL_DECIMALS = 9

/** Classic SPL Token, used by the listed memecoins. */
export const TOKEN_PROGRAM = 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA'
/** Token-2022, used by the listed xStocks. */
export const TOKEN_2022_PROGRAM = 'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb'

/** Jupiter's free tier endpoints. No key, generous limits, aggregates every DEX. */
export const JUPITER_QUOTE_URL = 'https://lite-api.jup.ag/swap/v1/quote'
export const JUPITER_SWAP_INSTRUCTIONS_URL = 'https://lite-api.jup.ag/swap/v1/swap-instructions'
export const JUPITER_PRICE_URL = 'https://lite-api.jup.ag/price/v3'

export type AssetKind = 'stock' | 'meme'

export type Stock = {
  symbol: string
  /** Display name. */
  name: string
  /** The ticker people actually say. */
  ticker: string
  mint: string
  decimals: number
  kind: AssetKind
  /** Token program that owns the mint. Send and claim must use this, not a guess. */
  tokenProgram: string
}

const STOCK_PROGRAM = TOKEN_2022_PROGRAM
const MEME_PROGRAM = TOKEN_PROGRAM

/**
 * A ticker is listed only with real Jupiter-routable liquidity on Solana.
 * Depth was measured before listing; the price-impact guard in quotes.ts
 * refuses any trade the current depth cannot absorb.
 */
export const STOCKS: readonly Stock[] = [
  {
    symbol: 'NVDAx',
    name: 'NVIDIA',
    ticker: 'NVDA',
    mint: 'Xsc9qvGR1efVDFGLrVsmkzv3qi45LTBjeUKSPmx9qEh',
    decimals: 8,
    kind: 'stock',
    tokenProgram: STOCK_PROGRAM,
  },
  {
    symbol: 'TSLAx',
    name: 'Tesla',
    ticker: 'TSLA',
    mint: 'XsDoVfqeBukxuZHWhdvWHBhgEHjGNst4MLodqsJHzoB',
    decimals: 8,
    kind: 'stock',
    tokenProgram: STOCK_PROGRAM,
  },
  {
    symbol: 'AAPLx',
    name: 'Apple',
    ticker: 'AAPL',
    mint: 'XsbEhLAtcf6HdfpFZ5xEMdqW8nfAvcsP5bdudRLJzJp',
    decimals: 8,
    kind: 'stock',
    tokenProgram: STOCK_PROGRAM,
  },
  {
    symbol: 'MSFTx',
    name: 'Microsoft',
    ticker: 'MSFT',
    mint: 'XspzcW1PRtgf6Wj92HCiZdjzKCyFekVD8P5Ueh3dRMX',
    decimals: 8,
    kind: 'stock',
    tokenProgram: STOCK_PROGRAM,
  },
  {
    symbol: 'GOOGLx',
    name: 'Alphabet',
    ticker: 'GOOGL',
    mint: 'XsCPL9dNWBMvFtTmwcCA5v3xWPSMEBCszbQdiLLq6aN',
    decimals: 8,
    kind: 'stock',
    tokenProgram: STOCK_PROGRAM,
  },
  {
    symbol: 'METAx',
    name: 'Meta Platforms',
    ticker: 'META',
    mint: 'Xsa62P5mvPszXL1krVUnU5ar38bBSVcWAB6fmPCo5Zu',
    decimals: 8,
    kind: 'stock',
    tokenProgram: STOCK_PROGRAM,
  },
  {
    symbol: 'SPYx',
    name: 'SPDR S&P 500 ETF',
    ticker: 'SPY',
    mint: 'XsoCS1TfEyfFhfvj8EtZ528L3CaKBDBRqRapnBbDF2W',
    decimals: 8,
    kind: 'stock',
    tokenProgram: STOCK_PROGRAM,
  },
  {
    symbol: 'QQQx',
    name: 'Invesco QQQ ETF',
    ticker: 'QQQ',
    mint: 'Xs8S1uUs1zvS2p7iwtsG3b6fkhpvmwz4GYU3gWAmWHZ',
    decimals: 8,
    kind: 'stock',
    tokenProgram: STOCK_PROGRAM,
  },
  {
    symbol: 'AMZNx',
    name: 'Amazon',
    ticker: 'AMZN',
    mint: 'Xs3eBt7uRfJX8QUs4suhyU8p2M6DoUDrJyWBa8LLZsg',
    decimals: 8,
    kind: 'stock',
    tokenProgram: STOCK_PROGRAM,
  },
  {
    symbol: 'NFLXx',
    name: 'Netflix',
    ticker: 'NFLX',
    mint: 'XsEH7wWfJJu2ZT3UCFeVfALnVA6CP5ur7Ee11KmzVpL',
    decimals: 8,
    kind: 'stock',
    tokenProgram: STOCK_PROGRAM,
  },
  {
    symbol: 'COINx',
    name: 'Coinbase',
    ticker: 'COIN',
    mint: 'Xs7ZdzSHLU9ftNJsii5fCeJhoRWSC32SQGzGQtePxNu',
    decimals: 8,
    kind: 'stock',
    tokenProgram: STOCK_PROGRAM,
  },
  {
    symbol: 'MSTRx',
    name: 'MicroStrategy',
    ticker: 'MSTR',
    mint: 'XsP7xzNPvEHS1m6qfanPUGjNmdnmsLKEoNAnHjdxxyZ',
    decimals: 8,
    kind: 'stock',
    tokenProgram: STOCK_PROGRAM,
  },
  {
    symbol: 'AMDx',
    name: 'AMD',
    ticker: 'AMD',
    mint: 'XsXcJ6GZ9kVnjqGsjBnktRcuwMBmvKWh8S93RefZ1rF',
    decimals: 8,
    kind: 'stock',
    tokenProgram: STOCK_PROGRAM,
  },
  {
    symbol: 'AVGOx',
    name: 'Broadcom',
    ticker: 'AVGO',
    mint: 'XsgSaSvNSqLTtFuyWPBhK9196Xb9Bbdyjj4fH3cPJGo',
    decimals: 8,
    kind: 'stock',
    tokenProgram: STOCK_PROGRAM,
  },
  {
    symbol: 'PLTRx',
    name: 'Palantir',
    ticker: 'PLTR',
    mint: 'XsoBhf2ufR8fTyNSjqfU71DYGaE6Z3SUGAidpzriAA4',
    decimals: 8,
    kind: 'stock',
    tokenProgram: STOCK_PROGRAM,
  },
  {
    symbol: 'HOODx',
    name: 'Robinhood',
    ticker: 'HOOD',
    mint: 'XsvNBAYkrDRNhA7wPHQfX3ZUXZyZLdnCQDfHZ56bzpg',
    decimals: 8,
    kind: 'stock',
    tokenProgram: STOCK_PROGRAM,
  },
  {
    symbol: 'CRCLx',
    name: 'Circle',
    ticker: 'CRCL',
    mint: 'XsueG8BtpquVJX9LVLLEGuViXUungE6WmK5YZ3p3bd1',
    decimals: 8,
    kind: 'stock',
    tokenProgram: STOCK_PROGRAM,
  },
  {
    symbol: 'INTCx',
    name: 'Intel',
    ticker: 'INTC',
    mint: 'XshPgPdXFRWB8tP1j82rebb2Q9rPgGX37RuqzohmArM',
    decimals: 8,
    kind: 'stock',
    tokenProgram: STOCK_PROGRAM,
  },
]

/** Liquid Solana memecoins. Classic SPL, no freeze authority, quoted live before listing. */
export const MEMES: readonly Stock[] = [
  {
    symbol: 'BONK',
    name: 'Bonk',
    ticker: 'BONK',
    mint: 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263',
    decimals: 5,
    kind: 'meme',
    tokenProgram: MEME_PROGRAM,
  },
  {
    symbol: 'WIF',
    name: 'dogwifhat',
    ticker: 'WIF',
    mint: 'EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm',
    decimals: 6,
    kind: 'meme',
    tokenProgram: MEME_PROGRAM,
  },
  {
    symbol: 'POPCAT',
    name: 'Popcat',
    ticker: 'POPCAT',
    mint: '7GCihgDB8fe6KNjn2MYtkzZcRjQy3t9GHdC8uHYmW2hr',
    decimals: 9,
    kind: 'meme',
    tokenProgram: MEME_PROGRAM,
  },
  {
    symbol: 'FARTCOIN',
    name: 'Fartcoin',
    ticker: 'FARTCOIN',
    mint: '9BB6NFEcjBCtnNLFko2FqVQBq8HHM13kCyYcdQbgpump',
    decimals: 6,
    kind: 'meme',
    tokenProgram: MEME_PROGRAM,
  },
  {
    symbol: 'TRUMP',
    name: 'Official Trump',
    ticker: 'TRUMP',
    mint: '6p6xgHyF7AeE6TZkSmFsko444wqoP15icUSqi2jfGiPN',
    decimals: 6,
    kind: 'meme',
    tokenProgram: MEME_PROGRAM,
  },
  {
    symbol: 'PENGU',
    name: 'Pudgy Penguins',
    ticker: 'PENGU',
    mint: '2zMMhcVQEXDtdE6vsFS7S7D5oUodfJHE8vd1gnBouauv',
    decimals: 6,
    kind: 'meme',
    tokenProgram: MEME_PROGRAM,
  },
  {
    symbol: 'PNUT',
    name: 'Peanut the Squirrel',
    ticker: 'PNUT',
    mint: '2qEHjDLDLbuBgRYvsxhc5D6uDWAivNFZGan56P1tpump',
    decimals: 6,
    kind: 'meme',
    tokenProgram: MEME_PROGRAM,
  },
  {
    symbol: 'MOODENG',
    name: 'Moo Deng',
    ticker: 'MOODENG',
    mint: 'ED5nyyWEzpPPiWimP8vYm7sD7TD3LAt3Q3gRTWHzPJBY',
    decimals: 6,
    kind: 'meme',
    tokenProgram: MEME_PROGRAM,
  },
]

export const ASSETS: readonly Stock[] = [...STOCKS, ...MEMES]

/** Accepts a token symbol or ticker. */
export function findStock(symbolOrTicker: string): Stock | undefined {
  const needle = symbolOrTicker.toLowerCase()
  return ASSETS.find((s) => s.symbol.toLowerCase() === needle || s.ticker.toLowerCase() === needle)
}

export function findStockByMint(mint: string): Stock | undefined {
  return ASSETS.find((s) => s.mint === mint)
}

// ─────────────────────────────────────────────
//                 Risk limits
// ─────────────────────────────────────────────

/**
 * A route is refused above this price impact. The point is not to protect against
 * ordinary slippage but to refuse a pool that has quietly become junk.
 */
export const MAX_PRICE_IMPACT_BPS = 300

/** Slippage tolerance passed to Jupiter when computing the swap's minOut. */
export const SLIPPAGE_BPS = 100

export const MIN_GIFT_USD = 1
export const MAX_GIFT_USD = 5_000

/** A giveaway link can split into this many shares. Each share is its own gift account. */
export const MAX_WINNERS = 50

// ─────────────────────────────────────────────
//                 Protocol fee
// ─────────────────────────────────────────────

/**
 * There is no contract to read the fee from on this chain: the fee is a plain
 * SOL transfer added to the send transaction, visible in the wallet's preview
 * before the sender signs anything.
 */
export const FEE_BPS = 100

function readFeeWallet(): string | null {
  const raw = process.env.NEXT_PUBLIC_FEE_WALLET?.trim()
  if (!raw || raw.length < 32 || raw.length > 44) return null
  return raw
}

/** Null disables fee collection entirely rather than sending it somewhere wrong. */
export const FEE_WALLET = readFeeWallet()
