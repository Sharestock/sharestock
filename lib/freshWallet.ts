import { Keypair } from '@solana/web3.js'
import { generateMnemonic, mnemonicToSeedSync } from 'bip39'
import { derivePath } from 'ed25519-hd-key'

/**
 * A wallet created in the claim page for someone who does not have one yet.
 *
 * The phrase is a normal Solana recovery phrase, derived the same way Phantom
 * and Solflare derive the first account, so the person can import it later.
 * It is returned once, kept only in the page, and must never be stored,
 * logged, or sent anywhere.
 */
export type FreshWallet = {
  mnemonic: string
  address: string
}

const DERIVATION_PATH = "m/44'/501'/0'/0'"

export function createFreshWallet(): FreshWallet {
  const mnemonic = generateMnemonic(128)
  return { mnemonic, address: addressFromMnemonic(mnemonic) }
}

export function addressFromMnemonic(mnemonic: string): string {
  const seed = mnemonicToSeedSync(mnemonic)
  const derived = derivePath(DERIVATION_PATH, seed.toString('hex')).key
  return Keypair.fromSeed(derived).publicKey.toBase58()
}
