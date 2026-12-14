// Draws the commit graph as one SVG document. Pure: layout and commits in,
// markup out. Colors follow the light or dark scheme through a media query,
// since the drawing is shown as an image and inherits no text color.

import type { GraphCommit } from './compact'
import type { Layout } from './layout'
import { edgeOwner, type Owners } from './owners'

export const ROW = 24
export const LANE = 16
export const PAD = 12
export const WIDTH = 720
/** The engine refuses an Svg source longer than this. */
export const MAX_SOURCE = 131_072
/** Rows drawn at most; edges to commits further down end at the bottom. */
export const MAX_ROWS = 150

const FONT = 12
const CHAR = 6.6
const RADIUS = 4

/** Lane colors that work in light and dark mode; lane 0 (main) is grey. */
export const LANE_COLORS = ['#5F5E5A', '#1D9E75', '#D85A30', '#7F77DD', '#D4537E', '#378ADD']

const STYLE = [
  `text{font-family:system-ui,-apple-system,'Segoe UI',sans-serif;font-size:${FONT}px}`,
  '.fg{fill:#2c2c2a}.dim{fill:#73726c}',
  '.pill{fill:#f1efe8;stroke:#b4b2a9}.pt{fill:#444441;font-size:10.5px}',
  '.head{fill:#FAEEDA;stroke:#BA7517}.ht{fill:#633806;font-weight:600;font-size:10.5px}',
  '.tag{fill:none;stroke:#888780;stroke-dasharray:2 2}.rem{fill:none}.both{stroke-width:1.5}',
  '.ring{fill:none;stroke:#BA7517;stroke-width:2}',
  '.hit{fill:transparent}.r:hover .hit{fill:#88878026}',
  '.hl{fill:none;stroke:transparent;stroke-width:10}.b{transition:opacity .12s}.bs:hover .b{opacity:.25}.bs .b:hover{opacity:1}',
  '.st{font-size:10.5px;font-style:italic}',
  '.tip{display:none;pointer-events:none}.tb{fill:#ffffff;stroke:#b4b2a9}.tt{fill:#2c2c2a;font-size:11px}',
  '.chip{fill:#378ADD26;stroke:#378ADD}.ct{fill:#378ADD;font-weight:600;font-size:10.5px}',
  ...LANE_COLORS.map((color, i) => `.s${i}{stroke:${color}}.f${i}{fill:${color}}`),
  '@media (prefers-color-scheme:dark){',
  '.fg{fill:#e8e6dc}.dim{fill:#a3a19a}',
  '.pill{fill:#2c2c2a;stroke:#5f5e5a}.pt{fill:#d3d1c7}',
  '.head{fill:#412402;stroke:#EF9F27}.ht{fill:#FAC775}',
  '.ring{stroke:#EF9F27}',
  '.tb{fill:#2c2c2a;stroke:#5f5e5a}.tt{fill:#e8e6dc}',
  '.s0{stroke:#9c9a92}.f0{fill:#9c9a92}',
  '}',
].join('')

export type GraphOptions = {
  /** Which branch each commit belongs to: colors and hover follow branches, not lanes. */
  owners?: Owners
  /** The checked-out commit, ringed. */
  headId?: string
  maxRows?: number
  width?: number
  /**
   * Draw Expand on a folded row and Fold on an expanded one's newest commit,
   * as a chip at the row's right end, its text kept clear of it.
   */
  chips?: boolean
  /**
   * Draw only what lies between these heights, in the graph's pixels: rows
   * whose middle is inside, and lines and tooltips clipped to it.
   */
  band?: { top: number; bottom: number }
  /** The part of the graph the drawing shows, if not its rows. */
  view?: { top: number; height: number }
  /**
   * Fill the width the drawing is given (the markup is 100% wide): the lanes,
   * pills and subjects are laid out in `width` from the left, while the
   * author, date and chips are held to the right edge, wherever it falls.
   */
  fill?: boolean
  /**
   * With fill: how far a row's pills and subject may run, past `width`, as
   * the pane may be wider than estimated. Where they reach the right column
   * they fade out under it rather than run into it.
   */
  reach?: number
  /** Which parts of a row are drawn; all of them when absent. The tooltip keeps everything. */
  show?: Shown
  /** With fill: the author and date's drawn character width, where the fade before them starts. */
  metaChar?: number
}

