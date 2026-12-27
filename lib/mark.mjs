/**
 * The logo mark's geometry, defined once.
 *
 * A wrapped gift: rounded box, ribbon as a plus-shaped hole, bow on top.
 * The present you send, and the ribbon it travels in. Evenodd for the
 * ribbon cut, readable at 16px. Inherits currentColor.
 *
 * Shared by the React component and by scripts/build-brand-assets.mjs.
 */

export const MARK_VIEWBOX = '0 0 24 24'
export const MARK_FILL_RULE = 'evenodd'

export const MARK_PATHS = [
  // box + ribbon hole (one path so the plus stays empty at the crossing)
  'M6.4 9.4h11.2A1.7 1.7 0 0 1 19.3 11.1v8.6a1.7 1.7 0 0 1-1.7 1.7H6.4a1.7 1.7 0 0 1-1.7-1.7v-8.6A1.7 1.7 0 0 1 6.4 9.4zM11.25 9.4h1.5v5.35H19.3v1.5H12.75V21.4h-1.5v-5.15H4.7v-1.5h6.55z',
  // bow left
  'M12 8.05C11.1 7.9 7.35 8.35 5.5 6.25 3.7 4.2 5.2 2.15 7.55 2.65 9.85 3.15 11.2 5.5 12 8.05z',
  // bow right
  'M12 8.05C12.9 7.9 16.65 8.35 18.5 6.25 20.3 4.2 18.8 2.15 16.45 2.65 14.15 3.15 12.8 5.5 12 8.05z',
  // knot
  'M12 6.85a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3z',
]

/** Standalone SVG markup, for favicons and anything outside React. */
export function markSvg(color = 'currentColor') {
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${MARK_VIEWBOX}" fill="${color}" fill-rule="${MARK_FILL_RULE}">` +
    MARK_PATHS.map((d) => `<path d="${d}"/>`).join('') +
    `</svg>`
  )
}
