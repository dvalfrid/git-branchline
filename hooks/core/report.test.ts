import { expect, test } from 'claude-code/testing'

import type { Branch, Commit, Snapshot } from '../../types'
import { branchesReport, codeBlock, graphReport, refText } from './report'
import { SHOW_ALL } from './svg'

const c = (id: string, parents: string, subject: string, refs = ''): Commit => ({
  id,
  parents: parents.split(' ').filter(Boolean),
  date: '2026-11-01',
  author: 'Ada',
  refs: refs.split(', ').filter(Boolean),
  subject,
})
const branch = (name: string, extra: Partial<Branch>): Branch => ({
  name, kind: 'local', sha: 'a1', date: '2026-11-19', status: 'open', isHead: false, hasRemote: false, group: 'active', ...extra,
})
const shot = (commits: Commit[], branches: Branch[] = []): Snapshot => ({
  state: 'ok', root: 'D:/work/demo', base: 'main', head: 'main', branches, tags: [], commits, readAt: '12:00',
})

const HISTORY = [
  c('c3', 'c2', 'Add a pane', 'HEAD -> main, tag: v1.0'),
  c('f1', 'c2', 'Try a fix', 'fix/typo'),
  c('c2', 'c1', 'Read the repo'),
  c('c1', '', 'Initial commit'),
]

test('/branchline graph answers a text graph with refs, subject, author and date', () => {
  const text = graphReport(shot(HISTORY))
  expect(text.split('\n')[0]).toBe('demo · HEAD main · compared with main · read 12:00')
  expect(text).toContain('```text')
  expect(text).toContain('◉   (HEAD -> main, tag: v1.0) Add a pane  Ada · 2026-11-01')
  expect(text).toContain('├─╯')
  expect(text).toContain('(fix/typo) Try a fix  Ada · 2026-11-01')
  expect(text).toContain('Initial commit  Ada · 2026-11-01')
})

test('/branchline graph leaves out what the settings hide, and says when it cuts', () => {
  const text = graphReport(shot(HISTORY), { ...SHOW_ALL, author: false, tags: false })
  expect(text).toContain('(HEAD -> main) Add a pane  2026-11-01')
  expect(text).not.toContain('v1.0')
  expect(graphReport(shot(HISTORY), SHOW_ALL, 2)).toContain('The newest 2 lines; older commits are left out.')
})

test('the answers say why there is nothing to show', () => {
  expect(graphReport({ state: 'not-repo' })).toBe("This session's folder is not a Git repository.")
  expect(branchesReport({ state: 'loading' })).toContain('still reading')
  expect(graphReport({ state: 'error', message: 'boom' })).toBe('git failed: boom')
  expect(graphReport(shot([]))).toContain('No commits yet.')
})

test('/branchline branches lists the groups, how each branch stands, and what can go', () => {
  const text = branchesReport(shot(HISTORY, [
    branch('main', { status: 'base', isHead: true }),
    branch('feature/x', { ahead: 2, behind: 1 }),
    branch('done', { status: 'merged', ahead: 0, behind: 4, group: 'old' }),
    branch('origin/wip', { kind: 'remote', group: 'remote' }),
  ]))
  expect(text).toContain('Active (2)')
  expect(text).toMatch(/\* main +2026-11-19 +base +HEAD/)
  expect(text).toMatch(/ {2}feature\/x +2026-11-19 +1 behind, 2 ahead +open/)
  expect(text).toMatch(/origin\/wip +2026-11-19 +\? behind, \? ahead +open · remote only/)
  expect(text).toContain('Old local (1)')
  expect(text).toContain('1 merged local branch can go')
})

test('long-lived branches are not counted as ones that can go', () => {
  const merged = (name: string) => branch(name, { status: 'merged', ahead: 0, behind: 4, group: 'old' })
  const staying = ['main', 'master', 'trunk', 'develop', 'dev', 'release', 'staging', 'production', 'gh-pages'].map(merged)
  expect(branchesReport(shot(HISTORY, staying))).not.toContain('can go')
  // Only the exact names stay: a finished release/1.0 is cleaned up like any branch.
  expect(branchesReport(shot(HISTORY, [...staying, merged('release/1.0')]))).toContain('1 merged local branch can go')
})

test('long groups are cut, with how many more', () => {
  const many = Array.from({ length: 5 }, (_, i) => branch(`b${i}`, {}))
  expect(branchesReport(shot([], many), 3)).toContain('  … and 2 more')
})

test('refs read as git log --decorate, and a fence outlasts backticks inside', () => {
  expect(refText(['HEAD -> main', 'origin/main', 'tag: v1'])).toBe('(HEAD -> main ⇅, tag: v1) ')
  expect(refText([])).toBe('')
  expect(codeBlock(['a ```` b'])).toBe('`````text\na ```` b\n`````')
})
