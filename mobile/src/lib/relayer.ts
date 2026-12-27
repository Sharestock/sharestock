import { PublicKey, type Keypair } from "@solana/web3.js";
import { getConnection } from "./chain";
import { RELAYER_CLAIM_URL } from "./config";
import { buildClaimTransaction, type GiftHolding } from "./giftTx";

/**
 * Claim a gift gaslessly via the Sharestock relayer.
 *
 * GET the relayer pubkey, build and gift-sign the claim tx locally, then POST
 * the serialized transaction as base64. The gift secret never leaves the device.
 */
export async function claimViaRelayer(
  giftKeypair: Keypair,
  holding: GiftHolding,
  recipient: string,
  batchGifts?: string[],
): Promise<string> {
  const info = await fetch(RELAYER_CLAIM_URL);
  const infoBody = (await info.json()) as {
    ok?: boolean;
    relayer?: string;
    error?: string;
  };
  if (!info.ok || !infoBody.ok || !infoBody.relayer) {
    throw new Error(infoBody.error ?? "Gasless claiming is unavailable right now.");
  }

  const tx = await buildClaimTransaction({
    connection: getConnection(),
    giftKeypair,
    mint: new PublicKey(holding.mint),
    tokenProgram: new PublicKey(holding.tokenProgram),
    amount: holding.amount,
    decimals: holding.decimals,
    recipient: new PublicKey(recipient),
    relayer: new PublicKey(infoBody.relayer),
  });

  const res = await fetch(RELAYER_CLAIM_URL, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      tx: Buffer.from(tx.serialize({ requireAllSignatures: false })).toString(
        "base64",
      ),
      ...(batchGifts
        ? { recipient, batchGifts }
        : {}),
    }),
  });
  const body = (await res.json()) as {
    ok?: boolean;
    signature?: string;
    error?: string;
  };
  if (!res.ok || !body.ok || !body.signature) {
    throw new Error(body.error ?? "The claim could not be completed.");
  }
  return body.signature;
}
