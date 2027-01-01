import { expect, test, type Engine } from 'claude-code/testing'
import type { CommandRunInput, On, ProcessRunResult, RenderSurface } from 'claude-code'

import { FS, RS } from './core/git'

const PANE = {
  plugin: 'git-branchline',
  component: 'Pane',
  requestId: 'branchline',
  props: {
    title: 'Branchline',
    isFocused: false,
    bodyColumns: 80,
    placement: 'dock',
    scroll: { offset: 0, bodyRows: 30 },
    view: {},
  },
} as const

const row = (...fields: string[]) => fields.join(FS)

/** The pane's drawings, without the invisible strip that sets the toolbar's width. */
const drawings = async (ui: { findAll: (query: { type: string }) => Promise<{ props: any }[]> }) =>
  (await ui.findAll({ type: 'Svg' })).filter(svg => !String((svg.props as { source?: string }).source).includes('class="toolbar-width"'))

// The test kit runs without the DOM or Node's globals.
declare const setTimeout: (callback: (value?: unknown) => void, ms: number) => unknown

/** `/branchline` as typed at the prompt. */
const BRANCHLINE: CommandRunInput = {
  command: 'branchline',
  args: '',
  origin: { kind: 'composer' },
  presentation: { isFullscreen: true, columns: 120 },
}

/** What `$.process.run` hands back for a git call. */
const ran = (exitCode: number, stdout: string, stderr = ''): ProcessRunResult => ({
  exitCode,
  stdout,
  stderr,
  isStdoutTruncated: false,
  isStderrTruncated: false,
})

/** YYYY-MM-DD this many days before today: 'active' depends on how recent a branch is. */
const daysAgo = (days: number): string => {
  const date = new Date(Date.now() - days * 86_400_000)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}
const MAIN_DATE = daysAgo(1)
const FEATURE_DATE = daysAgo(2)
const CMS_DATE = daysAgo(9)

/** A small repo: main (HEAD), an open feature, a stale branch, a merged remote-only branch, a tag. */
const fakeGit = (argv: readonly string[]): ProcessRunResult => {
  const ok = (stdout: string) => ran(0, stdout)
  const args = argv.join(' ')
  if (args === 'git rev-parse --show-toplevel') return ok('D:/Development/demo\n')
  if (args.includes('symbolic-ref')) return ok('origin/main\n')
  if (args.includes('ahead-behind:origin/main')) {
    return ok(
      [
        row('refs/heads/main', '0 0'),
        row('refs/heads/feature/x', '2 1'),
        row('refs/heads/old', '3 40'),
        row('refs/remotes/origin/HEAD', '0 0'),
        row('refs/remotes/origin/main', '0 0'),
        row('refs/remotes/origin/cms', '0 5'),
      ].join('\n') + '\n',
    )
  }
  if (args.includes('for-each-ref')) {
    return ok(
      [
        row('refs/heads/main', 'a1', 'origin/main', MAIN_DATE, '*'),
        row('refs/heads/feature/x', 'b2', '', FEATURE_DATE, ' '),
        row('refs/heads/old', 'c3', '', '2026-01-01', ' '),
        row('refs/remotes/origin/HEAD', 'a1', '', MAIN_DATE, ' '),
        row('refs/remotes/origin/main', 'a1', '', MAIN_DATE, ' '),
        row('refs/remotes/origin/cms', 'd4', '', CMS_DATE, ' '),
        row('refs/tags/v1', 'a1', '', '2026-11-01', ' '),
      ].join('\n') + '\n',
    )
  }
  if (args.includes(' log ')) {
    return ok(
      row('a1', 'e5', '2026-11-18', 'Daniel', 'HEAD -> main, origin/main, tag: v1', 'Add pane') +
        RS +
        '\n' +
        row('e5', '', '2026-11-01', 'Daniel', '', 'First') +
        RS +
        '\n',
    )
  }
  return ran(1, '', `unexpected: ${args}`)
}

test('/branchline says so when the app shows no pane', async ($, on) => {
  on('command.register', () => ({ value: { command: 'branchline' } }))
  on('ui.open', () => ({ value: { isPlaced: false, reason: 'no surface is attached' } }))
  on('process.run', (_, e) => ({ value: fakeGit(e.argv) }))

  const { text } = await $.command.run(BRANCHLINE)
  expect(text).toBe('Branchline read the history, but this app shows no pane here (no surface is attached). /branchline graph and /branchline branches show it as text in the chat.')
})

test('/branchline graph and branches answer the history as text in the chat', async ($, on) => {
  on('command.register', () => ({ value: { command: 'branchline' } }))
  on('ui.open', () => ({ value: { isPlaced: false, reason: 'no surface is attached' } }))
  on('process.run', (_, e) => ({ value: fakeGit(e.argv) }))

  const graph = await $.command.run({ ...BRANCHLINE, args: 'graph' })
  expect(graph.text).toContain('```text')
  expect(graph.text).toContain('HEAD -> main')
  const branches = await $.command.run({ ...BRANCHLINE, args: ' Branches ' })
  expect(branches.text).toMatch(/\* main /)
  const unknown = await $.command.run({ ...BRANCHLINE, args: 'tree' })
  expect(unknown.text).toContain('Unknown: tree.')
})

