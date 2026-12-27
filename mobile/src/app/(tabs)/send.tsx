import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Linking,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import * as Clipboard from "expo-clipboard";
import Ionicons from "@expo/vector-icons/Ionicons";
import QRCode from "react-native-qrcode-svg";
import { PublicKey } from "@solana/web3.js";
import { confirmSignature, getConnection, withConnection } from "@/lib/chain";
import { deriveBatchKeys, generateClaimKey, type ClaimKey } from "@/lib/claimKey";
import {
  EXPLORER_NAME,
  EXPLORER_URL,
  FEE_BPS,
  FEE_WALLET,
  MAX_GIFT_USD,
  MAX_WINNERS,
  MIN_GIFT_USD,
  MEMES,
  NATIVE_SYMBOL,
  SOL_DECIMALS,
  STOCKS,
  type Stock,
} from "@/lib/config";
import { resolveMint } from "@/lib/customMint";
import {
  GIFTS_PER_TRANSACTION,
  buildDistributionTransactions,
  buildSwapTransaction,
  giftAccountRent,
  tokenBalance,
} from "@/lib/giftTx";
import { buildBatchClaimLink, buildClaimLink } from "@/lib/links";
import { getSolUsd, getStockPrice, type PriceResult } from "@/lib/prices";
import { formatImpact, netAfterFee, quoteSolToToken, type QuoteResult } from "@/lib/quotes";
import { saveSentGift } from "@/lib/storage";
import { formatTokenAmount } from "@/lib/tokenInfo";
import { useWallet } from "@/lib/wallet";
import { colors, formatUsd, shortAddress } from "@/lib/theme";
import { Card, Chip, PillButton, SectionLabel } from "@/components/ui";
import { StockLogo } from "@/components/StockLogo";

const USD_PRESETS = [10, 25, 50, 100];
const SHARE_PRESETS = [0.1, 0.5, 1, 5];
const SPLIT_PRESETS = [1, 2, 5, 10, 20];
const FEE_BUFFER_LAMPORTS = 5_000_000n;

type Phase = "form" | "confirming" | "distributing" | "done";
type AmountMode = "usd" | "shares";

/** One gift in a batch, and whether its share has actually landed on chain. */
type Batch = {
  keys: ClaimKey[];
  fundedThrough: number;
  amountPerGift: bigint;
  masterSecret: string;
};

type DoneState = {
  links: string[];
  txSig: string;
  stock: Stock;
  /** Dollars per winner, which for a single gift is the whole thing. */
  usd: number;
};