/** The parts of a graph row a person can hide: the subject and the lanes always show. */
export type Shown = { author: boolean; date: boolean; tags: boolean; remotes: boolean }
export const SHOW_ALL: Shown = { author: true, date: true, tags: true, remotes: true }

/** The label of a row's chip, if it has one. */
export const chipLabel = (commit: GraphCommit): string | undefined =>
  commit.count !== undefined ? 'Expand' : commit.unfolded !== undefined ? 'Fold' : undefined
/** Room a chip takes at a row's right end, in CSS pixels, its gap included. */
export const CHIP_ROOM = 56
/** Where a row's chip is drawn in a graph this wide: its left edge and width. */
export const chipBox = (label: string, width: number): { x: number; w: number } => {
  const w = Math.round(label.length * CHAR * 0.92 + 10) + 4
  return { x: width - PAD - w, w }
}

export type Graph = { source: string; rows: number; alt: string; width: number; height: number }

/** One band of a graph already laid out with graphSvg, as its own drawing. */
export const graphBand = (
  commits: GraphCommit[],
  layout: Layout,
  rows: number,
  options: GraphOptions,
  band: { top: number; bottom: number },
  view: { top: number; height: number },
): string => draw(commits, layout, rows, { ...options, band, view })

/**
 * The SVG for the first rows of the layout. Rows are dropped until the
 * source fits within MAX_SOURCE.
 */
export const graphSvg = (commits: GraphCommit[], layout: Layout, options: GraphOptions = {}): Graph => {
  let rows = Math.min(layout.rows.length, options.maxRows ?? MAX_ROWS)
  for (;;) {
    const source = draw(commits, layout, rows, options)
    if (source.length <= MAX_SOURCE || rows <= 1) {
      const lanes = layout.laneCount === 1 ? '1 lane' : `${layout.laneCount} lanes`
      const total = commits.reduce((sum, commit) => sum + (commit.count ?? 1), 0)
      const unit = total === commits.length ? 'commits' : `rows (${total} commits, quiet stretches folded)`
      const shown = rows < commits.length ? `the newest ${rows} of ${commits.length} ${unit}` : `${rows} ${unit}`
      const width = options.width ?? WIDTH
      return { source, rows, alt: `Commit graph: ${shown} on ${lanes}.`, width, height: Math.max(rows, 1) * ROW }
    }
    rows = Math.floor(rows * 0.8)
  }
}

const laneX = (lane: number) => PAD + lane * LANE + LANE / 2
const rowY = (row: number) => row * ROW + ROW / 2
const color = (lane: number) => lane % LANE_COLORS.length