test('the pane shows the branches in groups, on every surface', async ($, on) => {
  on('command.register', () => ({ value: { command: 'branchline' } }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('process.run', (_, e) => ({ value: fakeGit(e.argv) }))

  const { text } = await $.command.run(BRANCHLINE)
  expect(text).toBe('Branchline opened its pane with the latest history.')

  for (const surface of ['terminal', 'desktop', 'vscode', 'mobile'] as const) {
    const ui = await $.ui.mount({ ...PANE, surface })

    const headline = await ui.find({ type: 'Markdown', text: /demo/ })
    expect(headline?.text).toContain('HEAD `main`')
    expect(headline?.text).toContain('compared with `origin/main`')

    // The Graph tab first: the graph where the surface draws SVG.
    expect((await ui.find({ key: 'tab-graph' }))?.props.variant).toBe('primary')
    const svg = await drawings(ui).then(found => found[0])
    expect(svg !== undefined).toBe(surface === 'desktop' || surface === 'vscode')
    // As wide as the pane (no width given, the markup 100%), at its full height, never scaled.
    if (svg) expect([svg.props.width, svg.props.height]).toEqual([undefined, 2 * 24])
    if (svg) expect(svg.props.source).toContain('width="100%"')

    // The Branches tab: groups in order, old local branches folded away.
    await ui.press({ key: 'tab-branches' })
    expect((await ui.find({ key: 'tab-branches' }))?.text).toBe('Branches (4)')
    const headers = (await ui.findAll({ type: 'Button' })).map(button => button.text).filter(text => /^[▾▸]/.test(text))
    expect(headers).toEqual(['▾ Active (2)', '▾ Remote only (1)', '▸ Old local (1)'])

    if (surface === 'terminal') {
      // No SVG there: the groups are Markdown tables.
      const tables = (await ui.findAll({ type: 'Markdown', text: /\| Branch \|/ })).map(table => table.text.split('\n').slice(2))
      expect(tables).toEqual([
        [`| **\`main\`** | ${MAIN_DATE} | – | – | HEAD · base |`, `| \`feature/x\` | ${FEATURE_DATE} | 1 | 2 | open |`],
        [`| \`origin/cms\` | ${CMS_DATE} | 5 | 0 | merged · remote only |`],
      ])
    } else {
      const lists = (await drawings(ui)).map(list => (list.props as { alt: string }).alt)
      // One drawn row per branch, each with its open button.
      expect(lists).toEqual(['1 branch: main (base).', '1 branch: feature/x (open).', '1 branch: origin/cms (merged).'])
      expect(await ui.find({ key: 'open-feature/x' })).toBeDefined()
    }
    await ui.press({ key: 'tab-graph' })
    await ui.unmount()
  }
})

test('a group header folds its branches away and back', async ($, on) => {
  on('command.register', () => ({ value: { command: 'branchline' } }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('process.run', (_, e) => ({ value: fakeGit(e.argv) }))
  await $.command.run(BRANCHLINE)
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  await ui.press({ key: 'tab-branches' })
  const lists = async () => (await drawings(ui)).map(list => (list.props as { alt: string }).alt)

  expect(await lists()).toHaveLength(3)
  await ui.press({ key: 'toggle-old' })
  expect((await lists())[3]).toBe('1 branch: old (stale).')

  await ui.press({ key: 'toggle-active' })
  expect((await lists()).some(alt => alt.includes('feature/x'))).toBe(false)
  expect((await ui.find({ key: 'toggle-active' }))?.text).toBe('▸ Active (2)')
  await ui.unmount()
})
test('a folder outside git says so', async ($, on) => {
  on('command.register', () => ({ value: { command: 'branchline' } }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('process.run', () => ({ value: ran(128, '', 'fatal: not a git repository') }))

  await $.command.run(BRANCHLINE)
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  expect((await ui.find({ type: 'Text' }))?.text).toBe("This session's folder is not a Git repository.")
  await ui.unmount()
})

test('before the first read the pane says it is reading', async $ => {
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  expect((await ui.find({ type: 'Text' }))?.text).toBe('Reading the repository…')
  await ui.unmount()
})

test('quiet stretches fold when they do not fit, and one expands with a press', async ($, on) => {
  // Below the tip, seven quiet commits fold into one square; the root (no parent) stays.
  const log =
    Array.from({ length: 9 }, (_, i) =>
      row(`c${i}`, i < 8 ? `c${i + 1}` : '', '2026-11-01', 'Lars', i === 0 ? 'HEAD -> main' : '', `edit ${i}`),
    ).join(RS + '\n') + RS
  on('command.register', () => ({ value: { command: 'branchline' } }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('process.run', (_, e) => {
    const args = e.argv.join(' ')
    if (args.includes(' log ')) return { value: ran(0, log) }
    if (args.includes('ahead-behind')) return { value: ran(0, row('refs/heads/main', '0 0')) }
    if (args.includes('for-each-ref')) {
      return { value: ran(0, row('refs/heads/main', 'c0', '', '2026-11-01', '*')) }
    }
    if (args.includes('symbolic-ref')) return { value: ran(1, '') }
    return { value: fakeGit(e.argv) }
  })

  await $.command.run(BRANCHLINE)

  // A tall pane has room for all nine: nothing folds.
  const tall = await $.ui.mount({ ...PANE, surface: 'desktop' })
  expect(((await drawings(tall).then(found => found[0]))?.props as { alt: string }).alt).toBe('Commit graph: 9 commits on 1 lane.')
  await tall.unmount()

  // A short pane folds by itself.
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop', props: { ...PANE.props, scroll: { offset: 0, bodyRows: 10 } } })
  // The graph is its first Svg and, from each chip down, the Svg of the
  // float that holds that chip's invisible button.
  const graph = async () => {
    const svgs = (await drawings(ui)).map(svg => svg.props as { alt: string; source: string })
    // The graph's rows above the first chip, and each float's rows from its chip down.
    return { alt: svgs[0]!.alt, source: svgs.map(svg => svg.source).join('') }
  }
  expect((await graph()).alt).toBe('Commit graph: 3 rows (9 commits, quiet stretches folded) on 1 lane.')
  // Expand is drawn in the graph as a chip, the row's text kept clear of it.
  expect((await graph()).source).toContain('7 commits')
  expect((await graph()).source).toContain('class="chip"')
  expect((await graph()).source).toContain('>Expand</text>')
  // Over it lies an invisible button, a line of text that takes no room.
  const expand = (await ui.find({ key: 'expand-c1' }))!
  expect([expand.props.plain, expand.text]).toEqual([true, 'Expand'])

  // Expand shows that stretch's commits, with Fold on its newest.
  await ui.press({ key: 'expand-c1' })
  expect((await graph()).alt).toBe('Commit graph: 9 commits on 1 lane.')
  expect((await graph()).source).toContain('>Fold</text>')
  expect(await ui.find({ key: 'fold-c1' })).toBeDefined()

  // Fold puts it back.
  await ui.press({ key: 'fold-c1' })
  expect((await graph()).alt).toBe('Commit graph: 3 rows (9 commits, quiet stretches folded) on 1 lane.')
  await ui.unmount()

  // VS Code lays floats out in the flow, so there the graph is stacked
  // slices with nothing floating, and Expand is a visible button beside its row.
  const code = await $.ui.mount({ ...PANE, surface: 'vscode', props: { ...PANE.props, scroll: { offset: 0, bodyRows: 10 } } })
  const slices = (await drawings(code)).map(svg => svg.props as { alt: string; height: number; source: string })
  expect(slices.map(svg => svg.height)).toEqual([24, 24, 24])
  expect(slices[0]!.alt).toBe('Commit graph: 3 rows (9 commits, quiet stretches folded) on 1 lane.')
  expect(slices.map(svg => svg.source).join('')).toContain('7 commits')
  expect(slices.map(svg => svg.source).join('')).not.toContain('class="chip"')
  expect((await code.find({ key: 'expand-c1' }))?.text).toBe('Expand')
  await code.press({ key: 'expand-c1' })
  expect((await drawings(code))[0]!.props.alt).toBe('Commit graph: 9 commits on 1 lane.')
  expect((await code.find({ key: 'fold-c1' }))?.text).toBe('Fold')
  await code.press({ key: 'fold-c1' })
  await code.unmount()

  // A narrow pane (36 cells, about 254 px of body): the graph fills it, its
  // chips held to the right edge, counted back from it.
  const narrow = await $.ui.mount({ ...PANE, surface: 'desktop', props: { ...PANE.props, bodyColumns: 36, scroll: { offset: 0, bodyRows: 10 } } })
  const narrowSource = (await drawings(narrow)).map(svg => (svg.props as { source: string }).source).join('')
  expect(narrowSource).toContain('<svg x="100%" overflow="visible" pointer-events="none">')
  expect(narrowSource).toMatch(/<rect class="chip" x="-\d+/)
  await narrow.unmount()
})

test('in VS Code several folded stretches draw each row once, and each opens and folds by itself', async ($, on) => {
  // Two quiet stretches, c1-c5 and d1-d5, with a tagged commit between them,
  // and a branch off the root running beside both.
  const ids = ['c0', 'c1', 'c2', 'c3', 'c4', 'c5', 'v1', 'd1', 'd2', 'd3', 'd4', 'd5', 'root']
  const refs: Record<string, string> = { c0: 'HEAD -> main', v1: 'tag: v1' }
  const log =
    [
      row('side', 'root', '2026-11-02', 'Linda', 'topic', 'side work'),
      ...ids.map((id, i) => row(id, ids[i + 1] ?? '', '2026-11-01', 'Lars', refs[id] ?? '', `edit ${id}`)),
    ].join(RS + '\n') + RS
  on('command.register', () => ({ value: { command: 'branchline' } }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('process.run', (_, e) => {
    const args = e.argv.join(' ')
    if (args.includes(' log ')) return { value: ran(0, log) }
    if (args.includes('ahead-behind')) return { value: ran(0, row('refs/heads/main', '0 0')) }
    if (args.includes('for-each-ref')) return { value: ran(0, row('refs/heads/main', 'c0', '', '2026-11-01', '*')) }
    if (args.includes('symbolic-ref')) return { value: ran(1, '') }
    return { value: fakeGit(e.argv) }
  })
  await $.command.run(BRANCHLINE)

  const ui = await $.ui.mount({ ...PANE, surface: 'vscode', props: { ...PANE.props, scroll: { offset: 0, bodyRows: 10 } } })
  const look = async () => {
    const svgs = (await drawings(ui)).map(svg => svg.props as { height: number; source: string })
    return {
      heights: svgs.map(svg => svg.height / 24),
      // The rows each slice draws, and where in the graph it starts.
      rows: svgs.flatMap(svg => [...svg.source.matchAll(/<g class="r r(\d+)">/g)].map(found => Number(found[1]))),
      tops: svgs.map(svg => Math.abs(Number(/<g transform="translate\(0 (-?\d+)\)">/.exec(svg.source)![1])) / 24),
    }
  }
  const upTo = (count: number) => Array.from({ length: count }, (_, i) => i)
  const floats = async () => (await ui.findAll({ type: 'Box' })).filter(box => box.props.position === 'absolute').length

  // side, c0, [c1-c5], v1, [d1-d5], root: nothing floats, and the slices
  // follow on from each other, so the lines meet.
  expect(await look()).toEqual({ heights: [2, 1, 1, 1, 1], rows: upTo(6), tops: [0, 2, 3, 4, 5] })
  expect(await floats()).toBe(0)

  // The lower one opens by itself; the upper one stays folded.
  await ui.press({ key: 'expand-d1' })
  expect(await look()).toEqual({ heights: [2, 1, 1, 1, 5], rows: upTo(10), tops: [0, 2, 3, 4, 5] })
  expect((await ui.find({ key: 'expand-c1' }))?.text).toBe('Expand')
  expect((await ui.find({ key: 'fold-d1' }))?.text).toBe('Fold')

  // Both open, then the upper one folds again and the lower stays open.
  await ui.press({ key: 'expand-c1' })
  expect((await look()).rows).toEqual(upTo(14))
  await ui.press({ key: 'fold-c1' })
  expect((await look()).rows).toEqual(upTo(10))
  expect(await ui.find({ key: 'fold-d1' })).toBeDefined()
  await ui.press({ key: 'fold-d1' })
  expect((await look()).rows).toEqual(upTo(6))
  await ui.unmount()
})

test("Claude's git commands make the pane read the repo again", async ($, on) => {
  let tip = 'a1'
  on('command.register', () => ({ value: { command: 'branchline' } }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('tool.call', () => ({ result: {} }))
  on('process.run', (_, e) => {
    const args = e.argv.join(' ')
    // The signature and the refs follow `tip`, so a new commit changes both.
    if (args.includes('%(refname) %(objectname)')) {
      return { value: ran(0, `refs/heads/main ${tip} *\n`) }
    }
    if (args.includes('rev-parse --verify')) return { value: ran(0, `${tip}\n`) }
    if (args.includes('for-each-ref') && !args.includes('ahead-behind')) {
      return { value: ran(0, row('refs/heads/main', tip, '', '2026-11-19', '*') + '\n') }
    }
    if (args.includes(' log ')) {
      return { value: ran(0, row(tip, '', '2026-11-19', 'Daniel', 'HEAD -> main', `commit ${tip}`) + RS) }
    }
    return { value: fakeGit(e.argv) }
  })

  await $.command.run(BRANCHLINE)
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  const source = async () => ((await drawings(ui).then(found => found[0]))?.props as { source: string }).source
  expect(await source()).toContain('commit a1')

  // A command without git leaves the pane as it is.
  tip = 'b2'
  await $.tool.call({ tool: 'Bash', command: 'ls' })
  await new Promise(resolve => setTimeout(resolve, 10))
  expect(await source()).toContain('commit a1')

  await $.tool.call({ tool: 'Bash', command: 'git commit -m next' })
  await new Promise(resolve => setTimeout(resolve, 10))
  expect(await source()).toContain('commit b2')
  await ui.unmount()
})

test('opening a branch shows its commits and files, and Ask fills the prompt', async ($, on) => {
  const filled: string[] = []
  on('command.register', () => ({ value: { command: 'branchline' } }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('prompt.fill', (_, e) => {
    filled.push(e.text)
    return { isFilled: true }
  })
  on('process.run', (_, e) => {
    const args = e.argv.join(' ')
    if (args.includes('origin/main..feature/x')) {
      return { value: ran(0, [row('b2', FEATURE_DATE, 'Daniel', 'Add <menu>'), row('b1', FEATURE_DATE, 'Daniel', 'Start menu')].join('\n') + '\n') }
    }
    if (args.includes('--numstat')) return { value: ran(0, '10\t2\tsrc/menu.ts\n1\t0\tREADME.md\n') }
    return { value: fakeGit(e.argv) }
  })
  await $.command.run(BRANCHLINE)
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  await ui.press({ key: 'tab-branches' })

  await ui.press({ key: 'open-feature/x' })
  await new Promise(resolve => setTimeout(resolve, 10))
  const details = (await ui.find({ type: 'Markdown', text: /not on/ }))?.text ?? ''
  expect(details.split('\n')).toEqual([
    '**2 commits** not on `origin/main` · 1 behind · 2 files, +11 −2',
    '',
    `- \`b2\` ${FEATURE_DATE} Daniel: Add \\<menu\\>`,
    `- \`b1\` ${FEATURE_DATE} Daniel: Start menu`,
    '',
    '- `src/menu.ts` +10 −2',
    '- `README.md` +1 −0',
  ])
  expect((await ui.find({ key: 'open-feature/x' }))?.text).toBe('⌄')

  await ui.press({ key: 'ask-feature/x' })
  expect(filled).toHaveLength(1)
  expect(filled[0]).toContain('`feature/x`')
  expect(filled[0]).toContain("Don't change anything yet.")

  await ui.press({ key: 'open-feature/x' })
  expect(await ui.find({ type: 'Markdown', text: /not on/ })).toBeUndefined()
  await ui.unmount()
})

test('the terminal gets a text graph with git-style decorations', async ($, on) => {
  on('command.register', () => ({ value: { command: 'branchline' } }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('process.run', (_, e) => ({ value: fakeGit(e.argv) }))
  await $.command.run(BRANCHLINE)
  const ui = await $.ui.mount({ ...PANE, surface: 'terminal' })

  expect(await drawings(ui).then(found => found[0])).toBeUndefined()
  const top = await ui.find({ type: 'Text', text: /Add pane/ })
  expect(top?.text).toBe(`◉ (HEAD → main ⇅, tag: v1) Add pane  Daniel · 2026-11-18`)
  expect((await ui.find({ type: 'Text', text: /First/ }))?.text).toBe('● First  Daniel · 2026-11-01')
  await ui.unmount()
})

test('the terminal leaves out the parts of a row the settings hide', async ($, on) => {
  on('command.register', () => ({ value: { command: 'branchline' } }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('process.run', (_, e) => ({ value: fakeGit(e.argv) }))
  const show = { author: false, date: true, tags: false, remotes: false }
  storeIn(on, new Map<string, unknown>([['prefs', { fold: 'auto', tagOnly: false, show }]]))
  await $.command.run(BRANCHLINE)
  const ui = await $.ui.mount({ ...PANE, surface: 'terminal' })
  expect((await ui.find({ type: 'Text', text: /Add pane/ }))?.text).toBe('◉ (HEAD → main) Add pane  2026-11-18')
  await ui.unmount()
})

/** The demo repo plus two merged local branches; `git branch -d` refuses `done2`. */
const withMerged = (deleted: string[], extra: string[] = []) => (argv: readonly string[]) => {
  const args = argv.join(' ')
  const ok = (stdout: string) => ran(0, stdout)
  if (args.includes('branch -d -- ')) {
    const name = argv[argv.length - 1]!
    deleted.push(name)
    return name === 'done2'
      ? ran(1, '', "error: the branch 'done2' is not fully merged")
      : ok(`Deleted branch ${name} (was c1).\n`)
  }
  if (args.includes('ahead-behind')) {
    return ok(fakeGit(argv).stdout + [row('refs/heads/done1', '0 3'), row('refs/heads/done2', '0 7'), ...extra.map(name => row(`refs/heads/${name}`, '0 1'))].join('\n') + '\n')
  }
  if (args.includes('for-each-ref') && args.includes('refs/tags')) {
    return ok(fakeGit(argv).stdout + [row('refs/heads/done1', 'c1', '', '2026-01-02', ' '), row('refs/heads/done2', 'c2', '', '2026-01-03', ' '), ...extra.map(name => row(`refs/heads/${name}`, 'c1', '', '2026-01-01', ' '))].join('\n') + '\n')
  }
  if (args.includes('origin/main..')) return ok('')
  if (args.includes('--numstat')) return ok('')
  return fakeGit(argv)
}

const branchesPane = async ($: Engine, on: On, deleted: string[], filled: string[] = [], extra: string[] = []) => {
  on('command.register', () => ({ value: { command: 'branchline' } }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('prompt.fill', (_, e) => {
    filled.push(e.text)
    return { isFilled: true }
  })
  on('process.run', (_, e) => ({ value: withMerged(deleted, extra)(e.argv) }))
  await $.command.run(BRANCHLINE)
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  await ui.press({ key: 'tab-branches' })
  await ui.press({ key: 'toggle-old' })
  return ui
}
const settle = () => new Promise(resolve => setTimeout(resolve, 10))

test('a merged local branch is deleted after a second press', async ($, on) => {
  const deleted: string[] = []
  const ui = await branchesPane($, on, deleted)

  await ui.press({ key: 'open-done1' })
  await settle()
  await ui.press({ key: 'delete-done1' })
  expect(deleted).toEqual([]) // nothing yet: the first press only asks
  expect((await ui.find({ type: 'Text', text: /Delete done1\?/ }))?.text).toBe('Delete done1? Everything on it is merged.')

  await ui.press({ key: 'confirm-done1' })
  await settle()
  expect(deleted).toEqual(['done1'])
  expect((await ui.find({ type: 'Text', text: /Deleted/ }))?.text).toBe('Deleted done1.')
  await ui.unmount()
})

test('unmerged and remote deletes are handed to Claude, never run here', async ($, on) => {
  const deleted: string[] = []
  const filled: string[] = []
  const ui = await branchesPane($, on, deleted, filled)

  // feature/x has two commits not on origin/main: no direct delete button.
  await ui.press({ key: 'open-feature/x' })
  await settle()
  expect(await ui.find({ key: 'delete-feature/x' })).toBeUndefined()
  await ui.press({ key: 'delete-ask-feature/x' })
  expect(filled[0]).toContain('`git branch -D`')

  await ui.press({ key: 'open-origin/cms' })
  await settle()
  await ui.press({ key: 'delete-remote-origin/cms' })
  expect(filled[1]).toContain('`git push origin --delete cms`')
  expect(deleted).toEqual([])
  await ui.unmount()
})

test('Old local deletes its merged branches together, and says what git refused', async ($, on) => {
  const deleted: string[] = []
  const ui = await branchesPane($, on, deleted)

  await ui.press({ key: 'delete-merged' })
  expect((await ui.find({ type: 'Markdown', text: /Delete these/ }))?.text).toBe(
    'Delete these 2 merged branches?\n\n- `done2`\n- `done1`',
  )
  await ui.press({ key: 'confirm-bulk' })
  await settle()
  expect(deleted).toEqual(['done2', 'done1'])
  expect((await ui.find({ type: 'Text', text: /refused/ }))?.text).toBe(
    "Deleted 1; git refused done2 (error: the branch 'done2' is not fully merged)",
  )
  await ui.unmount()
})

test('a long-lived branch is left out of the bulk delete but can be deleted by itself', async ($, on) => {
  const deleted: string[] = []
  const ui = await branchesPane($, on, deleted, [], ['release'])

  await ui.press({ key: 'delete-merged' })
  expect((await ui.find({ type: 'Markdown', text: /Delete these/ }))?.text).toBe(
    'Delete these 2 merged branches?\n\n- `done2`\n- `done1`',
  )
  await ui.press({ key: 'cancel-bulk' })

  await ui.press({ key: 'open-release' })
  await settle()
  await ui.press({ key: 'delete-release' })
  await ui.press({ key: 'confirm-release' })
  await settle()
  expect(deleted).toEqual(['release'])
  await ui.unmount()
})

test('with no surface yet, the pane opens when one attaches instead of failing', async ($, on) => {
  let surfaces: RenderSurface[] = []
  const opened: string[] = []
  on('command.register', () => ({ value: { command: 'branchline' } }))
  on('session.surfaces', () => ({ value: surfaces }))
  on('ui.open', (_, e) => {
    opened.push(e.id)
    return { value: { isPlaced: true } }
  })
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('session.attach', (_, e) => ({ clientId: e.clientId }))
  on('process.run', (_, e) => ({ value: fakeGit(e.argv) }))

  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await settle()
  expect(opened).toEqual([])

  surfaces = ['desktop']
  await $.session.attach({ surface: 'desktop', clientId: 'desktop:default' })
  await settle()
  expect(opened).toEqual(['branchline'])

  // A second client (a phone) does not reopen a pane the person may have closed.
  await $.session.attach({ surface: 'mobile', clientId: 'mobile:default' })
  await settle()
  expect(opened).toEqual(['branchline'])
})

const logsOf = (on: On, logs: string[]) => {
  on('command.register', () => ({ value: { command: 'branchline' } }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('process.run', (_, e) => {
    if (e.argv.includes('log') && e.argv.some(arg => arg.startsWith('--format=%h%x1f%p'))) logs.push(e.argv.join(' '))
    return { value: fakeGit(e.argv) }
  })
}

test('the graph reads branch history only by default', async ($, on) => {
  const logs: string[] = []
  logsOf(on, logs)
  await $.command.run(BRANCHLINE)
  expect(logs.at(-1)).toContain(' log --branches --remotes HEAD ')
  expect(logs.at(-1)).not.toContain('--all')
})

test('the Show tag-only commits setting reads every ref', { options: { showTagOnlyCommits: true } }, async ($, on) => {
  const logs: string[] = []
  logsOf(on, logs)
  await $.command.run(BRANCHLINE)
  expect(logs.at(-1)).toContain(' log --all ')
})

const BAND = {
  plugin: 'git-branchline',
  component: 'AbovePrompt',
  requestId: 'band',
  props: { hasSurvey: false, isCollapsed: false, isWorking: false, maxRows: 10, bodyColumns: 80, scroll: { offset: 0, bodyRows: 10 }, view: {} },
} as const

test('a row above the prompt opens the pane while it is closed', async ($, on) => {
  let panes: { id: string; title: string; isShown: boolean; isFocused: boolean; isPlaced: boolean }[] = []
  on('command.register', () => ({ value: { command: 'branchline' } }))
  on('session.surfaces', () => ({ value: [] }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('ui.panes', () => ({ value: panes }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('process.run', (_, e) => ({ value: fakeGit(e.argv) }))
  // Beneath the plugin the engine draws no row of its own.
  on('ui.render', { component: 'AbovePrompt' }, ($, e) => { const { Box } = $.ui.resolve(e); return <Box /> })

  // The session starts with the pane closed: the row offers it, with the checked-out branch.
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await settle()
  const band = await $.ui.mount({ ...BAND, surface: 'desktop' })
  expect((await band.find({ key: 'open-pane' }))?.text).toBe('Branchline')
  expect((await band.find({ type: 'Text', text: /main/ }))?.text).toBe('main')

  // Pressed: the pane opens and the row goes.
  await band.press({ key: 'open-pane' })
  expect(await band.find({ key: 'open-pane' })).toBeUndefined()

  // A reload that finds the pane still up keeps the row away.
  panes = [{ id: 'branchline', title: 'Branchline', isShown: true, isFocused: false, isPlaced: true }]
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await settle()
  expect(await band.find({ key: 'open-pane' })).toBeUndefined()
  await band.unmount()
})

test('no row above the prompt outside a Git repository', async ($, on) => {
  on('command.register', () => ({ value: { command: 'branchline' } }))
  on('session.surfaces', () => ({ value: [] }))
  on('ui.panes', () => ({ value: [] }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('process.run', () => ({ value: ran(128, '', 'fatal: not a git repository') }))
  on('ui.render', { component: 'AbovePrompt' }, ($, e) => { const { Box } = $.ui.resolve(e); return <Box /> })
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await settle()
  const band = await $.ui.mount({ ...BAND, surface: 'desktop' })
  expect(await band.find({ key: 'open-pane' })).toBeUndefined()
  await band.unmount()
})

const nineCommits = (on: On) => {
  const log =
    Array.from({ length: 9 }, (_, i) =>
      row(`c${i}`, i < 8 ? `c${i + 1}` : '', '2026-11-01', 'Lars', i === 0 ? 'HEAD -> main' : '', `edit ${i}`),
    ).join(RS + '\n') + RS
  on('command.register', () => ({ value: { command: 'branchline' } }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('process.run', (_, e) => {
    const args = e.argv.join(' ')
    if (args.includes(' log ')) return { value: ran(0, log) }
    if (args.includes('ahead-behind')) return { value: ran(0, row('refs/heads/main', '0 0')) }
    if (args.includes('for-each-ref')) {
      return { value: ran(0, row('refs/heads/main', 'c0', '', '2026-11-01', '*')) }
    }
    if (args.includes('symbolic-ref')) return { value: ran(1, '') }
    return { value: fakeGit(e.argv) }
  })
}

test('with folding set to never, a short pane draws every commit; the toolbar holds the tabs and a gear', { options: { foldQuietStretches: 'never' } }, async ($, on) => {
  nineCommits(on)
  await $.command.run(BRANCHLINE)
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop', props: { ...PANE.props, scroll: { offset: 0, bodyRows: 10 } } })
  expect(((await drawings(ui).then(found => found[0]))?.props as { alt: string }).alt).toBe('Commit graph: 9 commits on 1 lane.')
  expect((await ui.findAll({ type: 'Button' })).map(button => button.text)).toEqual(['Graph', 'Branches (1)', '⚙'])
  await ui.unmount()
})

test('with folding set to always, a tall pane folds too', { options: { foldQuietStretches: 'always' } }, async ($, on) => {
  nineCommits(on)
  await $.command.run(BRANCHLINE)
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  expect(((await drawings(ui).then(found => found[0]))?.props as { alt: string }).alt).toBe('Commit graph: 3 rows (9 commits, quiet stretches folded) on 1 lane.')
  await ui.unmount()
})

const storeIn = (on: On, kept: Map<string, unknown>) => {
  on('store.get', (_, e) => ({ value: kept.get(e.key) }))
  on('store.set', (_, e) => {
    kept.set(e.key, e.value)
    return { value: undefined }
  })
}

test('the settings changed in the pane are kept for later sessions', async ($, on) => {
  const kept = new Map<string, unknown>()
  nineCommits(on)
  storeIn(on, kept)
  await $.command.run(BRANCHLINE)
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  // The Settings tab lists each setting, its choices as buttons.
  await ui.press({ key: 'tab-settings' })
  expect((await ui.find({ key: 'fold-auto' }))?.props.variant).toBe('primary')
  await ui.press({ key: 'fold-never' })
  await ui.press({ key: 'tag-only' })
  // Each part of a row is a check box of its own; two presses before a
  // redraw both count.
  expect((await ui.find({ key: 'show-author' }))?.props.label).toBe('☑ Author')
  await Promise.all([ui.press({ key: 'show-author' }), ui.press({ key: 'show-remotes' })])
  await settle()
  expect(kept.get('prefs')).toEqual({
    fold: 'never',
    tagOnly: true,
    show: { author: false, date: true, tags: true, remotes: false },
  })
  expect((await ui.find({ key: 'show-author' }))?.props.label).toBe('☐ Author')
  expect((await ui.find({ key: 'show-date' }))?.props.label).toBe('☑ Date')
  expect((await ui.find({ key: 'fold-never' }))?.props.variant).toBe('primary')
  expect((await ui.find({ key: 'fold-auto' }))?.props.variant).toBe('secondary')
  expect((await ui.find({ key: 'tag-only' }))?.props.label).toBe('☑ Tag-only commits')
  await ui.unmount()
})

test('what the pane kept wins over the userConfig default', { options: { foldQuietStretches: 'never' } }, async ($, on) => {
  nineCommits(on)
  storeIn(on, new Map<string, unknown>([['prefs', { fold: 'always', tagOnly: false }]]))
  await $.command.run(BRANCHLINE)
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  expect(((await drawings(ui).then(found => found[0]))?.props as { alt: string }).alt).toBe('Commit graph: 3 rows (9 commits, quiet stretches folded) on 1 lane.')
  await ui.unmount()
})

test('the userConfig hides a part of each row until the pane keeps a choice of its own', { options: { showAuthor: false } }, async ($, on) => {
  nineCommits(on)
  // Kept by an earlier version, before rows had parts to choose.
  storeIn(on, new Map<string, unknown>([['prefs', { fold: 'never', tagOnly: false }]]))
  await $.command.run(BRANCHLINE)
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  const source = ((await drawings(ui).then(found => found[0]))?.props as { source: string }).source
  expect(source.includes('text-anchor="end">2026-')).toBe(true)
  expect(source.includes('· 2026-')).toBe(false)
  await ui.press({ key: 'tab-settings' })
  expect((await ui.find({ key: 'show-author' }))?.props.label).toBe('☐ Author')
  await ui.unmount()
})

test('a group of many branches shows the first 30 until asked for all', async ($, on) => {
  const names = Array.from({ length: 40 }, (_, i) => `old-${String(i).padStart(2, '0')}`)
  on('command.register', () => ({ value: { command: 'branchline' } }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('process.run', (_, e) => {
    const args = e.argv.join(' ')
    if (args.includes(' log ')) return { value: ran(0, row('c0', '', '2026-01-01', 'Lars', 'HEAD -> main', 'start') + RS) }
    if (args.includes('ahead-behind')) {
      return { value: ran(0, [row('refs/heads/main', '0 0'), ...names.map(n => row(`refs/heads/${n}`, '0 1'))].join('\n')) }
    }
    if (args.includes('for-each-ref')) {
      const refs = [row('refs/heads/main', 'c0', '', '2026-01-01', '*'), ...names.map(n => row(`refs/heads/${n}`, 'c0', '', '2025-01-01', ''))]
      return { value: ran(0, refs.join('\n')) }
    }
    if (args.includes('symbolic-ref')) return { value: ran(1, '') }
    return { value: fakeGit(e.argv) }
  })
  await $.command.run(BRANCHLINE)
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  await ui.press({ key: 'tab-branches' })
  await ui.press({ key: 'toggle-old' })
  const rows = async () => (await ui.findAll({ type: 'Button', text: '›' })).length
  expect(await rows()).toBe(31)
  expect((await ui.find({ key: 'more-old' }))?.text).toBe('Show all 40 branches')
  await ui.press({ key: 'more-old' })
  expect(await rows()).toBe(41)
  expect((await ui.find({ key: 'more-old' }))?.text).toBe('Show the first 30')
  await ui.unmount()
})

/** A session start with a surface, this version in plugin.json and `kept` as the store; the toasts it shows. */
const startOn = async ($: Engine, on: On, version: string, kept: Map<string, unknown>): Promise<string[]> => {
  const toasts: string[] = []
  on('command.register', () => ({ value: { command: 'branchline' } }))
  on('session.surfaces', () => ({ value: ['desktop'] }))
  on('ui.panes', () => ({ value: [] }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('process.run', (_, e) => ({ value: fakeGit(e.argv) }))
  on('fs.read', (_, e) => ({ value: e.path.endsWith('plugin.json') ? JSON.stringify({ name: 'git-branchline', version }) : '' }))
  on('ui.toast', (_, e) => {
    toasts.push(e.text)
    return { value: undefined }
  })
  storeIn(on, kept)
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await settle()
  return toasts
}

test('a fresh install keeps its version and shows no notice', async ($, on) => {
  const kept = new Map<string, unknown>()
  expect(await startOn($, on, '0.3.4', kept)).toEqual([])
  expect(kept.get('lastVersion')).toBe('0.3.4')
})

test('the first start after an update shows a notice once', async ($, on) => {
  const kept = new Map<string, unknown>([['lastVersion', '0.3.3']])
  expect(await startOn($, on, '0.3.4', kept)).toEqual(["Updated to 0.3.4. The pane links to what's new."])
  expect(kept.get('lastVersion')).toBe('0.3.4')

  // The pane has the link the toast cannot draw, until it is dismissed.
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  const link = await ui.find({ type: 'Link' })
  expect(link?.props.href).toBe('https://github.com/dvalfrid/git-branchline/releases/tag/v0.3.4')
  expect(link?.text).toContain("What's new")
  await ui.press({ key: 'dismiss-updated' })
  expect(await ui.find({ type: 'Link' })).toBeUndefined()
  await ui.unmount()
})

test('the same version starts without a notice', async ($, on) => {
  expect(await startOn($, on, '0.3.4', new Map<string, unknown>([['lastVersion', '0.3.4']]))).toEqual([])
})
