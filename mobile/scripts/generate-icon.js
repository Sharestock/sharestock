/**
 * One-off generator for the Stockgift app icon set.
 * Renders the brand mark (gold on ink) with sharp.
 *
 * Run: node scripts/generate-icon.js
 * (Falls back to the sharp install in ../web if not local.)
 */
const path = require("path");

let sharp;
try {
  sharp = require("sharp");
} catch {
  sharp = require(path.join(__dirname, "..", "..", "node_modules", "sharp"));
}

const MARK_PATHS = [
  "M6.4 9.4h11.2A1.7 1.7 0 0 1 19.3 11.1v8.6a1.7 1.7 0 0 1-1.7 1.7H6.4a1.7 1.7 0 0 1-1.7-1.7v-8.6A1.7 1.7 0 0 1 6.4 9.4zM11.25 9.4h1.5v5.35H19.3v1.5H12.75V21.4h-1.5v-5.15H4.7v-1.5h6.55z",
  "M12 8.05C11.1 7.9 7.35 8.35 5.5 6.25 3.7 4.2 5.2 2.15 7.55 2.65 9.85 3.15 11.2 5.5 12 8.05z",
  "M12 8.05C12.9 7.9 16.65 8.35 18.5 6.25 20.3 4.2 18.8 2.15 16.45 2.65 14.15 3.15 12.8 5.5 12 8.05z",
  "M12 6.85a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3z",
];
const INK = "#f4f6f8";
const GREEN = "#2563eb";
const OUT = path.join(__dirname, "..", "assets", "images");

function markSvg({ size, markRatio, markColor, background }) {
  const markSize = size * markRatio;
  const offset = (size - markSize) / 2;
  const scale = markSize / 24;
  const bg = background
    ? `<rect width="${size}" height="${size}" fill="${background}"/>`
    : "";
  const paths = MARK_PATHS.map((d) => `<path d="${d}" fill="${markColor}"/>`).join("");
  return Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" fill-rule="evenodd">` +
      bg +
      `<g transform="translate(${offset} ${offset}) scale(${scale})">${paths}</g>` +
      `</svg>`,
  );
}

async function main() {
  // Main icon: gold mark on ink, matching the X profile picture.
  await sharp(markSvg({ size: 1024, markRatio: 0.58, markColor: GREEN, background: INK }))
    .png()
    .toFile(path.join(OUT, "icon.png"));

  // Android adaptive foreground: mark alone; the shell provides the ink background.
  await sharp(markSvg({ size: 1024, markRatio: 0.42, markColor: GREEN }))
    .png()
    .toFile(path.join(OUT, "android-icon-foreground.png"));

  // Monochrome for themed icons.
  await sharp(markSvg({ size: 1024, markRatio: 0.42, markColor: "#ffffff" }))
    .png()
    .toFile(path.join(OUT, "android-icon-monochrome.png"));

  // Splash: ink mark on transparent, shown on the cream splash background.
  await sharp(markSvg({ size: 512, markRatio: 0.8, markColor: "#2563eb" }))
    .png()
    .toFile(path.join(OUT, "splash-icon.png"));

  await sharp(markSvg({ size: 48, markRatio: 0.62, markColor: GREEN, background: INK }))
    .png()
    .toFile(path.join(OUT, "favicon.png"));

  console.log("icons written to", OUT);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