const draw = (commits: GraphCommit[], layout: Layout, rows: number, options: GraphOptions, start = 0, end = rows, pad = 0): string => {
  const width = options.width ?? WIDTH
  const fullWidth = width
  const height = Math.max(rows, 1) * ROW
  const top = start * ROW - pad
  const shown = Math.max(end - start, 1) * ROW + 2 * pad
  const band = options.band
  const viewTop = options.view?.top ?? top
  const viewHeight = options.view?.height ?? shown
  const inBand = (row: number) => !band || (rowY(row) >= band.top && rowY(row) < band.bottom)
  const textX = PAD + layout.laneCount * LANE + 8
  const out: string[] = []
  const owners = options.owners
  const ids = layout.rows.map(row => ({ id: commits[row.row]!.id }))
  // A branch's color where owners are known, else its lane's.
  const edgeColor = (edge: Layout['edges'][number]) => {
    const owner = owners ? edgeOwner(edge, ids, owners) : undefined
    return owner !== undefined ? owners!.owners[owner]!.color : color(edge.viaLane)
  }
  const rowColor = (id: string, lane: number) => {
    const owner = owners?.ownerOf.get(id)
    return owner !== undefined ? owners!.owners[owner]!.color : color(lane)
  }

  const fill = options.fill === true
  // What sits at the right end of a row: with fill, drawn in a frame whose
  // origin is the right edge, so its x counts back from there.
  const right: string[] = []
  const atRight = (x: number) => (fill ? x - fullWidth : x)
  const toRight = (markup: string) => (fill ? right : out).push(markup)
  // With fill, each row's left part is masked where its right column starts:
  // a short fade, then nothing, counted back from the right edge.
  const extra = fill && options.reach !== undefined ? Math.max(0, options.reach - fullWidth) : 0
  const hides: string[] = []
  out.push(
    fill
      ? // As wide as the slot, never scaled: a pixel is a pixel at every width.
        `<svg xmlns="http://www.w3.org/2000/svg" width="100%" height="${viewHeight}">`
      : // "none": where the pane is narrower than the drawing, it is narrowed but
        // never made shorter, so its rows keep their height and the buttons laid
        // over it, counted in rows, stay on their chips on every screen.
        `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${viewHeight}" viewBox="0 ${viewTop} ${width} ${viewHeight}" preserveAspectRatio="none">`,
    `<style>${STYLE}</style>`,
  )
  if (fill) out.push(`<g transform="translate(0 ${-viewTop})">`)
  if (band) {
    out.push(
      `<defs><clipPath id="band"><rect x="0" y="${band.top}" width="${fill ? '100%' : width}" height="${band.bottom - band.top}"/></clipPath></defs>`,
      '<g clip-path="url(#band)">',
    )
  }

  // Lines and dots, one group per branch: hovering any part of a branch
  // brings it forward, dims the rest and names it.
  type Part = { edges: string[]; dots: string[] }
  const parts = new Map<number, Part>()
  const part = (key: number) => parts.get(key) ?? (parts.set(key, { edges: [], dots: [] }), parts.get(key)!)
  for (const edge of layout.edges) {
    if (edge.from >= rows) continue
    const to = edge.to !== undefined && edge.to < rows ? edge.to : undefined
    // Only the edges that cross this slice.
    if (rowY(edge.from) >= top + shown || (to === undefined ? height : rowY(to)) <= top) continue
    const d = edgePath(edge.from, to, edge.fromLane, edge.viaLane, edge.toLane, height)
    const key = owners ? (edgeOwner(edge, ids, owners) ?? -1) : -1
    part(key).edges.push(`<path class="s${edgeColor(edge)}" d="${d}"/><path class="hl" d="${d}"/>`)
  }
  for (const row of layout.rows.slice(start, end).filter(row => inBand(row.row))) {
    const commit = commits[row.row]!
    const x = laneX(row.lane)
    const y = rowY(row.row)
    const c = rowColor(commit.id, row.lane)
    const key = owners?.ownerOf.get(commit.id) ?? -1
    if (commit.count) {
      // A folded chain: a square instead of a dot.
      const side = RADIUS * 2 + 2
      part(key).dots.push(`<rect class="f${c}" x="${x - side / 2}" y="${y - side / 2}" width="${side}" height="${side}" rx="2"/>`)
    } else {
      // Larger where the row has a label drawn: a hidden tag or remote is none.
      const isLabelled = pills(commit.refs, options.show).length > 0
      part(key).dots.push(`<circle class="f${c}" cx="${x}" cy="${y}" r="${isLabelled ? RADIUS + 1 : RADIUS}"/>`)
    }
  }
  out.push('<g class="bs">')
  for (const [key, { edges, dots }] of parts) {
    const owner = key >= 0 ? owners?.owners[key] : undefined
    const title = owner ? `<title>${esc(owner.isTagOnly ? `${owner.name} (tag only, on no branch)` : owner.isMerged ? `${owner.name} (merged)` : owner.name)}</title>` : ''
    out.push(`<g class="b">${title}<g fill="none" stroke-width="2" stroke-linecap="round">${edges.join('')}</g>${dots.join('')}</g>`)
  }
  out.push('</g>')

  // Where each branch starts (its oldest commit drawn, when it has a parent),
  // a small label in its color: the name at the bottom of its line too.
  const tips: { row: number; source: string; isCut: boolean }[] = []
  const starts = new Map<string, { name: string; color: number }[]>()
  for (const owner of owners?.owners ?? []) {
    if (owner.color === 0 || owner.start === owner.tip) continue
    const startRow = layout.rows.findIndex(row => commits[row.row]!.id === owner.start)
    if (startRow < 0 || startRow >= rows || commits[layout.rows[startRow]!.row]!.parents.length === 0) continue
    starts.set(owner.start, [...(starts.get(owner.start) ?? []), { name: owner.name, color: owner.color }])
  }

  for (const row of layout.rows.slice(start, end).filter(row => inBand(row.row))) {
    const commit = commits[row.row]!
    const x = laneX(row.lane)
    const y = rowY(row.row)
    // A chip at the right end, like the HEAD pill; the row's text stops before it.
    const chip = options.chips ? chipLabel(commit) : undefined
    const width = chip ? fullWidth - CHIP_ROOM : fullWidth
    // Where the pills and the subject are laid out to; with fill, 8 px
    // closer to the right column than the 12 px gap metaSpace keeps.
    const textWidth = width + extra + (fill ? 8 : 0)
    if (chip) {
      const { x: cx, w } = chipBox(chip, fullWidth)
      toRight(`<rect class="chip" x="${atRight(cx)}" y="${y - 8}" width="${w}" height="16" rx="8"/>`)
      toRight(`<text class="ct" x="${atRight(cx + w / 2)}" y="${y + 3.5}" text-anchor="middle">${chip}</text>`)
    }
    if (commit.id === options.headId) out.push(`<circle class="ring" cx="${x}" cy="${y}" r="${RADIUS + 4}"/>`)
    // The row's hover area starts at the text, leaving the lanes to the branches.
    // The row's own tooltip, drawn at the end so it lies over every row: the
    // app's tooltip for a <title> joins its lines into one, as wide as it gets.
    // Where the drawing has no room for a card, the app's tooltip instead.
    const tip = tipCard(tooltip(commit), row.row, textX, width, band?.top ?? top, band ? band.bottom - band.top : shown)
    tips.push(tip)
    out.push(
      `<g class="r r${row.row}">${tip.source ? '' : `<title>${esc(tooltip(commit))}</title>`}`,
      `<rect class="hit" x="${textX - 4}" y="${row.row * ROW}" width="${fill ? '100%' : width - textX + 4}" height="${ROW}"/>`,
    )
    if (fill) out.push('<g mask="url(#cut)">')

    // Author and date at the right, shortened where the row is narrow so it
    // never runs into the subject or the lanes: the tooltip has them in full.
    const metas = metaChoices(commit, options.show)
    let choice = metas.findIndex(text => textX + SUBJECT_MIN + metaSpace(text) <= textWidth - PAD)
    if (choice < 0) choice = metas.length - 1
    let meta = metas[choice]!
    // Pills stop where the subject's minimum room would begin; the rest is counted.
    const pillLimit = textWidth - PAD - metaSpace(meta) - 8 * CHAR

    let cursor = textX
    const all = pills(commit.refs, options.show)
    for (const [index, ref] of all.entries()) {
      const w = pillWidth(ref.text)
      const left = all.length - index
      if (index > 0 && cursor + w > pillLimit) {
        const more = `+${left}`
        out.push(
          `<rect class="pill" x="${cursor}" y="${y - 8}" width="${pillWidth(more)}" height="16" rx="8"/>`,
          `<text class="pt" x="${cursor + 5}" y="${y + 3.5}">${more}</text>`,
        )
        cursor += pillWidth(more) + 4
        break
      }
      const cls =
        ref.kind === 'head' ? 'head' : ref.kind === 'tag' ? 'pill tag' : ref.kind === 'remote' ? 'pill rem' : ref.kind === 'both' ? 'pill both' : 'pill'
      const text = clip(ref.text, Math.max(4, Math.floor((pillLimit - cursor - 10) / (CHAR * 0.92))))
      const drawn = Math.min(w, pillWidth(text))
      out.push(
        `<rect class="${cls}" x="${cursor}" y="${y - 8}" width="${drawn}" height="16" rx="8"/>`,
        `<text class="${ref.kind === 'head' ? 'ht' : 'pt'}" x="${cursor + 5}" y="${y + 3.5}">${esc(text)}</text>`,
      )
      cursor += drawn + 4
    }
    for (const start of starts.get(commit.id) ?? []) {
      if (cursor > pillLimit) break
      const label = `↳ ${clip(start.name, Math.max(4, Math.floor((pillLimit - cursor) / (CHAR * 0.85)) - 2))}`
      out.push(`<text class="st f${start.color}" x="${cursor + 2}" y="${y + 4}">${esc(label)}</text>`)
      cursor += Math.round(label.length * CHAR * 0.85) + 8
    }
    // Pills can still reach further than planned: shorten the meta again.
    while (choice < metas.length - 1 && cursor + metaSpace(meta) > textWidth - PAD) meta = metas[++choice]!
    // With fill the subject is cut by the mask, not counted: it is laid out
    // at a narrow character width, so it runs on until the fade.
    const room = Math.floor((textWidth - PAD - metaSpace(meta) - cursor) / (fill ? FILL_CHAR : CHAR))
    out.push(`<text class="${commit.count ? 'dim' : 'fg'}" x="${cursor + 2}" y="${y + 4}">${esc(clip(commit.subject, room))}</text>`)
    if (fill) {
      out.push('</g>')
      // The meta's left edge, at its drawn character width; the row's text
      // fades out over the 10 px before a 6 px gap.
      const metaLeft = width - PAD - meta.length * (options.metaChar ?? META_CHAR)
      hides.push(
        `<rect x="${atRight(metaLeft - 16)}" y="${row.row * ROW}" width="10" height="${ROW}" fill="url(#fade)"/>`,
        `<rect x="${atRight(metaLeft - 6)}" y="${row.row * ROW}" width="${fullWidth}" height="${ROW}" fill="#000"/>`,
      )
    }
    if (meta) toRight(`<text class="dim" x="${atRight(width - PAD)}" y="${y + 4}" text-anchor="end">${esc(meta)}</text>`)
    out.push('</g>')
  }
  if (right.length > 0) out.push(`<svg x="100%" overflow="visible" pointer-events="none">${right.join('')}</svg>`)
  if (hides.length > 0) {
    out.push(
      '<defs><linearGradient id="fade"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#000"/></linearGradient>',
      `<mask id="cut" maskUnits="userSpaceOnUse" x="0" y="0" width="100%" height="${height}">`,
      `<rect x="0" y="0" width="100%" height="${height}" fill="#fff"/>`,
      `<svg x="100%" overflow="visible">${hides.join('')}</svg></mask></defs>`,
    )
  }
  // Shown while the pointer is on its row.
  if (tips.some(tip => tip.source)) out.push(`<style>${tips.filter(tip => tip.source).map(tip => `svg:has(.r${tip.row}:hover) .t${tip.row}`).join(',')}{display:inline}</style>`)
  out.push(...tips.map(tip => tip.source))
  if (band) out.push('</g>')
  if (fill) out.push('</g>')
  out.push('</svg>')
  return out.join('')
}