export default function SendScreen() {
  const { address, status, keypair } = useWallet();
  const [stock, setStock] = useState<Stock>(STOCKS[0]);
  const [amountModeChoice, setAmountModeChoice] = useState<AmountMode>("usd");
  const [usdInput, setUsdInput] = useState("25");
  const [sharesInput, setSharesInput] = useState("1");
  const [splitsInput, setSplitsInput] = useState("1");
  const [mintInput, setMintInput] = useState("");
  const [mintError, setMintError] = useState<string | null>(null);
  const [mintLooking, setMintLooking] = useState(false);
  const [batch, setBatch] = useState<Batch | null>(null);
  /**
   * The batch as it stands right now. State is a render behind, and the failure
   * path has to know how far the batch actually got in order to show the right
   * links, so progress is tracked here and mirrored into state for rendering.
   */
  const batchRef = useRef<Batch | null>(null);
  const [rentLamports, setRentLamports] = useState<number | null>(null);
  const [phase, setPhase] = useState<Phase>("form");
  const [error, setError] = useState<string | null>(null);
  const [needsFunding, setNeedsFunding] = useState<{
    required: bigint;
    balance: bigint;
  } | null>(null);
  const [done, setDone] = useState<DoneState | null>(null);
  const [solPrice, setSolPrice] = useState<PriceResult | null>(null);
  const [stockPriceState, setStockPriceState] = useState<{
    symbol: string;
    result: PriceResult;
  } | null>(null);
  const [quoteState, setQuoteState] = useState<{
    key: string;
    result: QuoteResult;
  } | null>(null);
  const [linkCopied, setLinkCopied] = useState(false);
  const [addressCopied, setAddressCopied] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void getSolUsd().then((r) => {
      if (!cancelled) setSolPrice(r);
    });
    void giftAccountRent(getConnection(), new PublicKey(stock.tokenProgram)).then((r) => {
      if (!cancelled) setRentLamports(r);
    });
    return () => {
      cancelled = true;
    };
  }, [stock.tokenProgram]);

  useEffect(() => {
    let cancelled = false;
    void getStockPrice(stock).then((r) => {
      if (!cancelled) setStockPriceState({ symbol: stock.symbol, result: r });
    });
    return () => {
      cancelled = true;
    };
  }, [stock]);

  // Token counts are not comparable across assets. A BONK amount left in the
  // box after switching to WIF would silently become a different gift.
  useEffect(() => {
    setAmountModeChoice("usd");
  }, [stock.symbol]);

  const stockPrice =
    stockPriceState?.symbol === stock.symbol ? stockPriceState.result : null;
  const stockUsd = stockPrice?.ok ? stockPrice.usd : null;

  /**
   * Shares can only be priced when the stock can be priced, so a stock we have
   * no price for falls back to dollars rather than leaving the toggle sitting
   * in a mode with nothing to convert with.
   */
  const sharesUnpriceable = stockPrice != null && !stockPrice.ok;
  const amountMode: AmountMode =
    amountModeChoice === "shares" && sharesUnpriceable ? "usd" : amountModeChoice;

  /**
   * The amount is always settled in dollars, whichever way it was typed: the
   * swap is priced in SOL, and a share count is only a way of writing a dollar
   * figure down.
   */
  const usd = useMemo(() => {
    if (amountMode === "usd") return Number.parseFloat(usdInput);
    const shares = Number.parseFloat(sharesInput);
    return stockUsd && Number.isFinite(shares) ? shares * stockUsd : Number.NaN;
  }, [amountMode, usdInput, sharesInput, stockUsd]);

  const splits = Number.parseInt(splitsInput, 10);
  const splitsValid = Number.isInteger(splits) && splits >= 1 && splits <= MAX_WINNERS;
  const perWinnerUsd = Number.isFinite(usd) && splitsValid ? usd / splits : Number.NaN;
  const amountEntered = (amountMode === "usd" ? usdInput : sharesInput) !== "";
  const usdValid =
    Number.isFinite(usd) && perWinnerUsd >= MIN_GIFT_USD && usd <= MAX_GIFT_USD;

  const grossLamports = useMemo(() => {
    if (!usdValid || !solPrice?.ok) return null;
    const lamports = Math.round((usd / solPrice.usd) * 10 ** SOL_DECIMALS);
    return lamports > 0 ? BigInt(lamports) : null;
  }, [usd, usdValid, solPrice]);

  const netLamports = grossLamports ? netAfterFee(grossLamports) : null;
  const quoteKey = netLamports ? `${stock.mint}:${netLamports}` : null;
  const quote = quoteKey && quoteState?.key === quoteKey ? quoteState.result : null;
  const quoting = quoteKey !== null && quote === null;

  useEffect(() => {
    if (!quoteKey || !netLamports) return;
    let cancelled = false;
    const timer = setTimeout(async () => {
      const result = await quoteSolToToken(stock.mint, netLamports);
      if (!cancelled) setQuoteState({ key: quoteKey, result });
    }, 350);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [quoteKey, netLamports, stock.mint]);

  const blockingReason = useMemo(() => {
    if (solPrice && !solPrice.ok) return solPrice.reason;
    if (stockPrice && !stockPrice.ok) return stockPrice.reason;
    if (quote && !quote.ok) return quote.reason;
    return null;
  }, [solPrice, stockPrice, quote]);

  const cannotSend =
    blockingReason ??
    (status !== "ready" || !address
      ? "Your wallet is not ready yet."
      : !amountEntered || !Number.isFinite(usd)
        ? "Enter an amount first."
        : !splitsValid
          ? `Enter a winner count from 1 to ${MAX_WINNERS}.`
          : usd > MAX_GIFT_USD
          ? `The most you can send at once is $${MAX_GIFT_USD.toLocaleString("en-US")}.`
          : perWinnerUsd < MIN_GIFT_USD
            ? splits > 1
              ? `Split ${splits} ways that is under $${MIN_GIFT_USD} each.`
              : `The smallest gift is $${MIN_GIFT_USD}.`
            : quoting
              ? "Working out the price."
              : !quote?.ok
                ? "Waiting for a price we can stand behind."
                : null);

  /**
   * Hands the batch out chunk by chunk, recording each gift only once its
   * transaction has confirmed, so a failure halfway through leaves an accurate
   * record of which links are real.
   */
  async function distribute(current: Batch, sender: PublicKey, txSig: string) {
    if (!keypair) throw new Error("Your wallet is not ready yet.");

    // Shown from the first chunk onward, so a batch that dies halfway still
    // lands on the result screen with the links that are real.
    const publish = (funded: number) =>
      setDone({
        links:
          funded === current.keys.length
            ? [buildBatchClaimLink(current.masterSecret, current.keys.length)]
            : [],
        txSig,
        stock,
        usd: perWinnerUsd,
      });
    publish(current.fundedThrough);

    const pending = current.keys.slice(current.fundedThrough);
    const { transactions, lastValidBlockHeight } =
      await buildDistributionTransactions({
        connection: getConnection(),
        sender,
        mint: new PublicKey(stock.mint),
        tokenProgram: new PublicKey(stock.tokenProgram),
        decimals: stock.decimals,
        giftOwners: pending.map((k) => k.keypair.publicKey),
        amountPerGift: current.amountPerGift,
      });

    let funded = current.fundedThrough;
    for (const transaction of transactions) {
      transaction.sign([keypair]);
      const signature = await withConnection((conn) =>
        conn.sendRawTransaction(transaction.serialize(), { maxRetries: 5 }),
      );
      await confirmSignature(signature, lastValidBlockHeight);

      const landed = current.keys.slice(
        funded,
        Math.min(current.keys.length, funded + GIFTS_PER_TRANSACTION),
      );
      funded += landed.length;
      if (funded === current.keys.length) {
        await saveSentGift({
          link: buildBatchClaimLink(current.masterSecret, current.keys.length),
          symbol: stock.symbol,
          ticker: stock.ticker,
          usd: perWinnerUsd,
          txSig: signature,
          createdAt: Date.now(),
        });
      }
      batchRef.current = { ...current, fundedThrough: funded };
      setBatch(batchRef.current);
      publish(funded);
    }
  }

  async function submit() {
    setError(null);
    setNeedsFunding(null);
    try {
      if (status !== "ready" || !address || !keypair) {
        throw new Error("Your wallet is not ready yet.");
      }
      if (!grossLamports || !quote?.ok) {
        throw new Error(cannotSend ?? "Waiting for a quote.");
      }

      const sender = new PublicKey(address);
      const mint = new PublicKey(stock.mint);
      const tokenProgram = new PublicKey(stock.tokenProgram);
      const balance = BigInt(
        await withConnection((conn) => conn.getBalance(sender)),
      );
      // Every gift is its own account, and every account needs rent, so a split
      // costs meaningfully more than a single gift of the same size.
      const rent = BigInt(rentLamports ?? 0) * BigInt(splits);
      const required = grossLamports + FEE_BUFFER_LAMPORTS + rent;
      if (balance < required) {
        setNeedsFunding({ required, balance });
        return;
      }

      setPhase("confirming");
      const master = splits > 1 ? generateClaimKey() : null;
      const keys = master ? await deriveBatchKeys(master.secret, splits) : [generateClaimKey()];
      const feeLamports = grossLamports - netAfterFee(grossLamports);
      const connection = getConnection();

      // A split buys the whole batch in one swap, so everyone gets the same
      // price, and then hands out equal shares from the sender's own account.
      const before =
        splits > 1 ? await tokenBalance(connection, sender, mint, tokenProgram) : 0n;
      const { transaction, lastValidBlockHeight } = await buildSwapTransaction({
        connection,
        sender,
        destinationOwner: splits > 1 ? sender : keys[0].keypair.publicKey,
        mint,
        tokenProgram,
        quote: quote.raw,
        feeLamports,
        feeWallet: new PublicKey(FEE_WALLET),
      });

      transaction.sign([keypair]);
      const txSig = await withConnection((conn) =>
        conn.sendRawTransaction(transaction.serialize(), { maxRetries: 5 }),
      );
      try {
        await confirmSignature(txSig, lastValidBlockHeight);
      } catch {
        // Submitted; RPC expiry is not the same as a failed send.
      }

      if (splits === 1) {
        const link = buildClaimLink(keys[0].secret);
        await saveSentGift({
          link,
          symbol: stock.symbol,
          ticker: stock.ticker,
          usd,
          txSig,
          createdAt: Date.now(),
        });
        setDone({ links: [link], txSig, stock, usd });
        setPhase("done");
        return;
      }

      setPhase("distributing");
      const received = await waitForBalanceAbove(sender, mint, tokenProgram, before);
      const fresh: Batch = {
        keys,
        fundedThrough: 0,
        amountPerGift: received / BigInt(splits),
        masterSecret: master!.secret,
      };
      batchRef.current = fresh;
      setBatch(fresh);
      await distribute(fresh, sender, txSig);
      setPhase("done");
    } catch (e) {
      // Once the swap has landed the stock exists, so the result screen is the
      // right place to be even on failure: it shows the links that are real and
      // offers to finish the rest.
      setPhase(batchRef.current ? "done" : "form");
      setError(readableError(e));
    }
  }

  async function finishBatch() {
    const current = batchRef.current;
    if (!current || !address || !done) return;
    setError(null);
    setPhase("distributing");
    try {
      await distribute(current, new PublicKey(address), done.txSig);
      setPhase("done");
    } catch (e) {
      setPhase("done");
      setError(readableError(e));
    }
  }

  async function copyLink(link: string) {
    await Clipboard.setStringAsync(link);
    setLinkCopied(true);
    setTimeout(() => setLinkCopied(false), 1600);
  }

  /** Carries the value across so switching units never silently changes the amount. */
  function switchAmountMode(next: AmountMode) {
    if (next === amountMode) return;
    if (next === "shares" && stockUsd) {
      const value = Number.parseFloat(usdInput);
      setSharesInput(Number.isFinite(value) ? trimNumber(value / stockUsd) : "");
    }
    if (next === "usd" && stockUsd) {
      const value = Number.parseFloat(sharesInput);
      setUsdInput(Number.isFinite(value) ? trimNumber(value * stockUsd) : "");
    }
    setAmountModeChoice(next);
  }

  if (phase === "done" && done) {
    const remaining = batch ? batch.keys.length - batch.fundedThrough : 0;
    const single = remaining === 0 && done.links.length === 1;

    return (
      <SafeAreaView style={styles.safe} edges={["top"]}>
        <ScrollView contentContainerStyle={styles.scroll}>
          <View style={styles.doneHeader}>
            <View style={styles.doneCheck}>
              <Ionicons name="checkmark" size={30} color={colors.pillText} />
            </View>
            <Text style={styles.doneTitle}>
              {single ? (batch ? `${batch.keys.length} shares ready` : "Gift created") : "Giveaway not finished"}
            </Text>
            <Text style={styles.doneSubtitle}>
              {single
                ? batch
                  ? `About ${formatUsd(done.usd)} of ${done.stock.name} each. One link, one claim per wallet.`
                  : `${formatUsd(done.usd, 0)} of ${done.stock.name} is waiting to be claimed. The link is the gift.`
                : `Finish funding the remaining shares before you share the link.`}
            </Text>
          </View>

          {remaining > 0 && (
            <Card style={styles.fundCard}>
              <Text style={styles.fundTitle}>
                {remaining} did not go out
              </Text>
              <Text style={styles.fundBody}>
                That part of the stock is still in your wallet, untouched. The
                remaining {remaining === 1 ? "share is not" : "shares are not"}{" "}
                funded until it lands.
              </Text>
              <PillButton
                title={`Finish the remaining ${remaining}`}
                onPress={finishBatch}
                loading={phase !== "done"}
              />
            </Card>
          )}

          {single ? (
            <Card style={styles.doneCard}>
              <SectionLabel>{batch ? "Giveaway link" : "Private claim link"}</SectionLabel>
              <Text style={styles.doneLink} numberOfLines={3}>
                {done.links[0]}
              </Text>
              <View style={styles.qrCenter}>
                <View style={styles.qrBox}>
                  <QRCode
                    value={done.links[0]}
                    size={168}
                    color="#050505"
                    backgroundColor="#ffffff"
                  />
                </View>
              </View>
              <PillButton
                title="Share link"
                onPress={() => Share.share({ message: done.links[0] })}
                icon={
                  <Ionicons name="share-outline" size={16} color={colors.pillText} />
                }
              />
              <PillButton
                title={linkCopied ? "Copied" : "Copy link"}
                variant="secondary"
                onPress={() => copyLink(done.links[0])}
                icon={
                  <Ionicons
                    name={linkCopied ? "checkmark" : "copy-outline"}
                    size={16}
                    color={linkCopied ? colors.success : colors.text}
                  />
                }
              />
              <Pressable
                onPress={() =>
                  Linking.openURL(`${EXPLORER_URL}/tx/${done.txSig}`)
                }
              >
                <Text style={styles.txLink}>
                  View transaction on {EXPLORER_NAME}
                </Text>
              </Pressable>
            </Card>
          ) : null}

          {error && <Text style={styles.errorText}>{error}</Text>}

          <PillButton
            title="Create another gift"
            variant="ghost"
            onPress={() => {
              setPhase("form");
              setDone(null);
              setBatch(null);
              batchRef.current = null;
              setError(null);
            }}
          />
        </ScrollView>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <ScrollView
        contentContainerStyle={styles.scroll}
        keyboardShouldPersistTaps="handled"
      >
        <Text style={styles.screenTitle}>Send a gift</Text>

        <Card>
          <View style={styles.cardHeaderRow}>
            <SectionLabel>What to send</SectionLabel>
            {stockPrice?.ok && (
              <Text style={styles.perToken}>
                {formatUsd(stockPrice.usd)} each
              </Text>
            )}
          </View>
          <SectionLabel>Stocks</SectionLabel>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.stockRow}
          >
            {STOCKS.map((s) => {
              const selected = s.mint === stock.mint;
              return (
                <Pressable
                  key={s.symbol}
                  onPress={() => {
                    setStock(s);
                    setMintInput("");
                    setMintError(null);
                  }}
                  style={[styles.stockChip, selected && styles.stockChipSelected]}
                >
                  <StockLogo symbol={s.symbol} size={22} />
                  <Text
                    style={[
                      styles.stockChipText,
                      selected && styles.stockChipTextSelected,
                    ]}
                  >
                    {s.ticker}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
          <SectionLabel>Memecoins</SectionLabel>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.stockRow}
          >
            {MEMES.map((s) => {
              const selected = s.mint === stock.mint;
              return (
                <Pressable
                  key={s.symbol}
                  onPress={() => {
                    setStock(s);
                    setMintInput("");
                    setMintError(null);
                  }}
                  style={[styles.stockChip, selected && styles.stockChipSelected]}
                >
                  <StockLogo symbol={s.symbol} size={22} />
                  <Text
                    style={[
                      styles.stockChipText,
                      selected && styles.stockChipTextSelected,
                    ]}
                  >
                    {s.ticker}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
          <Text style={styles.stockName}>{stock.name}</Text>
          <SectionLabel>Custom mint</SectionLabel>
          <TextInput
            style={styles.mintInput}
            value={mintInput}
            onChangeText={setMintInput}
            placeholder="Paste a Solana mint address"
            placeholderTextColor={colors.faint}
            autoCapitalize="none"
            autoCorrect={false}
          />
          <PillButton
            title={mintLooking ? "Checking mint" : "Use mint"}
            variant="secondary"
            disabled={!mintInput.trim() || mintLooking}
            onPress={() => {
              setMintLooking(true);
              setMintError(null);
              void resolveMint(getConnection(), mintInput).then((result) => {
                setMintLooking(false);
                if (!result.ok) {
                  setMintError(result.reason);
                  return;
                }
                setStock(result.stock);
              });
            }}
          />
          {mintError && <Text style={styles.errorText}>{mintError}</Text>}
        </Card>

        <Card>
          <View style={styles.cardHeaderRow}>
            <SectionLabel>Amount</SectionLabel>
            <View style={styles.toggle}>
              {(["usd", "shares"] as const).map((mode) => {
                const active = amountMode === mode;
                const locked = mode === "shares" && (sharesUnpriceable || !stockUsd);
                return (
                  <Pressable
                    key={mode}
                    disabled={locked}
                    onPress={() => switchAmountMode(mode)}
                    style={[styles.toggleItem, active && styles.toggleItemActive]}
                  >
                    <Text
                      style={[
                        styles.toggleText,
                        active && styles.toggleTextActive,
                        locked && styles.toggleTextLocked,
                      ]}
                    >
                      {mode === "usd" ? "Dollars" : stock.kind === "meme" ? "Tokens" : "Shares"}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          <View style={styles.amountRow}>
            {amountMode === "usd" ? (
              <Text style={styles.amountCurrency}>$</Text>
            ) : null}
            <TextInput
              style={styles.amountInput}
              value={amountMode === "usd" ? usdInput : sharesInput}
              onChangeText={(next) => {
                if (amountMode === "usd") {
                  if (/^\d*\.?\d{0,2}$/.test(next)) setUsdInput(next);
                } else if (/^\d*\.?\d{0,6}$/.test(next)) {
                  setSharesInput(next);
                }
              }}
              keyboardType="decimal-pad"
              placeholder="0"
              placeholderTextColor={colors.faint}
            />
            {amountMode === "shares" ? (
              <Text style={styles.amountUnit}>{stock.ticker}</Text>
            ) : null}
          </View>
          <View style={styles.chipRow}>
            {(amountMode === "usd"
              ? USD_PRESETS
              : stock.kind === "meme"
                ? memePresets(stockUsd)
                : SHARE_PRESETS
            ).map((v) => (
              <Chip
                key={`${amountMode}-${v}`}
                label={amountMode === "usd" ? `$${v}` : String(v)}
                selected={
                  (amountMode === "usd" ? usdInput : sharesInput) === String(v)
                }
                onPress={() =>
                  amountMode === "usd"
                    ? setUsdInput(String(v))
                    : setSharesInput(String(v))
                }
              />
            ))}
          </View>

          {amountMode === "shares" && Number.isFinite(usd) && (
            <Text style={styles.convertedNote}>
              About {formatUsd(usd)} at the current price.
            </Text>
          )}

          {usdValid && (
            <View style={styles.quoteBox}>
              {quoting && (
                <Text style={styles.quoteMuted}>Fetching live Jupiter quote…</Text>
              )}
              {quote && !quote.ok && (
                <Text style={styles.quoteError}>{quote.reason}</Text>
              )}
              {quote?.ok && grossLamports && (
                <>
                  <Text style={styles.quoteShares}>
                    ≈ {formatTokenAmount(quote.amountOut, stock.decimals)}{" "}
                    {stock.ticker}
                    {splits > 1 ? " in total" : ""}
                  </Text>
                  {splits > 1 && (
                    <Text style={styles.quoteShares}>
                      ≈{" "}
                      {formatTokenAmount(
                        quote.amountOut / BigInt(splits),
                        stock.decimals,
                      )}{" "}
                      {stock.ticker} each
                    </Text>
                  )}
                  <Text style={styles.quoteMeta}>
                    You pay {(Number(grossLamports) / 10 ** SOL_DECIMALS).toFixed(5)}{" "}
                    {NATIVE_SYMBOL}
                    {" · "}
                    impact {formatImpact(quote.priceImpactBps)}
                  </Text>
                  <Text style={styles.quoteMeta}>
                    via {quote.route.label}
                    {" · "}
                    {(FEE_BPS / 100).toFixed(2)}% protocol fee
                  </Text>
                  {rentLamports != null && (
                    <Text style={styles.quoteMeta}>
                      plus{" "}
                      {((rentLamports * splits) / 10 ** SOL_DECIMALS).toFixed(5)}{" "}
                      {NATIVE_SYMBOL} account rent
                      {splits > 1 ? `, ${splits} accounts` : ""}
                    </Text>
                  )}
                </>
              )}
            </View>
          )}
        </Card>

        <Card>
          <View style={styles.cardHeaderRow}>
            <SectionLabel>Winners</SectionLabel>
            {splitsValid && splits > 1 && (
              <Text style={styles.perToken}>One link, {splits} shares</Text>
            )}
          </View>
          <Text style={styles.winnersBody}>
            Split it across several people. You get one link. Each wallet can
            claim one share.
          </Text>
          <View style={styles.chipRow}>
            {SPLIT_PRESETS.map((n) => (
              <Chip
                key={n}
                label={n === 1 ? "1 winner" : String(n)}
                selected={splits === n}
                onPress={() => setSplitsInput(String(n))}
              />
            ))}
          </View>
          <TextInput
            style={styles.mintInput}
            value={splitsInput}
            onChangeText={(value) => setSplitsInput(value.replace(/[^0-9]/g, ""))}
            keyboardType="number-pad"
            placeholder="Custom winner count"
            placeholderTextColor={colors.faint}
          />
          {splits > 1 && Number.isFinite(perWinnerUsd) && (
            <Text style={styles.convertedNote}>
              About {formatUsd(perWinnerUsd)} of {stock.ticker} each.
            </Text>
          )}
        </Card>

        {needsFunding && address && (
          <Card style={styles.fundCard}>
            <Text style={styles.fundTitle}>Fund your wallet first</Text>
            <Text style={styles.fundBody}>
              This gift needs{" "}
              {(Number(needsFunding.required) / 10 ** SOL_DECIMALS).toFixed(5)}{" "}
              {NATIVE_SYMBOL} (including a little for network fees). Your
              balance is{" "}
              {(Number(needsFunding.balance) / 10 ** SOL_DECIMALS).toFixed(5)}{" "}
              {NATIVE_SYMBOL}. Send SOL on Solana to your address:
            </Text>
            <Pressable
              onPress={async () => {
                await Clipboard.setStringAsync(address);
                setAddressCopied(true);
                setTimeout(() => setAddressCopied(false), 1600);
              }}
              style={styles.fundAddressRow}
            >
              <Text style={styles.fundAddress}>{shortAddress(address)}</Text>
              <Ionicons
                name={addressCopied ? "checkmark" : "copy-outline"}
                size={15}
                color={addressCopied ? colors.success : colors.secondary}
              />
            </Pressable>
          </Card>
        )}

        {error && <Text style={styles.errorText}>{error}</Text>}
        {cannotSend && !blockingReason && phase === "form" && (
          <Text style={styles.hintText}>{cannotSend}</Text>
        )}
        {blockingReason && <Text style={styles.errorText}>{blockingReason}</Text>}

        <PillButton
          title={
            phase === "confirming"
              ? "Buying the stock…"
              : phase === "distributing"
                ? "Handing out the shares…"
                : splits > 1
                  ? `Create a ${splits}-winner link`
                  : usdValid
                    ? `Create ~${formatUsd(usd, 0)} ${stock.ticker} gift`
                    : "Create gift"
          }
          onPress={submit}
          loading={phase === "confirming" || phase === "distributing"}
          disabled={!!cannotSend}
        />
        <Text style={styles.footerNote}>
          {splits > 1
            ? `${splits} shares sit on Solana until each wallet claims one.`
            : "A fresh keypair holds the stock on Solana until the link is claimed."}
        </Text>
      </ScrollView>
    </SafeAreaView>
  );
}

/**
 * The swap's exact output is only known once it has landed, and the confirmation
 * call can time out on a transaction that succeeded, so the balance itself is
 * the thing worth waiting on.
 */
function memePresets(usdPrice: number | null): number[] {
  if (!usdPrice || usdPrice <= 0) return [1_000, 10_000, 100_000, 1_000_000];
  return USD_PRESETS.map((usd) => {
    const tokens = usd / usdPrice;
    if (tokens >= 1000) return Math.round(tokens);
    if (tokens >= 1) return Number(tokens.toPrecision(3));
    return Number(tokens.toPrecision(2));
  });
}

async function waitForBalanceAbove(
  owner: PublicKey,
  mint: PublicKey,
  tokenProgram: PublicKey,
  before: bigint,
): Promise<bigint> {
  const deadline = Date.now() + 90_000;
  while (Date.now() < deadline) {
    const now = await tokenBalance(getConnection(), owner, mint, tokenProgram);
    if (now > before) return now - before;
    await new Promise((resolve) => setTimeout(resolve, 1_000));
  }
  throw new Error("The swap did not arrive in time. Check the explorer before retrying.");
}

function trimNumber(value: number): string {
  return String(Number(value.toFixed(6)));
}

function readableError(error: unknown): string {
  if (!(error instanceof Error)) return "The transaction failed.";
  const first = error.message.split("\n")[0];
  if (/user rejected|denied|declined/i.test(first)) {
    return "You cancelled the transaction.";
  }
  if (/insufficient|not enough/i.test(first)) {
    return `Not enough ${NATIVE_SYMBOL} in that wallet to cover this.`;
  }
  if (/expired|block height exceeded|too long to confirm/i.test(first)) {
    return "The network took too long to confirm. Try sending again.";
  }
  return first;
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  scroll: { padding: 20, paddingBottom: 48, gap: 14 },
  screenTitle: {
    fontSize: 28,
    fontWeight: "700",
    letterSpacing: -0.8,
    color: colors.text,
    paddingTop: 10,
  },
  cardHeaderRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  perToken: { fontSize: 12, color: colors.faint },
  toggle: {
    flexDirection: "row",
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    padding: 2,
  },
  toggleItem: {
    paddingVertical: 5,
    paddingHorizontal: 12,
    borderRadius: 999,
  },
  toggleItemActive: { backgroundColor: colors.pillBg },
  toggleText: { fontSize: 12, fontWeight: "600", color: colors.secondary },
  toggleTextActive: { color: colors.pillText },
  toggleTextLocked: { color: colors.faint, opacity: 0.5 },
  amountUnit: { fontSize: 18, fontWeight: "600", color: colors.faint },
  convertedNote: { marginTop: 10, fontSize: 13, color: colors.secondary },
  winnersBody: {
    marginTop: 8,
    fontSize: 13,
    lineHeight: 19,
    color: colors.secondary,
  },
  linkRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  linkIndex: {
    width: 18,
    textAlign: "right",
    fontSize: 12,
    fontFamily: "Menlo",
    color: colors.faint,
  },
  linkText: { flex: 1, fontSize: 11, lineHeight: 15, color: colors.secondary },
  linkCopy: { padding: 4 },
  stockRow: { gap: 8, paddingVertical: 12 },
  stockChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.card,
    paddingVertical: 8,
    paddingHorizontal: 13,
  },
  stockChipSelected: {
    backgroundColor: colors.pillBg,
    borderColor: colors.accent,
  },
  stockChipText: { fontSize: 13, fontWeight: "600", color: colors.secondary },
  stockChipTextSelected: { color: colors.pillText },
  stockName: { fontSize: 12, color: colors.faint },
  amountRow: {
    flexDirection: "row",
    alignItems: "baseline",
    paddingVertical: 8,
  },
  amountCurrency: { fontSize: 30, fontWeight: "500", color: colors.faint },
  mintInput: {
    marginTop: 10,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    color: colors.text,
    fontSize: 13,
  },
  amountInput: {
    flex: 1,
    fontSize: 40,
    fontWeight: "600",
    letterSpacing: -1,
    color: colors.text,
    paddingVertical: 4,
    paddingLeft: 4,
  },
  chipRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginTop: 10,
  },
  quoteBox: {
    marginTop: 14,
    padding: 13,
    borderRadius: 14,
    backgroundColor: colors.bg,
    gap: 3,
  },
  quoteMuted: { fontSize: 13, color: colors.faint },
  quoteError: { fontSize: 13, color: colors.danger },
  quoteShares: { fontSize: 15, fontWeight: "600", color: colors.text },
  quoteMeta: { fontSize: 12, color: colors.secondary },
  fundCard: {
    backgroundColor: colors.accentSoft,
    borderColor: colors.accent,
    gap: 8,
  },
  fundTitle: { fontSize: 15, fontWeight: "700", color: colors.accent },
  fundBody: { fontSize: 13, lineHeight: 19, color: colors.secondary },
  fundAddressRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    alignSelf: "flex-start",
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 999,
    backgroundColor: colors.bg,
  },
  fundAddress: { fontSize: 13, fontFamily: "Menlo", color: colors.text },
  errorText: {
    fontSize: 13,
    color: colors.danger,
    backgroundColor: colors.dangerBg,
    borderRadius: 14,
    padding: 13,
    overflow: "hidden",
  },
  hintText: { fontSize: 13, color: colors.secondary },
  footerNote: {
    textAlign: "center",
    fontSize: 11,
    color: colors.faint,
  },
  doneHeader: { alignItems: "center", gap: 10, paddingTop: 26 },
  doneCheck: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: colors.success,
    alignItems: "center",
    justifyContent: "center",
  },
  doneTitle: {
    fontSize: 26,
    fontWeight: "700",
    letterSpacing: -0.6,
    color: colors.text,
  },
  doneSubtitle: {
    fontSize: 14,
    lineHeight: 20,
    color: colors.secondary,
    textAlign: "center",
    paddingHorizontal: 12,
  },
  doneCard: { gap: 12 },
  doneLink: { fontSize: 12, lineHeight: 17, color: colors.secondary },
  qrCenter: { alignItems: "center", paddingVertical: 6 },
  qrBox: {
    padding: 14,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    backgroundColor: "#ffffff",
  },
  txLink: {
    textAlign: "center",
    fontSize: 12,
    fontWeight: "600",
    color: colors.secondary,
    paddingVertical: 4,
  },
});
