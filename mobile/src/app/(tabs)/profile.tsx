import React, { useCallback, useEffect, useState } from "react";
import {
  Alert,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useFocusEffect } from "expo-router";
import * as Clipboard from "expo-clipboard";
import Constants from "expo-constants";
import Ionicons from "@expo/vector-icons/Ionicons";
import QRCode from "react-native-qrcode-svg";
import { PublicKey } from "@solana/web3.js";
import { withConnection } from "@/lib/chain";
import { FEE_BPS, NATIVE_SYMBOL, SOL_DECIMALS, WEB_APP_URL } from "@/lib/config";
import { getSolUsd } from "@/lib/prices";
import { useWallet } from "@/lib/wallet";
import { colors, formatUsd, shortAddress } from "@/lib/theme";
import { Card, PillButton, SectionLabel } from "@/components/ui";

const LINKS = [
  { label: WEB_APP_URL.replace(/^https:\/\//, ""), url: WEB_APP_URL },
];

export default function ProfileScreen() {
  const { address, revealSecret } = useWallet();
  const [solBalance, setSolBalance] = useState<bigint | null>(null);
  const [solUsd, setSolUsd] = useState<number | null>(null);
  const [copied, setCopied] = useState(false);
  const [revealedSeed, setRevealedSeed] = useState<string | null>(null);
  const [keyCopied, setKeyCopied] = useState(false);

  const load = useCallback(async () => {
    if (!address) return;
    const owner = new PublicKey(address);
    const [lamports, price] = await Promise.all([
      withConnection((conn) => conn.getBalance(owner)).catch(() => null),
      getSolUsd(),
    ]);
    setSolBalance(lamports === null ? null : BigInt(lamports));
    setSolUsd(price.ok ? price.usd : null);
  }, [address]);

  useEffect(() => {
    load();
  }, [load]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  async function copyAddress() {
    if (!address) return;
    await Clipboard.setStringAsync(address);
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  }

  function backupWallet() {
    Alert.alert(
      "Reveal backup seed?",
      "Anyone with this seed controls your funds. Only do this in private, and never share it.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Reveal seed",
          style: "destructive",
          onPress: async () => {
            const secret = await revealSecret();
            if (secret) setRevealedSeed(secret);
          },
        },
      ],
    );
  }

  async function copyKey() {
    if (!revealedSeed) return;
    await Clipboard.setStringAsync(revealedSeed);
    setKeyCopied(true);
    setTimeout(() => setKeyCopied(false), 1600);
  }

  const solNum =
    solBalance !== null ? Number(solBalance) / 10 ** SOL_DECIMALS : null;

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <Text style={styles.screenTitle}>Profile</Text>

        <Card style={styles.walletCard}>
          <SectionLabel>Your wallet</SectionLabel>
          {address && (
            <>
              <View style={styles.qrWrap}>
                <QRCode
                  value={address}
                  size={140}
                  color="#050505"
                  backgroundColor="#ffffff"
                />
              </View>
              <Pressable onPress={copyAddress} style={styles.addressRow}>
                <Text style={styles.addressText}>{shortAddress(address)}</Text>
                <Ionicons
                  name={copied ? "checkmark" : "copy-outline"}
                  size={15}
                  color={copied ? colors.success : colors.secondary}
                />
              </Pressable>
            </>
          )}
          <Text style={styles.balanceText}>
            {solNum !== null ? `${solNum.toFixed(5)} ${NATIVE_SYMBOL}` : "—"}
            {solNum !== null && solUsd !== null && (
              <Text style={styles.balanceUsd}>
                {"  "}
                {formatUsd(solNum * solUsd)}
              </Text>
            )}
          </Text>
          <Text style={styles.fundHint}>
            Fund by sending SOL on Solana to this address.
          </Text>
        </Card>

        <Card style={styles.backupCard}>
          <View style={styles.rowBetween}>
            <View style={styles.rowTextWrap}>
              <Text style={styles.rowTitle}>Back up wallet</Text>
              <Text style={styles.rowSub}>
                Your seed lives only on this device. Save the base58 seed
                somewhere safe.
              </Text>
            </View>
            <PillButton
              title="Back up"
              variant="secondary"
              onPress={backupWallet}
              style={styles.smallButton}
            />
          </View>
          {revealedSeed && (
            <View style={styles.keyBox}>
              <Text style={styles.keyText} selectable>
                {revealedSeed}
              </Text>
              <View style={styles.keyActions}>
                <PillButton
                  title={keyCopied ? "Copied" : "Copy seed"}
                  variant="secondary"
                  onPress={copyKey}
                  style={styles.smallButton}
                />
                <PillButton
                  title="Hide"
                  variant="ghost"
                  onPress={() => setRevealedSeed(null)}
                  style={styles.smallButton}
                />
              </View>
            </View>
          )}
        </Card>

        <Card style={styles.listCard}>
          {LINKS.map((link) => (
            <Pressable
              key={link.url}
              onPress={() => Linking.openURL(link.url)}
              style={styles.linkRow}
            >
              <Text style={styles.linkText}>{link.label}</Text>
              <Ionicons name="open-outline" size={15} color={colors.faint} />
            </Pressable>
          ))}
          <View style={styles.linkRow}>
            <Text style={styles.metaText}>Fees</Text>
            <Text style={styles.metaValue}>{(FEE_BPS / 100).toFixed(2)}%</Text>
          </View>
          <View style={[styles.linkRow, styles.lastRow]}>
            <Text style={styles.metaText}>Version</Text>
            <Text style={styles.metaValue}>
              {Constants.expoConfig?.version ?? "1.0.0"}
            </Text>
          </View>
        </Card>

        <Text style={styles.disclaimer}>
          Tokenized stocks on Solana provide economic exposure to the underlying
          stock — they are not shares and carry no shareholder rights. Your
          wallet is self-custodied: the seed lives only on this device, and
          Sharestock can never access or recover it.
        </Text>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  scroll: { padding: 20, paddingBottom: 40, gap: 14 },
  screenTitle: {
    fontSize: 28,
    fontWeight: "700",
    letterSpacing: -0.8,
    color: colors.text,
    paddingTop: 10,
  },
  walletCard: { alignItems: "center", gap: 12 },
  qrWrap: {
    padding: 12,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    backgroundColor: "#ffffff",
  },
  addressRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    paddingVertical: 6,
    paddingHorizontal: 14,
    borderRadius: 999,
    backgroundColor: colors.hairline,
  },
  addressText: { fontSize: 13, fontFamily: "Menlo", color: colors.text },
  balanceText: { fontSize: 18, fontWeight: "700", color: colors.text },
  balanceUsd: { fontSize: 14, fontWeight: "400", color: colors.secondary },
  fundHint: { fontSize: 12, color: colors.faint, textAlign: "center" },
  backupCard: { gap: 12 },
  rowBetween: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  rowTextWrap: { flex: 1, gap: 3 },
  rowTitle: { fontSize: 15, fontWeight: "600", color: colors.text },
  rowSub: { fontSize: 12, lineHeight: 17, color: colors.secondary, marginTop: 3 },
  smallButton: { paddingVertical: 10, paddingHorizontal: 16 },
  keyBox: {
    borderRadius: 14,
    backgroundColor: colors.bg,
    padding: 13,
    gap: 10,
  },
  keyText: { fontSize: 12, fontFamily: "Menlo", color: colors.text },
  keyActions: { flexDirection: "row", gap: 8 },
  listCard: { paddingVertical: 4 },
  linkRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 13,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.hairline,
  },
  lastRow: { borderBottomWidth: 0 },
  linkText: { fontSize: 14, fontWeight: "600", color: colors.text },
  metaText: { fontSize: 14, color: colors.secondary },
  metaValue: { fontSize: 13, color: colors.faint },
  disclaimer: {
    fontSize: 11,
    lineHeight: 16,
    color: colors.faint,
    textAlign: "center",
    paddingHorizontal: 8,
    paddingBottom: 8,
  },
});