/** A tooltip's line height and the room around its text, in CSS pixels. */
const TIP_LINE = 15
const TIP_PAD = 6
/** A tooltip's character width at its 11 px text, a little generous. */
const TIP_CHAR = 6.2

/**
 * A row's tooltip as a card under the row, or over it where there is more
 * room above, from the row's text, as wide as its longest line and at most
 * to the drawing's right edge. Its lines break to fit, and what does not fit
 * the drawing ends in "…".
 */
const tipCard = (text: string, row: number, left: number, width: number, top: number, shown: number) => {
  const widest = Math.max(120, width - left - PAD)
  const columns = Math.max(16, Math.floor((widest - 2 * TIP_PAD) / TIP_CHAR))
  let lines = text.split('\n').flatMap(line => wrap(line, columns).split('\n'))
  // As wide as its longest line, up to the drawing's edge.
  const cardWidth = Math.min(widest, Math.ceil(Math.max(...lines.map(line => line.length)) * TIP_CHAR + 2 * TIP_PAD))
  const below = top + shown - (row + 1) * ROW
  const above = row * ROW - top
  const room = Math.floor((Math.max(below, above) - 2 * TIP_PAD - 2) / TIP_LINE)
  const isCut = lines.length > Math.max(1, room)
  // No room for two lines: a card of one line over the row itself, its
  // first line cut to fit, so the row still has a card of its own.
  if (room < 2 && isCut) {
    const first = text.split('\n')[0]!
    const line = first.length > columns ? `${first.slice(0, columns - 1)}…` : first
    const w = Math.min(widest, Math.ceil(line.length * TIP_CHAR + 2 * TIP_PAD))
    const y = row * ROW + 1
    return {
      row,
      isCut,
      source: `<g class="tip t${row}"><rect class="tb" x="${left}" y="${y}" width="${w}" height="${ROW - 2}" rx="6"/><text class="tt" x="${left + TIP_PAD}" y="${y + 15}" xml:space="preserve">${esc(line)}</text></g>`,
    }
  }
  if (isCut) lines = [...lines.slice(0, Math.max(1, room) - 1), '…']
  const height = lines.length * TIP_LINE + 2 * TIP_PAD
  const y = below >= height + 2 || below >= above ? (row + 1) * ROW + 1 : row * ROW - height - 1
  const texts = lines
    .map((line, i) => `<text class="tt" x="${left + TIP_PAD}" y="${y + TIP_PAD + 11 + i * TIP_LINE}" xml:space="preserve">${esc(line)}</text>`)
    .join('')
  return {
    row,
    isCut,
    source: `<g class="tip t${row}"><rect class="tb" x="${left}" y="${y}" width="${cardWidth}" height="${height}" rx="6"/>${texts}</g>`,
  }
}

