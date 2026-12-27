import { WEB_APP_URL } from "./config";
import {
  buildBatchClaimLink as buildBatchClaimLinkFromKey,
  buildClaimLink as buildClaimLinkFromKey,
  readClaimFragment,
  type ClaimFragment,
} from "./claimKey";

/**
 * Sharestock claim links:
 *   https://usesharestock.fun/claim#s1:<base58-seed>
 *   https://usesharestock.fun/claim#b1:<base58-master>:<count>
 * The key only ever lives after the #, which browsers never send to a server.
 * The app accepts the full URL, the fragment, or a bare base58 secret.
 */

export type ParsedClaimLink = ClaimFragment | { kind: "invalid" };

function safeDecode(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

export function parseClaimLink(input: string): ParsedClaimLink {
  const trimmed = safeDecode(input).replace(/[\s\u200b\u200c\u200d\ufeff]+/g, "");
  if (!trimmed) return { kind: "invalid" };

  let fragment = trimmed;
  const hashIndex = trimmed.indexOf("#");
  if (hashIndex >= 0) fragment = trimmed.slice(hashIndex + 1);

  const parsed = readClaimFragment(fragment);
  if (!parsed) return { kind: "invalid" };
  return parsed;
}

/** Build the shareable claim link, mirroring the web send page exactly. */
export function buildClaimLink(secret: string): string {
  return buildClaimLinkFromKey(WEB_APP_URL, secret);
}

export function buildBatchClaimLink(masterSecret: string, count: number): string {
  return buildBatchClaimLinkFromKey(WEB_APP_URL, masterSecret, count);
}
