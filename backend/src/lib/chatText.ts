/**
 * The coach's reply made safe for a chat bubble. The apps render plain text
 * with **bold** and `code` only, and the model writes tables, headings and
 * rules now and then however firmly the prompt says not to. Those showed as
 * raw pipes, hashes and dashes, so they are rewritten here, on the server,
 * before the reply is saved: every client gets readable text.
 *
 *   | Drill | Sets |        →   - **Snatch pull**: 4 × 2 · 85% = 81 kg
 *   |-------|------|
 *   ### Cue                   →   **Cue**
 *   ---                       →   (dropped)
 *   *Finish tall*             →   Finish tall
 *
 * Bold, code, lists and line breaks are left alone.
 */

const cellsOf = (line: string) =>
  line.trim().replace(/^\||\|$/g, '').split('|').map(c => c.replace(/<br\s*\/?>/gi, '; ').trim())

const isTableRow = (line: string) => /^\s*\|.*\|\s*$/.test(line)
const isDivider = (line: string) => /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/.test(line)

export const toChatText = (text: string): string => {
  const lines = text.replace(/\r\n/g, '\n').split('\n')
  const out: string[] = []

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]

    if (isTableRow(line)) {
      // A header row is the one followed by a divider: dropped, the rows say enough
      if (isDivider(lines[i + 1] ?? '')) { i++; continue }
      const cells = cellsOf(line).filter(Boolean)
      if (cells.length === 0) continue
      const [first, ...rest] = cells
      const head = /^\*\*.*\*\*$/.test(first) ? first : `**${first}**`
      out.push(rest.length > 0 ? `- ${head}: ${rest.join(' · ')}` : `- ${first}`)
      continue
    }
    if (isDivider(line)) continue

    // Horizontal rules
    if (/^\s*([-*_])(\s*\1){2,}\s*$/.test(line)) continue

    // Headings become a bold line
    const heading = line.match(/^\s*#{1,6}\s+(.*?)\s*#*\s*$/)
    if (heading) {
      const title = heading[1].replace(/^\*\*(.*)\*\*$/, '$1')
      out.push(`**${title}**`)
      continue
    }

    // Single-star italics around a phrase lose their stars ("* item" bullets don't match)
    out.push(line.replace(/(^|[\s(“"])\*(?!\*)([^*\n]*[^*\s])\*(?!\*)/g, '$1$2').replace(/<br\s*\/?>/gi, '\n'))
  }

  // No runs of blank lines left behind by what was dropped
  return out.join('\n').replace(/\n{3,}/g, '\n\n').trim()
}