/**
 * The path of one edge: a bend out of the child's lane into the lane it runs
 * in, straight down, and a bend into the parent's lane. An edge whose parent
 * is not drawn runs to the bottom.
 */
export const edgePath = (
  from: number,
  to: number | undefined,
  fromLane: number,
  viaLane: number,
  toLane: number,
  height: number,
): string => {
  const x1 = laneX(fromLane)
  const y1 = rowY(from)
  const xv = laneX(viaLane)
  const x2 = to === undefined ? xv : laneX(toLane)
  const y2 = to === undefined ? height : rowY(to)
  const half = ROW / 2

  if (to !== undefined && to - from === 1 && x1 !== x2) {
    return `M${x1} ${y1}C${x1} ${y1 + half} ${x2} ${y2 - half} ${x2} ${y2}`
  }
  let d = `M${x1} ${y1}`
  let y = y1
  if (x1 !== xv) {
    d += `C${x1} ${y1 + half} ${xv} ${y1 + half} ${xv} ${y1 + ROW}`
    y = y1 + ROW
  }
  if (x2 !== xv) {
    if (y2 - ROW > y) d += `L${xv} ${y2 - ROW}`
    d += `C${xv} ${y2 - half} ${x2} ${y2 - half} ${x2} ${y2}`
  } else if (y2 > y) {
    d += `L${x2} ${y2}`
  }
  return d
}

