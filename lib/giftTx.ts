import {
  AddressLookupTableAccount,
  PublicKey,
  SystemProgram,
  Transaction,
  TransactionInstruction,
  TransactionMessage,
  VersionedTransaction,
  type Connection,
  type Keypair,
} from '@solana/web3.js'
import {
  createAssociatedTokenAccountIdempotentInstruction,
  createCloseAccountInstruction,
  createTransferCheckedInstruction,
  getAssociatedTokenAddressSync,
} from '@solana/spl-token'
import { JUPITER_SWAP_INSTRUCTIONS_URL, TOKEN_2022_PROGRAM, TOKEN_PROGRAM } from './config'
import type { JupiterQuote } from './quotes'

/**
 * Transaction building for both halves of a gift.
 *
 * There is no escrow program. A gift is a fresh keypair whose associated token
 * account holds the stock. Sending is one transaction: create the gift's token
 * account, swap SOL into the stock straight into it, pay the protocol fee.
 * Claiming is one transaction: move everything from the gift's account to the
 * receiver and close the empty account, with the relayer as fee payer so the
 * receiver pays nothing.
 */

export const TOKEN_PROGRAM_ID = new PublicKey(TOKEN_PROGRAM)
export const TOKEN_2022_PROGRAM_ID = new PublicKey(TOKEN_2022_PROGRAM)

export function giftTokenAccount(giftOwner: PublicKey, mint: PublicKey, tokenProgram: PublicKey): PublicKey {
  return getAssociatedTokenAddressSync(mint, giftOwner, true, tokenProgram)
}

/**
 * Classic SPL associated accounts are 165 bytes. A Token-2022 gift account adds
 * the account-type byte and the immutable-owner extension header.
 */
function giftAccountBytes(tokenProgram: PublicKey): number {
  return tokenProgram.equals(TOKEN_2022_PROGRAM_ID) ? 170 : 165
}

/**
 * Rent for one gift's token account, which the sender fronts. It comes back on
 * claim, to the relayer rather than to the sender, and that refund is what pays
 * for claims being gasless. Read from the chain rather than hardcoded, because
 * a wrong number here is a wrong number in the sender's cost breakdown.
 */
export function giftAccountRent(connection: Connection, tokenProgram: PublicKey): Promise<number> {
  return connection.getMinimumBalanceForRentExemption(giftAccountBytes(tokenProgram))
}

// ─────────────────────────────────────────────
//                    Send
// ─────────────────────────────────────────────

type JupiterInstruction = {
  programId: string
  accounts: { pubkey: string; isSigner: boolean; isWritable: boolean }[]
  data: string
}

type SwapInstructionsResponse = {
  computeBudgetInstructions?: JupiterInstruction[]
  setupInstructions?: JupiterInstruction[]
  swapInstruction: JupiterInstruction
  cleanupInstruction?: JupiterInstruction
  addressLookupTableAddresses?: string[]
  error?: string
}

function toInstruction(ix: JupiterInstruction): TransactionInstruction {
  return new TransactionInstruction({
    programId: new PublicKey(ix.programId),
    keys: ix.accounts.map((a) => ({
      pubkey: new PublicKey(a.pubkey),
      isSigner: a.isSigner,
      isWritable: a.isWritable,
    })),
    data: Buffer.from(ix.data, 'base64'),
  })
}

/**
 * One transaction, signed once by the sender's wallet:
 *   1. create the gift keypair's token account (sender pays the rent),
 *   2. Jupiter swap of SOL into the stock, delivered straight to that account,
 *   3. the protocol fee as a plain SOL transfer.
 */
export function buildSendTransaction(params: {
  connection: Connection
  sender: PublicKey
  giftOwner: PublicKey
  mint: PublicKey
  tokenProgram: PublicKey
  quote: JupiterQuote
  feeLamports: bigint
  feeWallet: PublicKey | null
}) {
  const { giftOwner, ...rest } = params
  return buildSwapTransaction({ ...rest, destinationOwner: giftOwner })
}

/**
 * The same swap, delivered to an account owned by `destinationOwner`.
 *
 * A single gift points this straight at the gift keypair, so the stock never
 * passes through the sender's wallet. A split points it at the sender, who then
 * hands out equal shares in `buildDistributionTransactions`: one swap for the
 * whole batch means one price, one slippage tolerance, and one protocol fee,
 * instead of paying the spread once per winner.
 */
