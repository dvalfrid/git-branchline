import { expect, test } from 'claude-code/testing'

import type { Commit } from '../../types'
import { layoutGraph } from './layout'
import { compactCommits } from './compact'
import { MAX_SOURCE, ROW, edgePath, graphBand, graphSvg, metaChoices, pills, tooltip, wrap } from './svg'

const c = (id: string, parents: string, refs = '', subject = id): Commit => ({
  id,
  parents: parents.split(' ').filter(Boolean),
  date: '2026-11-19',
  author: 'Daniel',
  refs: refs.split(', ').filter(Boolean),
  subject,
})

test('decorations become pills: HEAD first, origin/HEAD dropped, local and remote copies merged', () => {
  expect(pills(['HEAD -> main', 'origin/main', 'origin/HEAD', 'tag: v1', 'feature/x', 'origin/only'])).toEqual([
    { text: 'HEAD', kind: 'head' },
    { text: 'main ⇅', kind: 'both' },
    { text: 'v1', kind: 'tag' },
    { text: 'feature/x', kind: 'branch' },
    { text: 'origin/only', kind: 'remote' },
  ])
})

test('hidden tags and remote branches are left out of the pills, and a local branch is then not marked synced', () => {
  const refs = ['HEAD -> main', 'origin/main', 'tag: v1', 'origin/only']
  const all = { author: true, date: true, tags: true, remotes: true }
  expect(pills(refs, { ...all, tags: false }).map(pill => pill.text)).toEqual(['HEAD', 'main ⇅', 'origin/only'])
  expect(pills(refs, { ...all, remotes: false })).toEqual([
    { text: 'HEAD', kind: 'head' },
    { text: 'main', kind: 'branch' },
    { text: 'v1', kind: 'tag' },
  ])
})

test('a row shows only the author and date chosen, and the tooltip keeps both', () => {
  const commit = { author: 'Lars', date: '2026-12-03', firstDate: '2026-11-30' }
  const all = { author: true, date: true, tags: true, remotes: true }
  expect(metaChoices(commit, { ...all, author: false })).toEqual(['2026-11-30 – 2026-12-03', '11-30 – 12-03', ''])
  expect(metaChoices(commit, { ...all, date: false })).toEqual(['Lars', ''])
  expect(metaChoices(commit, { ...all, author: false, date: false })).toEqual([''])
  const commits = [c('b', 'a', 'HEAD -> main, tag: v1', 'Subject'), c('a', '')]
  const { source } = graphSvg(commits, layoutGraph(commits, 'b'), { show: { ...all, author: false, date: false, tags: false } })
  expect(source.includes('text-anchor="end"')).toBe(false)
  expect(source.includes('>v1<')).toBe(false)
  expect(source.includes('Daniel: Subject')).toBe(true)
  // A commit whose only label is hidden gets the plain dot.
  const tagged = [c('b', 'a', 'tag: v1'), c('a', '')]
  const dot = (show: typeof all) => graphSvg(tagged, layoutGraph(tagged, 'b'), { show }).source.match(/<circle class="f\d+" cx="[\d.]+" cy="12" r="(\d+)"/)![1]
  expect(dot(all)).toBe('5')
  expect(dot({ ...all, tags: false })).toBe('4')
})

test('edge paths: straight, bend at the parent, bend at the child, open', () => {
  // lane x: 12 + lane*16 + 8 → lane 0 at 20, lane 1 at 36; row y: row*24 + 12.
  expect(edgePath(0, 3, 0, 0, 0, 999)).toBe('M20 12L20 84')
  expect(edgePath(0, 3, 1, 1, 0, 999)).toBe('M36 12L36 60C36 72 20 72 20 84')
  expect(edgePath(0, 3, 0, 1, 1, 999)).toBe('M20 12C20 24 36 24 36 36L36 84')
  expect(edgePath(0, 1, 0, 1, 1, 999)).toBe('M20 12C20 24 36 24 36 36')
  expect(edgePath(2, undefined, 1, 1, 1, 240)).toBe('M36 60L36 240')
})

