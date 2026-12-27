import { ed25519 } from '@noble/curves/ed25519'
import { PublicKey } from '@solana/web3.js'
import bs58 from 'bs58'

/**
 * A Volume registration is only accepted when each gift key signs it.
 * The public gift address is not enough, or anyone could hide a gift
 * from the website after seeing it on chain.
 */
export function volumeProofMessage(gift: string, mint: string, isPrivate: boolean): Uint8Array {
  return new TextEncoder().encode(
    `sharestock-volume-v1\n${gift}\n${mint}\n${isPrivate ? 'private' : 'public'}`,
  )
}

export function signVolumeProof(
  secretKey: Uint8Array,
  gift: string,
  mint: string,
  isPrivate: boolean,
): string {
  const signature = ed25519.sign(volumeProofMessage(gift, mint, isPrivate), secretKey.slice(0, 32))
  return bs58.encode(signature)
}

export function verifyVolumeProof(
  gift: string,
  mint: string,
  isPrivate: boolean,
  proof: string,
): boolean {
  try {
    const signature = bs58.decode(proof)
    if (signature.length !== 64) return false
    const publicKey = new PublicKey(gift).toBytes()
    return ed25519.verify(signature, volumeProofMessage(gift, mint, isPrivate), publicKey, {
      zip215: false,
    })
  } catch {
    return false
  }
}
