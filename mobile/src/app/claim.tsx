import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Animated,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useURL } from "expo-linking";
import { useLocalSearchParams } from "expo-router";
import * as Clipboard from "expo-clipboard";
import Ionicons from "@expo/vector-icons/Ionicons";
import { PublicKey, type Keypair } from "@solana/web3.js";
import { loadGiveaway, walletClaimedFromBatch, type LoadedBatch } from "@/lib/batchGift";
import { withConnection } from "@/lib/chain";
import { keypairFromSecret } from "@/lib/claimKey";
import {
  EXPLORER_NAME,
  EXPLORER_URL,
  WEB_APP_URL,
  findStockByMint,
  type Stock,
} from "@/lib/config";
import { readGiftHoldings, type GiftHolding } from "@/lib/giftTx";
import { parseClaimLink, type ParsedClaimLink } from "@/lib/links";
import { claimViaRelayer } from "@/lib/relayer";
import { saveReceivedClaim } from "@/lib/storage";
import { formatTokenAmount } from "@/lib/tokenInfo";
import { useWallet } from "@/lib/wallet";
import { colors } from "@/lib/theme";
import { Card, PillButton } from "@/components/ui";
import { StockLogo } from "@/components/StockLogo";

type GiftInfo = {
  holding: GiftHolding;
  symbol: string;
  ticker: string;
  name: string;
  listed: Stock | undefined;
};

type ReadyFields = {
  giftKeypair: Keypair;
  gift: GiftInfo;
  batch: LoadedBatch | null;
};

type ClaimState =
  | { step: "input" }
  | { step: "loading" }
  | ({ step: "ready" } & ReadyFields)
  | ({ step: "claiming" } & ReadyFields)
  | { step: "success"; gift: GiftInfo; txSig: string }
  | { step: "gone" };

