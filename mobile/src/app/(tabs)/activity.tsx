import React, { useCallback, useState } from "react";
import {
  Linking,
  Pressable,
  RefreshControl,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import Ionicons from "@expo/vector-icons/Ionicons";
import { EXPLORER_URL } from "@/lib/config";
import {
  loadReceivedClaims,
  loadSentGifts,
  type ReceivedClaim,
  type SentGift,
} from "@/lib/storage";
import { colors, formatUsd } from "@/lib/theme";
import { Card, SectionLabel } from "@/components/ui";
import { StockLogo } from "@/components/StockLogo";

export default function ActivityScreen() {
  const router = useRouter();
  const [sent, setSent] = useState<SentGift[]>([]);
  const [received, setReceived] = useState<ReceivedClaim[]>([]);
  const [refreshing, setRefreshing] = useState(false);

  const loadLocal = useCallback(async () => {
    const [s, r] = await Promise.all([loadSentGifts(), loadReceivedClaims()]);
    setSent(s);
    setReceived(r);
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadLocal();
    }, [loadLocal]),
  );

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await loadLocal();
    setRefreshing(false);
  }, [loadLocal]);

  function openSent(drop: SentGift) {
    router.push({ pathname: "/claim", params: { link: drop.link } });
  }

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <ScrollView
        contentContainerStyle={styles.scroll}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={colors.accent}
          />
        }
      >
        <Text style={styles.screenTitle}>Activity</Text>

        <SectionLabel style={styles.sectionLabel}>Sent</SectionLabel>
        <Card style={styles.listCard}>
          {sent.length === 0 && (
            <Text style={styles.empty}>
              Gifts you send will show up here. Open one to share it or take it
              back.
            </Text>
          )}
          {sent.map((drop) => (
            <View key={drop.txSig} style={styles.row}>
              <StockLogo symbol={drop.symbol} size={34} />
              <View style={styles.rowText}>
                <Text style={styles.rowTitle}>
                  {formatUsd(drop.usd, 0)} {drop.ticker}
                </Text>
                <Text style={styles.rowSub}>
                  {new Date(drop.createdAt).toLocaleDateString()}
                </Text>
              </View>
              <Pressable
                onPress={() => Share.share({ message: drop.link })}
                style={styles.iconBtn}
              >
                <Ionicons name="share-outline" size={16} color={colors.secondary} />
              </Pressable>
              <Pressable onPress={() => openSent(drop)} style={styles.iconBtn}>
                <Ionicons name="link-outline" size={16} color={colors.secondary} />
              </Pressable>
            </View>
          ))}
        </Card>

        <SectionLabel style={styles.sectionLabel}>Received</SectionLabel>
        <Card style={styles.listCard}>
          {received.length === 0 && (
            <Text style={styles.empty}>Gifts you claim will show up here.</Text>
          )}
          {received.map((claim) => (
            <View key={claim.txSig} style={styles.row}>
              <StockLogo symbol={claim.symbol} size={34} />
              <View style={styles.rowText}>
                <Text style={styles.rowTitle}>
                  {claim.amountText} {claim.ticker}
                </Text>
                <Text style={styles.rowSub}>
                  {new Date(claim.claimedAt).toLocaleDateString()}
                </Text>
              </View>
              <Pressable
                onPress={() =>
                  Linking.openURL(`${EXPLORER_URL}/tx/${claim.txSig}`)
                }
                style={styles.iconBtn}
              >
                <Ionicons name="open-outline" size={16} color={colors.secondary} />
              </Pressable>
            </View>
          ))}
        </Card>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  scroll: { padding: 20, paddingBottom: 40, gap: 10 },
  screenTitle: {
    fontSize: 28,
    fontWeight: "700",
    letterSpacing: -0.8,
    color: colors.text,
    paddingTop: 10,
    paddingBottom: 6,
  },
  sectionLabel: { marginTop: 8, marginLeft: 4 },
  listCard: { paddingVertical: 6 },
  empty: { paddingVertical: 14, fontSize: 13, color: colors.faint },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 13,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.hairline,
  },
  rowText: { flex: 1, gap: 2 },
  rowTitle: { fontSize: 15, fontWeight: "600", color: colors.text },
  rowSub: { fontSize: 12, color: colors.faint },
  iconBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center",
  },
});
