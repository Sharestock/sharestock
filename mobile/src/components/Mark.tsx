import React from "react";
import Svg, { Path } from "react-native-svg";
import { colors } from "@/lib/theme";

/**
 * Same geometry as web/lib/mark.mjs: a wrapped gift with a bow.
 */
const MARK_PATHS = [
  "M6.4 9.4h11.2A1.7 1.7 0 0 1 19.3 11.1v8.6a1.7 1.7 0 0 1-1.7 1.7H6.4a1.7 1.7 0 0 1-1.7-1.7v-8.6A1.7 1.7 0 0 1 6.4 9.4zM11.25 9.4h1.5v5.35H19.3v1.5H12.75V21.4h-1.5v-5.15H4.7v-1.5h6.55z",
  "M12 8.05C11.1 7.9 7.35 8.35 5.5 6.25 3.7 4.2 5.2 2.15 7.55 2.65 9.85 3.15 11.2 5.5 12 8.05z",
  "M12 8.05C12.9 7.9 16.65 8.35 18.5 6.25 20.3 4.2 18.8 2.15 16.45 2.65 14.15 3.15 12.8 5.5 12 8.05z",
  "M12 6.85a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3z",
];

export function BrandMark({
  size = 56,
  color = colors.text,
}: {
  size?: number;
  color?: string;
}) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fillRule="evenodd">
      {MARK_PATHS.map((d) => (
        <Path key={d} d={d} fill={color} />
      ))}
    </Svg>
  );
}