export default function ClaimScreen() {
  const { address, status: walletStatus, createWallet } = useWallet();
  const deepLink = useURL();
  const params = useLocalSearchParams<{ link?: string }>();
  const handledDeepLink = useRef<string | null>(null);
  const [input, setInput] = useState("");
  const [state, setState] = useState<ClaimState>({ step: "input" });
  const [error, setError] = useState<string | null>(null);
  const [creatingWallet, setCreatingWallet] = useState(false);

  const loadLink = useCallback(async (parsed: ParsedClaimLink) => {
    setError(null);
    if (parsed.kind === "invalid") {
      setError("That does not look like a Sharestock claim link.");
      return;
    }
    setState({ step: "loading" });
    try {
      if (parsed.kind === "batch") {
        const result = await withConnection((conn) =>
          loadGiveaway(conn, parsed.secret, parsed.count),
        );
        if (!result.ok) {
          if (result.claimed) {
            setState({ step: "gone" });
            return;
          }
          throw new Error(result.reason);
        }
        const next = result.batch.open[0];
        setState({
          step: "ready",
          giftKeypair: next.key.keypair,
          gift: {
            holding: next.holding!,
            symbol: result.batch.symbol,
            ticker: result.batch.ticker,
            name: result.batch.name,
            listed: result.batch.listed,
          },
          batch: result.batch,
        });
        return;
      }

      const giftKeypair = keypairFromSecret(parsed.secret);
      if (!giftKeypair) {
        throw new Error("That does not look like a Sharestock claim link.");
      }
      const result = await loadGift(giftKeypair.publicKey);
      if (!result.ok) {
        if (result.claimed) {
          setState({ step: "gone" });
          return;
        }
        throw new Error(result.reason);
      }
      setState({ step: "ready", giftKeypair, gift: result.gift, batch: null });
    } catch (e) {
      setState({ step: "input" });
      setError(
        e instanceof Error ? e.message.split("\n")[0] : "Could not read this gift.",
      );
    }
  }, []);

  const ingestDeepLink = useCallback(
    (url: string | null) => {
      if (!url || handledDeepLink.current === url) return;
      if (!url.includes("#") && !url.includes("/claim") && !url.includes("s1:") && !url.includes("b1:")) {
        return;
      }
      handledDeepLink.current = url;
      setInput(url);
      loadLink(parseClaimLink(url));
    },
    [loadLink],
  );

  useEffect(() => {
    ingestDeepLink(deepLink);
  }, [deepLink, ingestDeepLink]);

  useEffect(() => {
    Linking.getInitialURL().then(ingestDeepLink);
    const sub = Linking.addEventListener("url", ({ url }) => ingestDeepLink(url));
    return () => sub.remove();
  }, [ingestDeepLink]);

  useEffect(() => {
    if (typeof params.link === "string" && params.link) {
      ingestDeepLink(params.link);
    }
  }, [params.link, ingestDeepLink]);

  async function pasteFromClipboard() {
    const text = await Clipboard.getStringAsync();
    if (text) {
      setInput(text);
      loadLink(parseClaimLink(text));
    }
  }

  async function claim() {
    if (state.step !== "ready") return;
    const { giftKeypair, gift, batch } = state;
    setError(null);

    let recipient = address;
    if (!recipient || walletStatus !== "ready") {
      setCreatingWallet(true);
      try {
        recipient = await createWallet();
      } catch (e) {
        setError(
          e instanceof Error
            ? e.message.split("\n")[0]
            : "Could not create your wallet. Try again.",
        );
        return;
      } finally {
        setCreatingWallet(false);
      }
    }

    if (batch && recipient) {
      const already = await withConnection((conn) =>
        walletClaimedFromBatch(
          conn,
          batch.shares.map((share) => share.key.keypair.publicKey),
          new PublicKey(recipient!),
          gift.holding.mint,
        ),
      );
      if (already) {
        setError("This wallet already claimed a share from this giveaway.");
        return;
      }
    }

    setState({ step: "claiming", giftKeypair, gift, batch });
    try {
      const txSig = await claimViaRelayer(
        giftKeypair,
        gift.holding,
        recipient,
        batch?.shares.map((share) => share.key.keypair.publicKey.toBase58()),
      );
      const amountText = formatTokenAmount(
        gift.holding.amount,
        gift.holding.decimals,
      );
      await saveReceivedClaim({
        symbol: gift.symbol,
        ticker: gift.ticker,
        amountText,
        txSig,
        claimedAt: Date.now(),
      });
      setState({ step: "success", gift, txSig });
    } catch (e) {
      const gone = await giftIsGone(giftKeypair, batch);
      if (gone) {
        setState({ step: "gone" });
        return;
      }
      setState({ step: "ready", giftKeypair, gift, batch });
      setError(
        e instanceof Error ? e.message.split("\n")[0] : "The claim failed. Try again.",
      );
    }
  }

  const amountText =
    state.step === "ready" || state.step === "success" || state.step === "claiming"
      ? formatTokenAmount(state.gift.holding.amount, state.gift.holding.decimals)
      : "";

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.scroll}
      keyboardShouldPersistTaps="handled"
    >
      {state.step === "input" && (
        <>
          <Text style={styles.lede}>
            Paste a Sharestock claim link. We cover the network fee — claiming is
            free.
          </Text>
          <Card style={styles.inputCard}>
            <TextInput
              style={styles.linkInput}
              value={input}
              onChangeText={setInput}
              placeholder={`${WEB_APP_URL}/claim#s1:… or #b1:…`}
              placeholderTextColor={colors.faint}
              autoCapitalize="none"
              autoCorrect={false}
              multiline
            />
            <PillButton
              title="Paste from clipboard"
              variant="secondary"
              onPress={pasteFromClipboard}
              icon={
                <Ionicons name="clipboard-outline" size={16} color={colors.text} />
              }
            />
            <PillButton
              title="Open gift"
              onPress={() => loadLink(parseClaimLink(input))}
              disabled={!input.trim()}
            />
          </Card>
          {error && <Text style={styles.errorText}>{error}</Text>}
        </>
      )}

      {(state.step === "loading" || state.step === "claiming") && (
        <Card style={styles.centerCard}>
          <PillButton title="" loading onPress={() => {}} variant="ghost" />
          <Text style={styles.cardBody}>
            {state.step === "loading"
              ? "Reading the gift onchain…"
              : "Claiming your gift… the relayer pays the gas."}
          </Text>
        </Card>
      )}

      {state.step === "ready" && (
        <>
          <Card style={styles.giftCard}>
            <View style={styles.giftHeader}>
              <StockLogo symbol={state.gift.symbol} size={44} />
              <View style={styles.giftHeadText}>
                <Text style={styles.giftShares}>
                  {amountText} {state.gift.ticker}
                </Text>
                <Text style={styles.giftName}>{state.gift.name}</Text>
                {state.batch && (
                  <Text style={styles.giftName}>
                    {state.batch.open.length} of {state.batch.shares.length} shares left. One claim per wallet.
                  </Text>
                )}
              </View>
            </View>

            <PillButton
              title={
                walletStatus === "ready" && address
                  ? "Claim to my wallet"
                  : "Create wallet and claim"
              }
              onPress={claim}
              loading={creatingWallet}
            />
            {walletStatus !== "ready" && (
              <Text style={styles.gasNote}>
                No wallet yet — we will create one on this device first.
              </Text>
            )}
            <Text style={styles.gasNote}>
              Zero gas — Sharestock pays the network fee.
            </Text>
            {error && <Text style={styles.errorText}>{error}</Text>}
          </Card>
          <PillButton
            title="Use a different link"
            variant="ghost"
            onPress={() => {
              setError(null);
              setState({ step: "input" });
            }}
          />
        </>
      )}

      {state.step === "gone" && (
        <Card style={styles.centerCard}>
          <Text style={styles.cardTitle}>Everything has been claimed</Text>
          <Text style={styles.cardBody}>There is nothing left on this link.</Text>
          <PillButton
            title="Use a different link"
            variant="ghost"
            onPress={() => {
              setError(null);
              setState({ step: "input" });
            }}
          />
        </Card>
      )}

      {state.step === "success" && (
        <Card style={styles.centerCard}>
          <SuccessCheck />
          <Text style={styles.cardTitle}>
            {amountText} {state.gift.ticker} is yours
          </Text>
          <Text style={styles.cardBody}>
            The tokens landed in your Sharestock wallet. Check Home to see your
            balance.
          </Text>
          <Pressable
            onPress={() =>
              state.step === "success" &&
              Linking.openURL(`${EXPLORER_URL}/tx/${state.txSig}`)
            }
          >
            <Text style={styles.txLink}>View transaction on {EXPLORER_NAME}</Text>
          </Pressable>
        </Card>
      )}
    </ScrollView>
  );
}