/** Ref prefixes drawn as remote branches. */
export const REMOTES = ['origin', 'upstream']

/** Tooltip lines shown on hover: one line per commit, folded rows listing theirs. */
export const TOOLTIP_LINES = 30

export const tooltip = (commit: GraphCommit): string => {
  const line = (c: { id: string; date: string; author: string; subject: string }) =>
    `${c.id}  ${c.date}  ${c.author}: ${c.subject}`
  if (!commit.members) return [line(commit), ...commit.refs.map(ref => `  ${ref}`)].join('\n')
  const shown = commit.members.slice(0, TOOLTIP_LINES).map(line)
  const rest = commit.members.length - shown.length
  return [`${commit.members.length} commits (Expand shows them in the graph)`, ...shown, ...(rest > 0 ? [`… and ${rest} more`] : [])].join('\n')
}

/** Characters on a tooltip card's line before it breaks, where the card has room. */
const TOOLTIP_WIDTH = 72

/**
 * One tooltip line broken at spaces into lines of at most `width` characters,
 * the later ones indented; a word longer than a line is cut.
 */
export const wrap = (text: string, width = TOOLTIP_WIDTH, indent = '    '): string => {
  if (text.length <= width) return text
  const lines: string[] = []
  let current = ''
  for (const word of text.split(/ +/)) {
    const room = width - (lines.length > 0 ? indent.length : 0)
    if (current && current.length + 1 + word.length > room) {
      lines.push(current)
      current = ''
    }
    let rest = word
    while (rest.length > width - indent.length) {
      if (current) {
        lines.push(current)
        current = ''
      }
      lines.push(rest.slice(0, width - indent.length))
      rest = rest.slice(width - indent.length)
    }
    current = current ? `${current} ${rest}` : rest
  }
  if (current || lines.length === 0) lines.push(current)
  return lines.map((part, i) => (i > 0 ? indent + part : part)).join('\n')
}