test('the svg has a dot per commit, a path per edge, and escapes text', () => {
  const commits = [c('b', 'a', 'HEAD -> main', 'Fix <b> & "quotes"'), c('a', '')]
  const { source, rows, alt } = graphSvg(commits, layoutGraph(commits, 'b'), { headId: 'b' })
  expect(rows).toBe(2)
  expect(alt).toBe('Commit graph: 2 commits on 1 lane.')
  expect(source.startsWith('<svg xmlns="http://www.w3.org/2000/svg"')).toBe(true)
  expect(source).toContain(`height="${2 * ROW}"`)
  expect(source.match(/<circle class="f/g)).toHaveLength(2)
  expect(source.match(/<circle class="ring"/g)).toHaveLength(1)
  // One drawn line per edge (plus its wider, invisible hover twin).
  expect(source.match(/<path class="s/g)).toHaveLength(1)
  expect(source.match(/<path class="hl"/g)).toHaveLength(1)
  expect(source).toContain('Fix &lt;b&gt; &amp; &quot;quotes&quot;')
  expect(source).not.toContain('<b>')
})

test('a long history is cut to fit the source limit', () => {
  const commits = Array.from({ length: 400 }, (_, i) =>
    c(`c${i}`, i < 399 ? `c${i + 1}` : '', i % 5 === 0 ? `tag: v${i}, origin/branch-${i}` : '', 'x'.repeat(200)),
  )
  const graph = graphSvg(commits, layoutGraph(commits, 'c0'), { maxRows: 400 })
  expect(graph.source.length).toBeLessThanOrEqual(MAX_SOURCE)
  expect(graph.rows).toBeLessThan(400)
  expect(graph.alt).toContain(`the newest ${graph.rows} of 400 commits`)
})

test('hovering a row shows its commit, and a folded row lists its commits', () => {
  const commits = [c('d', 'c', 'HEAD -> main', 'Tip'), c('c', 'b'), c('b', 'a'), c('a', 'z'), c('z', 'y'), c('y', '')]
  const rows = compactCommits(commits)
  expect(rows.map(row => row.count ?? 1)).toEqual([1, 4, 1])

  expect(tooltip(rows[0]!)).toBe('d  2026-11-19  Daniel: Tip\n  HEAD -> main')
  expect(tooltip(rows[1]!).split('\n')).toEqual([
    '4 commits (Expand shows them in the graph)',
    'c  2026-11-19  Daniel: c',
    'b  2026-11-19  Daniel: b',
    'a  2026-11-19  Daniel: a',
    'z  2026-11-19  Daniel: z',
  ])

  const { source } = graphSvg(rows, layoutGraph(rows, 'd'))
  // Each row has its own card, shown while the pointer is on the row, and no
  // <title>: the app joins a title's lines into one long line.
  expect(source).toContain('<g class="tip t0">')
  expect(source).toContain('svg:has(.r0:hover) .t0')
  expect(source).not.toContain('<g class="r r0"><title>')
  // The folded row's list has no room in a drawing three rows high: a card
  // of one line over the row itself, and never the app's tooltip.
  const one = source.match(/<g class="tip t1">.*?<\/g>/)![0]
  expect((one.match(/class="tt"/g) ?? []).length).toBe(1)
  expect(one).toContain('4 commits')
  expect(source).not.toContain('<title>4 commits')
  expect(source).toContain('HEAD -&gt; main')

  // A long subject breaks inside the card, which stays inside the drawing.
  const long = [c('l', 'm', '', 'word '.repeat(60).trim()), ...Array.from({ length: 12 }, (_, i) => c(i === 0 ? 'm' : `m${i}`, i === 11 ? '' : `m${i + 1}`))]
  const narrow = graphSvg(long, layoutGraph(long, 'l'), { width: 300 }).source
  const card = narrow.match(/<g class="tip t0">.*?<\/g>/)![0]
  expect((card.match(/class="tt"/g) ?? []).length).toBeGreaterThan(1)
  for (const width of card.match(/width="(\d+)"/g) ?? []) expect(Number(width.slice(7, -1)) <= 300).toBe(true)
})

test('pills that would run into the author and date are counted instead', () => {
  const refs = Array.from({ length: 12 }, (_, i) => `feature/a-rather-long-branch-name-${i}`)
  const commits = [c('a', '', refs.join(', '))]
  const { source } = graphSvg(commits, layoutGraph(commits, 'a'), { width: 600 })
  const drawn = source.match(/class="pt"[^>]*>([^<]*)</g) ?? []
  expect(drawn.length).toBeLessThan(12)
  expect(source).toMatch(/>\+\d+</)
})

test('a band of the graph draws only its rows, clipped, and shows the part asked for', () => {
  const commits = [c('d', 'c'), c('c', 'b'), c('b', 'a'), c('a', '')]
  const layout = layoutGraph(commits, 'd')
  const source = graphBand(commits, layout, 4, { width: 600 }, { top: 2 * ROW, bottom: 4 * ROW }, { top: 2 * ROW, height: 2 * ROW })
  expect(source).toContain(`viewBox="0 ${2 * ROW} 600 ${2 * ROW}"`)
  expect(source).toContain(`<rect x="0" y="${2 * ROW}" width="600" height="${2 * ROW}"/>`)
  // Rows b and a, not d and c; the edge from c into b still runs into the band.
  expect(source).toContain('>b<')
  expect(source).not.toContain('>d<')
  expect(source).toContain('M20 36L20 60')
})

test('a narrow row shortens its author and date so no text runs into another', () => {
  expect(metaChoices({ author: 'Lars', date: '2026-12-03', firstDate: '2026-11-30' })).toEqual([
    'Lars · 2026-11-30 – 2026-12-03',
    '2026-11-30 – 2026-12-03',
    '11-30 – 12-03',
    '',
  ])
  const commits = [c('b', 'a', 'HEAD -> main', 'A subject of some length'), c('a', '')]
  const layout = layoutGraph(commits, 'b')
  const metaOf = (width: number) => {
    const { source } = graphSvg(commits, layout, { width })
    return [...source.matchAll(/text-anchor="end">([^<]*)</g)].map(m => m[1])
  }
  expect(metaOf(720)).toEqual(['Daniel · 2026-11-19', 'Daniel · 2026-11-19'])
  // The text starts at x 36 and keeps 12 characters for the subject.
  expect(metaOf(230)).toEqual(['2026-11-19', '2026-11-19'])
  expect(metaOf(180)).toEqual(['11-19', '11-19'])
  expect(metaOf(140)).toEqual([])
  // However narrow, the author and date start right of where the subject ends.
  for (const width of [140, 180, 230, 260, 720]) {
    const { source } = graphSvg(commits, layout, { width })
    for (const row of source.split('<g class="r">').slice(1)) {
      const subject = row.match(/<text class="(?:fg|dim)" x="([\d.]+)" y="[\d.]+">([^<]*)</)!
      const end = Number(subject[1]) + subject[2]!.length * 6.6
      const meta = row.match(/x="([\d.]+)" y="[\d.]+" text-anchor="end">([^<]*)</)
      if (meta) expect(Number(meta[1]) - meta[2]!.length * 6.6 >= end).toBe(true)
    }
  }
})

test('a long tooltip line breaks at spaces, the rest indented', () => {
  expect(wrap('short line')).toBe('short line')
  expect(wrap('aaa bbb ccc ddd', 8, '  ')).toBe('aaa bbb\n  ccc\n  ddd')
  // A word longer than a line is cut.
  expect(wrap('abcdefghij', 6, '  ').split('\n')).toEqual(['abcd', '  efgh', '  ij'])
  for (const part of wrap('x '.repeat(200)).split('\n')) expect(part.length <= 72).toBe(true)
})