export async function buildSwapTransaction(params: {
  connection: Connection
  sender: PublicKey
  destinationOwner: PublicKey
  mint: PublicKey
  tokenProgram: PublicKey
  quote: JupiterQuote
  feeLamports: bigint
  feeWallet: PublicKey | null
}): Promise<{
  transaction: VersionedTransaction
  blockhash: string
  lastValidBlockHeight: number
}> {
  const { connection, sender, destinationOwner, mint, tokenProgram, quote, feeLamports, feeWallet } = params
  const giftAta = giftTokenAccount(destinationOwner, mint, tokenProgram)

  const res = await fetch(JUPITER_SWAP_INSTRUCTIONS_URL, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      quoteResponse: quote,
      userPublicKey: sender.toBase58(),
      destinationTokenAccount: giftAta.toBase58(),
      wrapAndUnwrapSol: true,
      dynamicComputeUnitLimit: true,
      prioritizationFeeLamports: {
        priorityLevelWithMaxLamports: { priorityLevel: 'high', maxLamports: 2_000_000 },
      },
    }),
  })
  const body = (await res.json()) as SwapInstructionsResponse
  if (!res.ok || body.error || !body.swapInstruction) {
    throw new Error('Jupiter could not prepare the swap. Try again in a moment.')
  }

  const instructions: TransactionInstruction[] = [
    ...(body.computeBudgetInstructions ?? []).map(toInstruction),
    createAssociatedTokenAccountIdempotentInstruction(
      sender,
      giftAta,
      destinationOwner,
      mint,
      tokenProgram,
    ),
    ...(body.setupInstructions ?? []).map(toInstruction),
    toInstruction(body.swapInstruction),
    ...(body.cleanupInstruction ? [toInstruction(body.cleanupInstruction)] : []),
  ]

  if (feeWallet && feeLamports > 0n) {
    instructions.push(
      SystemProgram.transfer({ fromPubkey: sender, toPubkey: feeWallet, lamports: feeLamports }),
    )
  }

  const [lookupTables, { blockhash, lastValidBlockHeight }] = await Promise.all([
    loadLookupTables(connection, body.addressLookupTableAddresses ?? []),
    connection.getLatestBlockhash('confirmed'),
  ])

  const message = new TransactionMessage({
    payerKey: sender,
    recentBlockhash: blockhash,
    instructions,
  }).compileToV0Message(lookupTables)

  return {
    transaction: new VersionedTransaction(message),
    blockhash,
    lastValidBlockHeight,
  }
}

// ─────────────────────────────────────────────
//               Splitting a batch
// ─────────────────────────────────────────────

/**
 * How many gifts fit in one distribution transaction.
 *
 * Each gift costs two instructions and two addresses that cannot come from a
 * lookup table, because both the gift keypair and its token account are brand
 * new. That is roughly ninety bytes against the 1232-byte transaction limit, so
 * six leaves comfortable margin rather than failing at the last winner.
 */
export const GIFTS_PER_TRANSACTION = 6

/**
 * Hand equal shares from the sender's own account out to a batch of gifts.
 *
 * Every transaction here is independent and none of them can partially apply,
 * so a batch that dies halfway leaves the funded gifts already spendable and
 * the rest of the stock still in the sender's wallet. That is why the caller
 * tracks which chunk landed: retrying means rebuilding the remainder, not
 * starting the whole thing over.
 */
export async function buildDistributionTransactions(params: {
  connection: Connection
  sender: PublicKey
  mint: PublicKey
  tokenProgram: PublicKey
  decimals: number
  giftOwners: PublicKey[]
  amountPerGift: bigint
}): Promise<{
  transactions: VersionedTransaction[]
  blockhash: string
  lastValidBlockHeight: number
}> {
  const { connection, sender, mint, tokenProgram, decimals, giftOwners, amountPerGift } = params
  if (amountPerGift <= 0n) throw new Error('Each winner would receive nothing. Raise the amount.')

  const senderAta = getAssociatedTokenAddressSync(mint, sender, false, tokenProgram)
  const { blockhash, lastValidBlockHeight } = await connection.getLatestBlockhash('confirmed')

  const transactions: VersionedTransaction[] = []
  for (let start = 0; start < giftOwners.length; start += GIFTS_PER_TRANSACTION) {
    const chunk = giftOwners.slice(start, start + GIFTS_PER_TRANSACTION)
    const instructions = chunk.flatMap((owner) => {
      const giftAta = giftTokenAccount(owner, mint, tokenProgram)
      return [
        createAssociatedTokenAccountIdempotentInstruction(
          sender,
          giftAta,
          owner,
          mint,
          tokenProgram,
        ),
        createTransferCheckedInstruction(
          senderAta,
          mint,
          giftAta,
          sender,
          amountPerGift,
          decimals,
          [],
          tokenProgram,
        ),
      ]
    })

    const message = new TransactionMessage({
      payerKey: sender,
      recentBlockhash: blockhash,
      instructions,
    }).compileToV0Message()
    transactions.push(new VersionedTransaction(message))
  }

  return { transactions, blockhash, lastValidBlockHeight }
}

