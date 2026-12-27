import AsyncStorage from "@react-native-async-storage/async-storage";

const SENT_KEY = "sharestock_sent_gifts";
const RECEIVED_KEY = "sharestock_received_claims";

export type SentGift = {
  link: string;
  symbol: string;
  ticker: string;
  usd: number;
  txSig: string;
  createdAt: number;
};

export type ReceivedClaim = {
  symbol: string;
  ticker: string;
  amountText: string;
  txSig: string;
  claimedAt: number;
};

async function readList<T>(key: string): Promise<T[]> {
  try {
    const raw = await AsyncStorage.getItem(key);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
}

export const loadSentGifts = () => readList<SentGift>(SENT_KEY);
export const loadReceivedClaims = () => readList<ReceivedClaim>(RECEIVED_KEY);

export async function saveSentGift(gift: SentGift): Promise<SentGift[]> {
  const next = [gift, ...(await loadSentGifts())];
  await AsyncStorage.setItem(SENT_KEY, JSON.stringify(next));
  return next;
}

export async function saveReceivedClaim(
  claim: ReceivedClaim,
): Promise<ReceivedClaim[]> {
  const next = [claim, ...(await loadReceivedClaims())];
  await AsyncStorage.setItem(RECEIVED_KEY, JSON.stringify(next));
  return next;
}
