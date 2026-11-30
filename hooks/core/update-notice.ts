// The notice shown once after Branchline has been updated. Claude Code says
// so only in one line of the session where the update ran, so the mod keeps
// the version it last ran and compares it with the running one at start.

const RELEASES = 'https://github.com/dvalfrid/git-branchline/releases/tag/v'

/** The GitHub release of a version, which lists what changed in it. */
export const releaseUrl = (version: string): string => `${RELEASES}${version}`

/** The `version` field of plugin.json's text, or undefined when it has none. */
export const versionIn = (manifest: string): string | undefined => {
  try {
    const { version } = JSON.parse(manifest) as { version?: unknown }
    return typeof version === 'string' && version !== '' ? version : undefined
  } catch {
    return undefined
  }
}

/** Compares dotted version numbers part by part: negative when a is older. */
export const compareVersions = (a: string, b: string): number => {
  const parts = (v: string) => v.split(/[.+-]/).map(part => Number.parseInt(part, 10) || 0)
  const [x, y] = [parts(a), parts(b)]
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    const d = (x[i] ?? 0) - (y[i] ?? 0)
    if (d !== 0) return d
  }
  return 0
}

/**
 * The notice for a change of version, or undefined for none: a first run
 * (nothing stored yet, so a fresh install) and an unchanged version show none.
 * A toast draws no link, so it points at the pane, which has one; it is
 * drawn under the plugin's name, so the text leaves the name out.
 */
export const updateNotice = (running: string, stored: unknown): string | undefined => {
  if (typeof stored !== 'string' || stored === running) return undefined
  const what = compareVersions(running, stored) > 0 ? 'Updated to' : 'Now at'
  return `${what} ${running}. The pane links to what's new.`
}