export type Pill = { text: string; kind: 'head' | 'branch' | 'remote' | 'both' | 'tag' }

/** Room kept for a row's subject before its author and date are shortened. */
const SUBJECT_MIN = 12 * CHAR
/** With fill: a subject's character width at its narrowest, so it reaches the fade. */
const FILL_CHAR = 4.4
/** The author and date's character width as drawn (dim 12 px text, digits and names), measured. */
const META_CHAR = 6

/**
 * A row's author and date, longest first: `Lars · 2026-11-01`, the date
 * alone, the date without its year (`11-01`), and nothing. A folded row's
 * date is its first and last commit's.
 */
export const metaChoices = (commit: Pick<GraphCommit, 'author' | 'date' | 'firstDate'>, shown: Shown = SHOW_ALL): string[] => {
  const span = (from: string | undefined, to: string) => (from && from !== to ? `${from} – ${to}` : to)
  const dates = span(commit.firstDate, commit.date)
  const short = span(commit.firstDate?.slice(5), commit.date.slice(5))
  if (!shown.date) return shown.author ? [commit.author, ''] : ['']
  return shown.author ? [`${commit.author} · ${dates}`, dates, short, ''] : [dates, short, '']
}

/** The width a meta text takes at the right of a row, with the gap before it. */
const metaSpace = (meta: string): number => (meta ? meta.length * CHAR + 12 : 0)

const pillWidth = (text: string): number => Math.round(text.length * CHAR * 0.92 + 10)

/**
 * `HEAD -> main, origin/main, tag: v1` decorations as pills, HEAD first. A
 * local branch and its remote copy on the same commit become one `both` pill
 * (`main ⇅`). Tags and remote branches are left out where `shown` hides them,
 * and a local branch is then never marked `both`.
 */
export const pills = (refs: string[], shown: Shown = SHOW_ALL): Pill[] => {
  const raw = rawPills(refs).filter(pill => (pill.kind !== 'tag' || shown.tags) && (pill.kind !== 'remote' || shown.remotes))
  if (!shown.remotes) return raw
  const locals = new Set(raw.filter(pill => pill.kind === 'branch').map(pill => pill.text))
  const synced = new Set(
    raw
      .filter(pill => pill.kind === 'remote')
      .map(pill => pill.text.slice(pill.text.indexOf('/') + 1))
      .filter(name => locals.has(name)),
  )
  return raw.flatMap((pill): Pill[] => {
    if (pill.kind === 'remote' && synced.has(pill.text.slice(pill.text.indexOf('/') + 1))) return []
    if (pill.kind === 'branch' && synced.has(pill.text)) return [{ text: `${pill.text} ⇅`, kind: 'both' }]
    return [pill]
  })
}

const rawPills = (refs: string[]): Pill[] =>
  refs.flatMap((ref): Pill[] => {
    if (ref.startsWith('HEAD -> ')) return [{ text: 'HEAD', kind: 'head' }, { text: ref.slice(8), kind: 'branch' }]
    if (ref === 'HEAD') return [{ text: 'HEAD', kind: 'head' }]
    if (ref.startsWith('tag: ')) return [{ text: ref.slice(5), kind: 'tag' }]
    if (ref.endsWith('/HEAD')) return []
    return [{ text: ref, kind: REMOTES.some(remote => ref.startsWith(`${remote}/`)) ? 'remote' : 'branch' }]
  })

const clip = (text: string, room: number): string =>
  room <= 1 ? '' : text.length <= room ? text : `${text.slice(0, room - 1)}…`

// Control characters are refused in an Svg source; the rest is escaped.
const esc = (text: string): string =>
  text
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
