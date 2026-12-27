import React, { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { Image } from "expo-image";
import { WEB_APP_URL } from "@/lib/config";
import { colors } from "@/lib/theme";

function stockLogoUrl(symbol: string): string {
  return `${WEB_APP_URL}/logos/${symbol}.png`;
}

type Props = {
  symbol: string;
  size?: number;
  /** Explicit logo URL (unlisted tokens). */
  src?: string | null;
};

export function StockLogo({ symbol, size = 28, src }: Props) {
  const [failed, setFailed] = useState(false);
  const uri = src ?? stockLogoUrl(symbol);

  if (failed) {
    return (
      <View
        style={[
          styles.fallback,
          { width: size, height: size, borderRadius: size / 2 },
        ]}
      >
        <Text style={[styles.fallbackText, { fontSize: size * 0.38 }]}>
          {symbol.slice(0, 1).toUpperCase()}
        </Text>
      </View>
    );
  }

  return (
    <View
      style={[
        styles.wrap,
        {
          width: size,
          height: size,
          borderRadius: size / 2,
        },
      ]}
    >
      <Image
        source={{ uri }}
        style={{ width: size, height: size, borderRadius: size / 2 }}
        contentFit="cover"
        transition={120}
        onError={() => setFailed(true)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    overflow: "hidden",
    backgroundColor: colors.card,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  fallback: {
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.accentSoft,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  fallbackText: {
    color: colors.accent,
    fontWeight: "700",
  },
});