/** What the sender holds of `mint` right now, as raw token units. */
export async function tokenBalance(
  connection: Connection,
  owner: PublicKey,
  mint: PublicKey,
  tokenProgram: PublicKey,
): Promise<bigint> {
  const ata = getAssociatedTokenAddressSync(mint, owner, false, tokenProgram)
  try {
    const balance = await connection.getTokenAccountBalance(ata, 'confirmed')
    return BigInt(balance.value.amount)
  } catch {
    // No account yet, which is the same thing as holding none of it.
    return 0n
  }
}

async function loadLookupTables(
  connection: Connection,
  addresses: string[],
): Promise<AddressLookupTableAccount[]> {
  const tables = await Promise.all(
    addresses.map((a) => connection.getAddressLookupTable(new PublicKey(a))),
  )
  return tables.flatMap((t) => (t.value ? [t.value] : []))
}

// ─────────────────────────────────────────────
//                    Claim
// ─────────────────────────────────────────────

/**
 * The sweep that moves a gift into the receiver's wallet.
 *
 * Fee payer is the relayer, so the receiver needs no SOL. The gift keypair,
 * rebuilt from the link fragment in the browser, signs here; the relayer adds
 * its own signature server-side after validating every instruction. Closing the
 * emptied gift account returns its rent to the relayer, which is what keeps
 * gasless claims sustainable.
 */
export async function buildClaimTransaction(params: {
  connection: Connection
  giftKeypair: Keypair
  mint: PublicKey
  tokenProgram: PublicKey
  amount: bigint
  decimals: number
  recipient: PublicKey
  relayer: PublicKey
}): Promise<Transaction> {
  const { connection, giftKeypair, mint, tokenProgram, amount, decimals, recipient, relayer } = params

  const giftAta = getAssociatedTokenAddressSync(mint, giftKeypair.publicKey, true, tokenProgram)
  const recipientAta = getAssociatedTokenAddressSync(mint, recipient, false, tokenProgram)

  const tx = new Transaction().add(
    createAssociatedTokenAccountIdempotentInstruction(relayer, recipientAta, recipient, mint, tokenProgram),
    createTransferCheckedInstruction(
      giftAta,
      mint,
      recipientAta,
      giftKeypair.publicKey,
      amount,
      decimals,
      [],
      tokenProgram,
    ),
    createCloseAccountInstruction(giftAta, relayer, giftKeypair.publicKey, [], tokenProgram),
  )

  tx.feePayer = relayer
  const { blockhash, lastValidBlockHeight } = await connection.getLatestBlockhash('confirmed')
  tx.recentBlockhash = blockhash
  tx.lastValidBlockHeight = lastValidBlockHeight
  tx.partialSign(giftKeypair)
  return tx
}

// ─────────────────────────────────────────────
//               Reading a gift
// ─────────────────────────────────────────────

export type GiftHolding = {
  mint: string
  tokenAccount: string
  amount: bigint
  decimals: number
  tokenProgram: string
}

/**
 * A gift address holds at most one thing we put there, but the chain is the
 * source of truth: scan both token programs and report what is actually in the
 * account, largest balance first.
 */
export async function readGiftHoldings(
  connection: Connection,
  giftOwner: PublicKey,
): Promise<GiftHolding[]> {
  const programs = [TOKEN_2022_PROGRAM_ID, new PublicKey('TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA')]
  const holdings: GiftHolding[] = []

  for (const programId of programs) {
    const accounts = await connection.getParsedTokenAccountsByOwner(giftOwner, { programId })
    for (const { pubkey, account } of accounts.value) {
      const info = account.data.parsed?.info as
        | { mint: string; tokenAmount: { amount: string; decimals: number } }
        | undefined
      if (!info) continue
      const amount = BigInt(info.tokenAmount.amount)
      if (amount <= 0n) continue
      holdings.push({
        mint: info.mint,
        tokenAccount: pubkey.toBase58(),
        amount,
        decimals: info.tokenAmount.decimals,
        tokenProgram: programId.toBase58(),
      })
    }
  }

  return holdings.sort((a, b) => (b.amount > a.amount ? 1 : -1))
}