type GiftLoad = { ok: true; gift: GiftInfo } | { ok: false; reason: string; claimed: boolean };

async function giftIsGone(giftKeypair: Keypair, batch: LoadedBatch | null): Promise<boolean> {
  try {
    if (batch) {
      const shares = await withConnection((conn) =>
        Promise.all(batch.shares.map((share) => readGiftHoldings(conn, share.key.keypair.publicKey))),
      );
      return shares.every((holdings) => holdings.length === 0);
    }
    const holdings = await withConnection((conn) => readGiftHoldings(conn, giftKeypair.publicKey));
    return holdings.length === 0;
  } catch {
    return false;
  }
}

async function loadGift(giftOwner: PublicKey): Promise<GiftLoad> {
  try {
    const holdings = await withConnection((conn) =>
      readGiftHoldings(conn, giftOwner),
    );

    if (holdings.length === 0) {
      return {
        ok: false,
        claimed: true,
        reason: "Everything has been claimed",
      };
    }

    const holding = holdings[0];
    const listed = findStockByMint(holding.mint);

    return {
      ok: true,
      gift: {
        holding,
        symbol: listed?.symbol ?? "tokens",
        ticker: listed?.ticker ?? "tokens",
        name: listed?.name ?? "A token",
        listed,
      },
    };
  } catch {
    return {
      ok: false,
      claimed: false,
      reason:
        "Could not read this gift from the network. Check your connection and try again.",
    };
  }
}

function SuccessCheck() {
  const scale = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.spring(scale, {
      toValue: 1,
      friction: 4,
      tension: 80,
      useNativeDriver: true,
    }).start();
  }, [scale]);
  return (
    <Animated.View style={[styles.successCircle, { transform: [{ scale }] }]}>
      <Ionicons name="checkmark" size={34} color={colors.pillText} />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  scroll: { padding: 20, paddingBottom: 48, gap: 14 },
  lede: {
    fontSize: 14,
    lineHeight: 20,
    color: colors.secondary,
    paddingTop: 6,
  },
  inputCard: { gap: 12 },
  linkInput: {
    minHeight: 76,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.bg,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 13,
    color: colors.text,
    textAlignVertical: "top",
  },
  errorText: {
    fontSize: 13,
    color: colors.danger,
    backgroundColor: colors.dangerBg,
    borderRadius: 14,
    padding: 13,
    overflow: "hidden",
  },
  centerCard: { alignItems: "center", gap: 12, paddingVertical: 30 },
  cardTitle: {
    fontSize: 19,
    fontWeight: "700",
    letterSpacing: -0.4,
    color: colors.text,
    textAlign: "center",
  },
  cardBody: {
    fontSize: 13,
    lineHeight: 19,
    color: colors.secondary,
    textAlign: "center",
    paddingHorizontal: 8,
  },
  giftCard: { gap: 14 },
  giftHeader: { flexDirection: "row", alignItems: "center", gap: 13 },
  giftHeadText: { gap: 2 },
  giftShares: {
    fontSize: 24,
    fontWeight: "700",
    letterSpacing: -0.6,
    color: colors.text,
  },
  giftName: { fontSize: 13, color: colors.secondary },
  gasNote: { textAlign: "center", fontSize: 11, color: colors.faint },
  txLink: {
    fontSize: 12,
    fontWeight: "600",
    color: colors.secondary,
    paddingVertical: 4,
  },
  successCircle: {
    width: 68,
    height: 68,
    borderRadius: 34,
    backgroundColor: colors.success,
    alignItems: "center",
    justifyContent: "center",
  },
});
