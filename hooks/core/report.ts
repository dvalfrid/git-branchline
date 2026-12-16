// The history as text for a command's answer in the chat: `/branchline graph`
// and `/branchline branches`. Where the app shows no pane (the web, Remote
// Control) the chat still shows this. Plain text in a code block, so it reads
// the same whether or not the chat renders Markdown. Pure: snapshot in, text out.

import type { Branch, Snapshot } from '../../types'
import { compactCommits } from './compact'
import { layoutGraph, tipOf } from './layout'
import { metaChoices, pills, SHOW_ALL, type Shown } from './svg'
import { STATUS_LABEL, groupBranches } from './table'
import { plain, textGraph } from './textgraph'

type Ok = Extract<Snapshot, { state: 'ok' }>

/** Graph lines in an answer: enough to see where things stand, short enough to read. */
export const GRAPH_LINES = 40

/** Branches listed per group in an answer. */
export const BRANCH_LIMIT = 25

/** The lines in a fenced code block, its fence longer than any run of backticks inside. */
export const codeBlock = (lines: string[]): string => {
  const longest = Math.max(2, ...lines.flatMap(line => (line.match(/`+/g) ?? []).map(run => run.length)))
  const fence = '`'.repeat(longest + 1)
  return [`${fence}text`, ...lines, fence].join('\n')
}

/** `(HEAD -> main, origin/main, tag: v1) `, as `git log --decorate` writes it. */
export const refText = (refs: string[], shown: Shown = SHOW_ALL): string => {
  const all = pills(refs, shown)
  if (all.length === 0) return ''
  const parts = all.map((pill, i) => {
    const text = pill.kind === 'tag' ? `tag: ${pill.text}` : pill.text
    if (i === 0) return text
    return `${all[i - 1]!.kind === 'head' ? ' -> ' : ', '}${text}`
  })
  return `(${parts.join('')}) `
}

const repoName = (snapshot: Ok): string => snapshot.root.split(/[\\/]/).filter(Boolean).pop() ?? snapshot.root

const title = (snapshot: Ok): string =>
  [repoName(snapshot), `HEAD ${snapshot.head}`, snapshot.base ? `compared with ${snapshot.base}` : '', `read ${snapshot.readAt}`]
    .filter(Boolean)
    .join(' · ')

/** Why there is nothing to show, or undefined when the snapshot has a history. */
const notReady = (snapshot: Snapshot): string | undefined => {
  if (snapshot.state === 'loading') return 'Branchline is still reading the repository. Try again in a moment.'
  if (snapshot.state === 'not-repo') return "This session's folder is not a Git repository."
  if (snapshot.state === 'error') return `git failed: ${snapshot.message}`
  return undefined
}

/** `/branchline graph`: the newest commits as a text graph, quiet stretches folded. */
export const graphReport = (snapshot: Snapshot, shown: Shown = SHOW_ALL, limit = GRAPH_LINES): string => {
  const why = notReady(snapshot)
  if (why !== undefined) return why
  const ok = snapshot as Ok
  if (ok.commits.length === 0) return `${title(ok)}\n\nNo commits yet.`
  const rows = compactCommits(ok.commits)
  const layout = layoutGraph(rows, tipOf(rows, ok.base))
  const headId = rows.find(commit => commit.refs.some(ref => ref === 'HEAD' || ref.startsWith('HEAD -> ')))?.id
  const all = textGraph(rows, layout, { headId })
  const lines = all.slice(0, limit).map(line => {
    const graph = plain(line).trimEnd()
    if (!line.commit) return graph
    const meta = metaChoices(line.commit, shown)[0]
    return `${plain(line)} ${refText(line.commit.refs, shown)}${line.commit.subject}${meta ? `  ${meta}` : ''}`.trimEnd()
  })
  const more = all.length > limit ? `\nThe newest ${limit} lines; older commits are left out.` : ''
  return `${title(ok)}\n\n${codeBlock(lines)}${more}`
}

const counts = (branch: Branch): string => {
  if (branch.status === 'base') return 'base'
  const value = (n: number | undefined) => (n === undefined ? '?' : String(n))
  return `${value(branch.behind)} behind, ${value(branch.ahead)} ahead`
}

const statusText = (branch: Branch): string => {
  const parts: string[] = []
  if (branch.isHead) parts.push('HEAD')
  if (branch.status !== 'base') parts.push(STATUS_LABEL[branch.status])
  if (branch.kind === 'remote') parts.push('remote only')
  return parts.join(' · ')
}

/** `/branchline branches`: the branches in their groups, how each stands against the base. */
export const branchesReport = (snapshot: Snapshot, limit = BRANCH_LIMIT): string => {
  const why = notReady(snapshot)
  if (why !== undefined) return why
  const ok = snapshot as Ok
  const groups = groupBranches(ok.branches)
  if (groups.length === 0) return `${title(ok)}\n\nNo branches yet.`
  const shownBranches = groups.flatMap(group => group.branches.slice(0, limit))
  const nameWidth = Math.min(40, Math.max(...shownBranches.map(branch => branch.name.length + (branch.isHead ? 2 : 0))))
  const countWidth = Math.max(...shownBranches.map(branch => counts(branch).length))
  const lines: string[] = []
  for (const group of groups) {
    if (lines.length > 0) lines.push('')
    lines.push(`${group.title} (${group.branches.length})`)
    for (const branch of group.branches.slice(0, limit)) {
      const name = `${branch.isHead ? '* ' : '  '}${branch.name}`
      lines.push(`${name.padEnd(nameWidth + 2)}  ${branch.date}  ${counts(branch).padEnd(countWidth)}  ${statusText(branch)}`.trimEnd())
    }
    if (group.branches.length > limit) lines.push(`  … and ${group.branches.length - limit} more`)
  }
  const merged = ok.branches.filter(branch => branch.status === 'merged' && branch.kind === 'local' && !branch.isHead).length
  const note = merged > 0 ? `\n${merged} merged local ${merged === 1 ? 'branch' : 'branches'} can go; the pane's Branches tab deletes them.` : ''
  return `${title(ok)}\n\n${codeBlock(lines)}${note}`
}
