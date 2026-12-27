import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import * as SecureStore from "expo-secure-store";
import AsyncStorage from "@react-native-async-storage/async-storage";
import Constants from "expo-constants";
import { Keypair } from "@solana/web3.js";
import bs58 from "bs58";

const WALLET_KEY = "sharestock_solana_seed";
const WALLET_KEY_FALLBACK = "sharestock_solana_seed_fallback";

/** Expo Go / local dev may reject SecureStore; store builds must not. */
function allowInsecureFallback(): boolean {
  return (
    typeof __DEV__ !== "undefined" &&
    (__DEV__ || Constants.appOwnership === "expo")
  );
}

function generateSeed(): string {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return bs58.encode(bytes);
}

function keypairFromSeedB58(secret: string): Keypair | null {
  try {
    const bytes = bs58.decode(secret);
    if (bytes.length !== 32) return null;
    return Keypair.fromSeed(bytes);
  } catch {
    return null;
  }
}

async function readSeed(): Promise<string | null> {
  try {
    const secure = await SecureStore.getItemAsync(WALLET_KEY);
    if (secure && keypairFromSeedB58(secure)) return secure;
  } catch {
    /* Expo Go / simulator can reject SecureStore in edge cases */
  }
  if (allowInsecureFallback()) {
    try {
      const fallback = await AsyncStorage.getItem(WALLET_KEY_FALLBACK);
      if (fallback && keypairFromSeedB58(fallback)) return fallback;
    } catch {
      /* ignore */
    }
  }
  return null;
}

async function writeSeed(secret: string): Promise<void> {
  try {
    await SecureStore.setItemAsync(WALLET_KEY, secret);
    return;
  } catch {
    /* fall through */
  }
  try {
    await SecureStore.setItemAsync(WALLET_KEY, secret, {
      keychainAccessible: SecureStore.WHEN_UNLOCKED,
    });
    return;
  } catch {
    /* fall through */
  }
  if (allowInsecureFallback()) {
    await AsyncStorage.setItem(WALLET_KEY_FALLBACK, secret);
    return;
  }
  throw new Error(
    "Could not store your wallet securely on this device. Update iOS and try again.",
  );
}

type WalletState =
  | { status: "loading"; address: null; keypair: null }
  | { status: "none"; address: null; keypair: null }
  | { status: "ready"; address: string; keypair: Keypair };

type WalletContextValue = WalletState & {
  /** Generate a new keypair, store the seed in the Keychain, and activate it. */
  createWallet: () => Promise<string>;
  /** Reveal the base58 32-byte seed for backup. Caller must gate behind a confirm. */
  revealSecret: () => Promise<string | null>;
};

const WalletContext = createContext<WalletContextValue | null>(null);

export function WalletProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<WalletState>({
    status: "loading",
    address: null,
    keypair: null,
  });

  useEffect(() => {
    let cancelled = false;
    readSeed()
      .then((secret) => {
        if (cancelled) return;
        if (secret) {
          const keypair = keypairFromSeedB58(secret);
          if (keypair) {
            setState({
              status: "ready",
              address: keypair.publicKey.toBase58(),
              keypair,
            });
            return;
          }
        }
        setState({ status: "none", address: null, keypair: null });
      })
      .catch(() => {
        if (!cancelled) setState({ status: "none", address: null, keypair: null });
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const createWallet = useCallback(async (): Promise<string> => {
    const existing = await readSeed();
    const secret = existing ?? generateSeed();
    if (!existing) {
      await writeSeed(secret);
    }
    const keypair = keypairFromSeedB58(secret);
    if (!keypair) throw new Error("Could not create your wallet. Try again.");
    const address = keypair.publicKey.toBase58();
    setState({ status: "ready", address, keypair });
    return address;
  }, []);

  const revealSecret = useCallback(() => readSeed(), []);

  const value = useMemo<WalletContextValue>(
    () => ({ ...state, createWallet, revealSecret }),
    [state, createWallet, revealSecret],
  );

  return <WalletContext.Provider value={value}>{children}</WalletContext.Provider>;
}

export function useWallet(): WalletContextValue {
  const ctx = useContext(WalletContext);
  if (!ctx) throw new Error("useWallet must be used inside WalletProvider");
  return ctx;
}
