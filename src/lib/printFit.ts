/** Text fitting for the printed logbook's narrow cells. Widths are rounded
 *  up, so text that is said to fit does.
 *  Nothing is ever dropped silently: `cut` tells the caller to print the whole
 *  text on the remarks page. */
export interface FittedText {
  lines: string[]
  small: boolean
  cut: boolean
}

const ONE_LINE = 14.5
const TWO_LINE = 12

// Measured from Barlow Condensed Medium, in hundredths of an em, rounded up.
const WIDTHS = new Map(
  Object.entries({
    14: "'", 16: "|", 19: ",", 20: " `l", 21: ".;j", 22: "Ii", 24: ":", 26: "()", 27: "!1", 28: '"t', 29: "f", 30: "{}", 31: "r", 32: "-[]",
    37: "*/\\z", 39: "7sy", 40: "?_vx", 41: "FLZ^", 42: "23569ce", 43: "$8Sagko", 44: "+4<=>AEJTbdhnpqu", 45: "0QXY", 46: "BCGPRV", 47: "DKO",
    48: "HU~", 51: "N", 53: "M", 57: "&", 58: "w", 60: "#", 65: "W", 66: "m…", 76: "@", 78: "%",
  }).flatMap(([width, chars]) => [...chars].map((char) => [char, (Number(width) / 100) * 1.02] as const)),
)
// Accented letters are close to their plain forms; anything else may come from
// a wider fallback font.
const charWidth = (char: string) => WIDTHS.get(char) ?? (/[\u00c0-\u017f]/.test(char) ? 0.6 : 1)

export function textWidth(text: string, size: number): number {
  return [...text].reduce((sum, char) => sum + charWidth(char), 0) * size
}

export function fitText(value: string, width: number): FittedText {
  const text = value.trim().replace(/\s+/g, " ")
  if (textWidth(text, ONE_LINE) <= width) return { lines: [text], small: false, cut: false }
  const lines: string[] = []
  let line = ""
  for (const word of text.split(" ")) {
    const joined = line ? `${line} ${word}` : word
    if (textWidth(joined, TWO_LINE) <= width) { line = joined; continue }
    if (line) lines.push(line)
    line = ""
    // A single word wider than the cell is broken rather than clipped.
    for (const char of word) {
      if (textWidth(line + char, TWO_LINE) > width) { lines.push(line); line = "" }
      line += char
    }
  }
  if (line) lines.push(line)
  if (lines.length <= 2) return { lines, small: true, cut: false }
  let second = lines[1]
  while (second && textWidth(`${second}…`, TWO_LINE) > width) second = second.slice(0, -1).trimEnd()
  return { lines: [lines[0], `${second}…`], small: true, cut: true }
}
