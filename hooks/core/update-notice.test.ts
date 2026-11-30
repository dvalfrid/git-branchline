import { expect, test } from 'claude-code/testing'

import { compareVersions, releaseUrl, updateNotice, versionIn } from './update-notice'

test('the version is read from plugin.json', () => {
  expect(versionIn('{ "name": "git-branchline", "version": "0.3.4" }')).toBe('0.3.4')
  expect(versionIn('{ "name": "git-branchline" }')).toBeUndefined()
  expect(versionIn('not json')).toBeUndefined()
})

test('versions compare part by part, not as text', () => {
  expect(compareVersions('0.3.10', '0.3.9')).toBeGreaterThan(0)
  expect(compareVersions('0.3.3', '1.0.0')).toBeLessThan(0)
  expect(compareVersions('1.0', '1.0.0')).toBe(0)
})

test('a new version gets a notice that points at the pane', () => {
  expect(updateNotice('0.3.4', '0.3.3')).toBe("Updated to 0.3.4. The pane links to what's new.")
  expect(releaseUrl('0.3.4')).toBe('https://github.com/dvalfrid/git-branchline/releases/tag/v0.3.4')
})

test('an older version says what it is now', () => {
  expect(updateNotice('0.3.3', '0.3.4')).toStartWith('Now at 0.3.3.')
})

test('a fresh install and an unchanged version get none', () => {
  expect(updateNotice('0.3.4', undefined)).toBeUndefined()
  expect(updateNotice('0.3.4', '0.3.4')).toBeUndefined()
})
