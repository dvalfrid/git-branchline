# Roadmap

## Now / next

Steps 1–9 are done and 0.5.0 is released. Toward 1.0:

- [x] Install from the marketplace, tried in a clean configuration.
- [x] Unusual repositories (empty, detached, shallow, worktree, submodule,
      hundreds of branches), tried against real ones.
- [x] Checks in CI: validate, tests, code rules, types; releases from the
      Release workflow.
- [x] Try VS Code: tried 2027-01-01 in VS Code 1.151.1 with the Claude
      extension 2.1.358; Expand and Fold work (#30, #31).
- [x] Try the mobile app: through Remote Control the command works, the pane
      is not shown (below).
- [x] Say which Claude Code version is needed, and what to do when the mod
      API changes: the README says 2.1.284 or later, and to report a break in
      an issue. Measured 2026-11-25 by running the tests on each version:
      before 2.1.281 the engine refuses the module (`update($, …)` from
      `claude-code` is not allowed), 2.1.281–2.1.283 load it but drop the
      test's `userConfig` options, and from 2.1.284 all tests pass. Tried by
      hand with 2.1.326 and later. No `engines["claude-code"]` range in
      plugin.json: it is honoured only from 2.1.323, where every version
      loads the mod, so a lower bound would keep nobody out. Set one when a
      newer version needs an upper bound.
- [x] Decide the open questions (2026-11-21, under Decisions).
- [x] A real screenshot of the pane for the README, the website and the
      plugin directory (`docs/screenshot-graph.png`,
      `docs/screenshot-branches.png`, taken on a larger repository).
- [x] Submit to the plugin directory: published since 2026-12-15, and the
      directory follows the `release` branch (#24). It showed 0.5.0 on
      2027-01-01, the day of that release.
- [x] The first release from the Release workflow: 0.3.0.

Anything new starts as an issue.

## Steps

- [x] **1. A skeleton that loads**: `plugin.json`, `hooks.json` and a
      `register.tsx` that opens an empty "Branchline" pane and registers
      `/branchline`.
- [x] **2. Reading the repository**: run git through `$.process.run`, parse
      refs and log (separator `%x1f`), keep it in an atom. Show the branch
      table first (branch, date, behind/ahead of main, status).
- [x] **3. Lane layout**: compute lanes automatically, tested against a case
      with merge commits (two parents) and branches that joined.
- [x] **4. SVG graph on desktop**: dots, edges, ref pills, `HEAD` marked.
- [x] **5. Folding** of commit runs without refs (optional).
- [x] **6. Live updates**: a `tool.call` hook for git commands and a poll of a
      `HEAD`/refs fingerprint through `$.clock.every`.
- [x] **7. Terminal fallback**: a text graph for `surface === 'terminal'`.
- [x] **8. Interaction**: open a branch to see its commits and files, ask
      Claude about it, copy its name.
- [x] **9. Sharing**: `marketplace.json`, an install line in the README,
      license, contributing guide and CI.

## Open questions

None for 1.0: the questions that were here are decided (2026-11-21, below).
Later work is in the issues.

## Decisions

- 2026-11-19: project created. The desktop app is the main target. The mod
  only reads the repository and changes nothing in it.
- 2026-11-19: the name is `git-branchline` (display name "Branchline for
  Claude Code", command `/branchline`, pane title "Branchline"). The pane
  opens at session start.
- 2026-11-19: after changing `CLAUDE_CODE_PLUGIN_DIRS`, the desktop app must
  be quit fully and started again; a new session with + is not enough.
- 2026-11-19, step 2: branches are compared with `origin/<default branch>` if
  it exists, else the local default branch (from `origin/HEAD`, else main,
  master, else HEAD). Ahead/behind is read with `%(ahead-behind:…)` in one call
  (git 2.41+), else one `rev-list` per branch. Status: `base`, `merged` (no
  commits of its own), `stale` (older than 90 days), else `open`; HEAD is shown
  separately. Remote branches are shown only when no local branch tracks or
  mirrors them. Pure logic lives in `hooks/core/` (without `$`) so it can be
  reused, for example in an MCP server.
- 2026-11-19, step 3: `hooks/core/layout.ts` puts each commit in a lane. The
  base branch's first-parent line (from `origin/main` or `main`) has lane 0 to
  itself. The first parent continues in the child's lane; a merge's other
  parents get a new lane unless one is already waiting for them. Each edge has
  `fromLane`, `viaLane` (the lane it runs down) and `toLane`, so the drawing
  can bend right after the child and again at the parent. A parent below the
  200 commits gives an open edge (no `to`). Tested against a real history with
  two merges and a branch off a branch, the same shape as `git log --graph`.
- 2026-11-19, step 4: `hooks/core/svg.ts` draws the graph as one SVG document
  (row height 24 px, lane width 16 px): dots in the branch color, a larger dot
  for commits with refs, a ring around HEAD, ref pills (HEAD in the warning
  color, tags dashed, `origin/`/`upstream/` unfilled), subject and "author ·
  date". Colors follow light/dark mode through `prefers-color-scheme`, since
  the SVG is shown as an image and does not inherit the text color. At most
  150 rows, fewer if the source would pass 131,072 characters.
- 2026-11-19, step 5: `hooks/core/compact.ts` folds a chain of at least 4
  commits that have no refs, are not merges and have no branch leaving them
  (only the top one may have several children). The row shows "N commits",
  the authors (most frequent first, at most three) and the date range, drawn
  as a square. The root commit is never folded.
- 2026-11-19: hover in the graph. The SVG is drawn with `isInteractive`, and
  each row has a `<title>` (hash, date, author, message, refs) and is
  highlighted under the pointer. A folded row lists its commits (at most 30).
  Clicks in the graph do not reach the mod: the SVG is shown in a frame
  without scripts, and a `Button` only takes text. Expanding a single group by
  clicking it would need the graph split into pieces with a button on the
  folded row (see open questions).
- 2026-11-19, step 6: `hooks/watch.ts` reads a cheap fingerprint of the
  repository (every ref with its commit, the checked-out branch, and `HEAD`)
  and reads everything again only when it changed. The fingerprint is checked
  every 5 seconds and right after every Bash or PowerShell call that runs
  `git`. `/branchline` always reads again. Checks that arrive during a read are
  coalesced into one more. The tool-call hooks have `.catch`, so an error in
  the mod never stops Claude's commands.
- 2026-11-19: the graph is drawn at the pane's width and its full height,
  without scaling (`width`/`height` on `Svg`), so you move through the graph by
  scrolling the pane. Without an explicit height the interactive frame was
  150 px tall and 150 commits shrank to unreadable. The desktop app gives the
  pane's size in cells: measured, 76 cells ≈ 640 px (8.4 px per cell) and a row
  ≈ 22 px. Folding happens only when the commits do not fit the pane
  (`foldMode` `auto`); the button picks `fold` or `expand` for the rest of the
  session. *Since 2026-11-21 folding is a setting kept between sessions (below).*
- 2026-11-19: the branch table is split into groups, in this order: Active
  (HEAD, the base, and unmerged local branches with a commit in the last 14
  days), Local and remote (other local branches that are also on a remote),
  Remote only, and Old local (the remaining local ones). Each group has a
  header that folds it; Old local starts folded. A pane split into a graph
  half and a branches half, each scrolling on its own, was wanted, but a `Box`
  cannot scroll vertically (only `overflow: hidden`), so the whole pane
  scrolls as one; tabs are used instead.
- 2026-11-19: the graph is drawn 48 px narrower than the pane's measured width
  (padding and scroll bar) and anchored at the top, so it is not scaled down
  and centered with a gap above it. A local branch and its `origin/` copy on
  the same commit show as one pill (`main ⇅`). Pills that would run into the
  author and date are replaced with `+N`.
- 2026-11-19: the pane has two tabs, **Graph** and **Branches (N)**, as buttons
  under the headline (the selected one as `primary`), kept for the session
  (`view` in `$.state`). Branches are drawn as SVG per group
  (`hooks/core/branches-svg.ts`): a dot in the branch's graph color, the name
  (HEAD as a pill, `⇅` when the branch is also on a remote), age in words ("3
  days ago"), a bar for behind (gray, to the left) and ahead (the branch color,
  to the right) on a log scale, and a colored status chip. In the terminal,
  which has no `Svg`, the groups are Markdown tables.
- 2026-11-19, step 8: each branch in the Branches tab is its own row (an SVG
  strip) with a `›` button on the right, since clicks do not reach into an
  SVG. The button opens the branch: the mod reads `git log base..branch` (at
  most 15 commits) and `git diff --numstat base...branch` (the 10 most changed
  files) and shows them under the row. **Ask Claude about it** fills the
  prompt box with a question about the branch (contents, ready to merge, needs
  updating, can be deleted) that ends "Don't change anything yet." It is not
  sent; the user sends it. **Copy name** copies the branch name.
- 2026-11-19, step 7: in the terminal the Graph tab draws a text graph
  (`hooks/core/textgraph.ts`) in the style of `git log --graph`: a line per
  commit (`●`, `◉` for HEAD, `■` for a folded row) and a connecting line only
  where an edge changes lanes, drawn with rounded box characters
  (`╭ ╮ ╰ ╯ ├ ┤ ┼`). Refs are written as `(HEAD → main ⇅, tag: v1)`, with author
  and date dimmed last. On mobile the Graph tab points to Branches.
- 2026-11-19: deleting branches from the Branches tab. An opened local branch
  with no commits of its own (0 ahead of the base) gets **Delete branch**,
  which asks "Delete x? Everything on it is merged." and then runs
  `git branch -d -- x`. A local branch with commits of its own gets **Delete
  via Claude…**, and a branch on a remote **Delete on origin via Claude…**;
  both only fill the prompt box with a question asking Claude to show what
  would be lost and ask first. The Old local group has **Delete merged branches
  (N)…**, which lists the branches and deletes them after confirmation, one at
  a time, and says which ones git refused. HEAD and the base cannot be deleted
  from here.
- 2026-11-19: the graph is colored per **branch**, not per lane
  (`hooks/core/owners.ts`). Each commit belongs to the first branch that
  reaches it along first parents: the base first, then HEAD's branch, then the
  others from the top. Commits no branch reaches (a merged and deleted branch)
  get a name from the merge commit's message ("Merge branch 'x'", "Merge pull
  request #n from x"). A first-parent edge belongs to the child's branch, a
  merge edge to the branch it brings in. The same colors are used in the
  terminal graph and for the dot in the Branches tab. Hovering a branch's line
  or dot dims the others and shows its name. Where a branch starts, `↳ name`
  is written in its color.
- 2026-11-19: the pane opens only when a surface is attached: at session start
  if one is there, otherwise when the first one attaches (`session.attach`),
  once per load. Before, a session with no attached app gave a `no-surface`
  error.
- 2026-11-19: by default the graph reads only what branches, remote branches
  and HEAD reach (`git log --branches --remotes HEAD`), not `--all`. Commits
  only a tag keeps alive (for example release-candidate builds tagged on
  merges that never landed on a branch) are hidden until **Show tag-only
  commits** is pressed. Tags on commits that are on branches show as before.
  With the button on, such lines are named after their tag ("… (tag only, on
  no branch)" on hover), and a commit a merge brought in without a branch name
  in its message gets the pull request number (`#726`) instead of "merged
  branch". *Since 2026-11-21 this is a check box kept between sessions (below).*
- 2026-11-20: the API has no place for a mod's own icon in the desktop app's
  toolbar or sidebar. Instead the mod draws a row above the prompt
  (`AbovePrompt`) with a **Branchline** button and the checked-out branch
  beside it (`feature/x · 2 ahead, 1 behind origin/main`). The row shows only
  while the pane is closed and the session is in a Git repository. Whether the
  pane is open is kept in `paneUp`: set when the mod opens it, cleared by a
  `ui.close` hook, and read again from `$.ui.panes()` on reload. The test kit
  cannot close a pane the way a person does; the `ui.close` path was tried by
  hand in the desktop app and works.
- 2026-11-20: published as open source under the MIT license, with English
  documentation, at `dvalfrid/git-branchline`. The repository is its own
  marketplace (`.claude-plugin/marketplace.json`). CI runs
  `claude plugin validate` and `claude plugin test` on every push and pull
  request. *Now the Checks workflow, which also checks the code rules and
  types (below).*
- 2026-11-21: all the pane's buttons are in one row under the headline: the
  two tabs, then (on the Graph tab) **Fold quiet stretches** and **Show
  tag-only commits**. A header that stays put while the content scrolls was
  wanted, but a Pane has no sticky part, and both ways tried fell short in the
  desktop app. Scrolling the content itself (a `ui.scroll` hook and a cropped
  SVG) got no scroll events while the tree fit the pane, and swapping the
  SVG's source on every step made the pane flash. A header drawn over the
  content (`position="absolute"` at `top={scroll.offset}`) followed the
  scroll only after each redraw, so it jumped. So the header scrolls with
  the content, until the API offers buttons in a pane's own title bar or a
  part that does not scroll.
- 2026-11-21: in the desktop app, a graph `Svg` that changes height while the
  pane is open puts the pane's scrolling out of step: the app believes it is
  a few rows down (`offset` 2) while the scroll bar is at the top, sends no
  scroll event upwards, and the headline can no longer be reached. Switching
  tabs hid it for a moment; only a pane mounted afresh (switching chats) set
  it right. Keying the graph by its size and drawing the pane short for a
  moment did not help. So **Fold quiet stretches** and **Show tag-only
  commits** close the pane and open it again (`$.ui.close`, then `$.ui.open`),
  which the app animates. To make that movement feel like a setting being
  changed, the two are drawn as check boxes (`☐`/`☑` on a plain Button, since
  there is no check box element), their labels fixed. A height change from
  new commits does not reopen the pane; whether it trips the same fault is
  not known yet. *Corrected below: the fault comes from the keyboard, not
  the height.*
- 2026-11-21: **Fold quiet stretches** and **Show tag-only commits** moved
  from the pane to the plugin's settings (`userConfig` in `plugin.json`:
  `foldQuietStretches` `auto`/`always`/`never`, `showTagOnlyCommits`), so they
  are kept between sessions and chats. They are seldom changed, and a folded
  row lists its commits on hover. A change reloads the module; `session.start`
  compares the settings with those the pane was last drawn with (`drawnWith`)
  and, when they differ and the pane is open, closes and opens it, for the
  scrolling fault above. The desktop app's plugin settings list only
  installed plugins, not one loaded from a folder, so the pane changes them
  itself through `$.config.set` (as the config menu would): a picker for
  folding and a check box for tag-only commits, beside the tabs. *Superseded
  the same day: `$.config.set` finds no rows for such a plugin, so the pane
  keeps the settings in `$.store`, as two check boxes; `drawnWith` and the
  picker are gone (below).*
- 2026-11-21, corrected: the scrolling fault comes from the keyboard, not
  from the graph's height. Once a press or a pick in the pane gives it the
  keyboard, the desktop app stops scrolling short of the top (a scroll event
  says `offset` 2 while the scroll bar is at the top, and none comes upwards);
  Esc, which hands the keyboard back, sets it right, as does switching chats.
  A mod cannot hand the keyboard back: filling the prompt box with its own
  draft (`$.prompt.fill`) was tried and does not move it. So a change of
  either setting closes the pane and opens it again (dropping the keyboard;
  the app slides it in, and settings change seldom), and while `isFocused`
  after any other press the pane says "Esc to scroll freely". Reported as
  [anthropics/claude-code#111465](https://github.com/anthropics/claude-code/issues/111465);
  if it is fixed, the reopening and the Esc line can go.
- 2026-11-21: `$.config.set` finds no settings rows for a plugin loaded from a
  folder in the desktop app, and its Plugins settings list only installed
  plugins. So the pane keeps the two settings itself in `$.store` (`prefs`),
  read at `session.start` and `/branchline`; the `userConfig` values are the
  defaults when nothing is kept. Two check boxes (folding: checked `auto`,
  unchecked `never`; tag-only commits) sit beside the tabs.
- 2026-11-21: tried against real repositories built for it (the mod's
  `repo.ts` and `core/` run with Node against git 2.56): an empty repository,
  no remote, `master` and `trunk` as the default branch, detached HEAD, a
  rebase in progress, shallow clones, a worktree, a submodule, a session in a
  subfolder, an unrelated orphan branch, unusual names (`ÅÄÖ`, `#`, emoji,
  markup, 200 characters) and 500 branches with 2,000 tags and 3,000
  commits. Nothing failed, and every SVG was well-formed. The large one reads
  in 0.6 s (the 5-second check 0.16 s); with git older than 2.41 (one
  `rev-list` per branch) it takes 7.5 s. A bare repository reads as "not a
  Git repository", which is left so. A branch group now shows its first 30
  branches, with a button for the rest.
- 2026-11-21: installing from the marketplace was tried in a clean
  configuration (`CLAUDE_CONFIG_DIR`), with and without an SSH key: Claude
  Code clones over SSH and falls back to HTTPS, and the plugin installs and is
  enabled. It notes that two userConfig options are not set; both have
  defaults. An installed plugin is kept per `version`, so each release raises
  it (see CONTRIBUTING.md).
- 2026-11-21: `scripts/check.mjs` (Node only) holds the code to the rules
  that validate and the tests do not: each git call is one of the reads or
  `branch -d`, with a literal subcommand; no shell as the program;
  `$.process.run` only through `repo.ts`; imports only from `claude-code` or
  relative paths; no leftover script lines (a PowerShell line had been
  committed inside a comment in `table.ts`); and validate's "gating hook
  without .catch" fails the check. Each was proved with a fault planted in a
  copy. CI runs it after the tests; on a pull request it also warns when
  `hooks/` changed and `CHANGELOG.md` did not. Type-checking with `tsc` is not
  in CI (it would need TypeScript from npm there).
- 2026-11-21: type-checking joins the checks. The API's types are not in the
  repository (Claude Code writes them per build); `claude -p --plugin-dir .`
  with `CLAUDE_CODE_PLUGIN_DIR_WATCH=1` writes them even without a login, so
  the workflow does that and runs `tsc` from `typescript@5` through npx (a
  tool of the workflow, not a dependency of the mod). The first run found 42
  errors, two in the mod (`Svg` destructured though the terminal has none; a
  fragment holding `false`) and the rest in the tests' fakes, all fixed. The
  workflow is now called Checks (`checks.yml`) and names each step for what
  it does.
  The types list only the tools the machine registers, and a session without
  PowerShell (Linux, or a fresh one) has none, so the PowerShell hook matches
  `/^PowerShell$/` and reads `command` only after checking it is there.
- 2026-11-21: releases. Tried in throwaway configurations with a local
  marketplace: `claude plugin update` follows the version in `plugin.json`, not
  commits (a new commit at the same version is "already at the latest"),
  and with the entry's source at `./` a new install got `main` as it stood,
  under the old number. So the marketplace entry points at a release tag
  (`source: github`, `ref`), tried end to end: a fresh install got the tag
  while `main` held other work, and moving the entry to the next tag updated
  to exactly that tag. `scripts/release.mjs` does a release in order (checks,
  version and entry, CHANGELOG, commit, `claude plugin tag`, tag pushed before
  `main`, GitHub release); tried against a local remote. Until 0.2.0 the entry
  pointed at the existing tag `v0.1.0`.
- 2026-11-21: 0.2.0 released with `scripts/release.mjs`. `claude plugin tag`
  refused at first because of an untracked `.claude/` folder, after the release
  commit; the tag, the pushes and the GitHub release were finished by hand in
  the script's order, and the script now passes `--force` (it checks tracked
  changes and the tag itself). A fresh install from GitHub gets 0.2.0.
  *Since then the script tags with `git tag`, not `claude plugin tag` (below).*
- 2026-11-21: release tags are plain `vX.Y.Z`. `claude plugin tag` names them
  `<plugin>--vX.Y.Z`, for repositories holding several plugins; this one holds
  one. `scripts/release.mjs` now tags with `git tag` and checks itself that
  `plugin.json`, the marketplace entry's version and its `ref` agree. 0.2.0,
  first tagged `git-branchline--v0.2.0`, was tagged `v0.2.0` on the same
  commit; the entry and the GitHub release moved to it, and the old tag was
  deleted.
- 2026-11-21: releases run on GitHub. The Release workflow (`release.yml`,
  started by hand with a version and a dry-run box) runs `scripts/release.mjs`
  on a clean checkout of `main` with the built-in token (`contents: write`),
  committing as `github-actions[bot]`; it writes the API types first, so the
  release type-checks. A failed GitHub release fails the job, and the run's
  summary shows the notes. Releasing locally from a machine (where an
  untracked folder and Windows quoting tripped 0.2.0) stays possible but is
  no longer the way. The bot's release commits are not signed, and a push
  with the built-in token does not start the Checks workflow; the release
  runs every check itself first.
- 2026-11-21: the website, https://git-branchline.codeby.se, is one static
  page in `docs/` (no build step, no dependencies), served by GitHub Pages
  from `main`, with `docs/CNAME` and a CNAME record at the registrar pointing
  `git-branchline` at `dvalfrid.github.io`. GitHub issued no HTTPS
  certificate until the custom domain was removed and added again in the
  Pages settings (which committed "Delete CNAME" and "Create CNAME"); HTTPS
  is enforced. A browser that opened the site before the certificate may keep
  GitHub's `*.github.io` one until it reconnects.
- 2026-11-21: the README's animated picture (`docs/branchline.gif`) is drawn
  with the mod's own code (`repo.ts` and `core/`, run with Node against a
  demo repository, rendered in a browser and put together with Pillow), not a
  screen recording: this session had no screen capture. It shows the graph,
  not the pane around it; a real screenshot is still wanted.
- 2026-11-21: repository settings: private vulnerability reporting is on (the
  route `SECURITY.md` gives), the wiki is off (documentation lives in the
  repository), and Dependabot keeps the workflows' actions current. `main` is
  not protected: the Release workflow pushes to it with the built-in token.
- 2026-11-21: the desktop app's Directory showed the plugin as "Git
  branchline", made from its name. `displayName` ("Branchline for Claude
  Code") is set in the marketplace entry, which the Directory reads before
  install and which takes effect from `main`, and in `plugin.json`, which
  takes effect with the next release; the entry also carries the
  description. Validate knows both fields. The Directory's card shows a
  generic icon, not `.claude-plugin/icon.png`.
- 2026-11-21: the mobile app, tried on this repository's own session followed
  through Remote Control (Claude Code 2.1.326 on the computer): the mod runs
  on the computer, where the repository is, and the phone is only a surface.
  `/branchline` typed on the phone reached the mod and answered "Branchline
  updated.", but the app showed the pane nowhere (not in the session menu,
  the usage ring or the + sheet); the Mods sheet the API mentions did not
  appear. The mod's mobile drawing (the branch list) stays as it is until the
  app shows panes; the README lists it as a known issue.
- 2026-11-21: a hardening review. Git runs as argument lists with no shell,
  branch names after `--`, with Claude Code's 30-second timeout and the
  repository's hooks off; every call that can fail or time out is caught and
  shown (`refresh`, `openBranch`, `runDelete`, the fingerprint), and the
  watcher now swallows a failed read so the next check tries again. Text from
  the repository is escaped into SVG and Markdown; tried with a commit
  subject holding HTML, emphasis, links and images, all shown as text. Git
  allows backticks in branch names (`` x`y ``), which broke out of the code
  spans in the prompts and showed with `'` elsewhere; `core/markdown.ts`'s
  `codeSpan` now fences them exactly. `git diff --numstat` ran no external
  diff or textconv even when a repository's config named them, and now passes
  `--no-ext-diff --no-textconv` so it never can. Accepted: a bare URL in a
  commit subject may show as a link (it opens only on a click); a repository
  with tens of thousands of refs passes `$.process.run`'s 4 MiB output limit,
  so its branch list is cut; and the prompt box carries branch names, which
  the person reads before sending.
- 2026-11-21: the display name is "Branchline", no longer "Branchline for
  Claude Code". Anthropic's trademark guidelines want its names used only as
  approved, and the plugin directory holds a name that matches a known brand
  for a reviewer; of 317 plugins in the official marketplace, only Anthropic's
  own and two large partners carry "Claude" in their names. In the Directory
  the words say nothing new. The description, the README and the website
  still say it is for Claude Code. `git-branchline` stays the plugin's name.
- 2026-11-21: the plugin directory takes code that runs on the user's
  machine, a mod included, only from a Verified organization. Verified needs
  a paid plan and a domain proven with a DNS TXT record, and a person at
  Anthropic checks that the legal name and website match the domain. The
  submission of 0.3.1 stopped at that step. codeby.se is proven (a TXT
  record at Joker, kept in place) and Verified was requested for Code By AB
  the same day; the answer comes on the case page in the developer portal. Until then the plugin is installed from this repository's own
  marketplace, which is not affected. `plugin.json` now sets `icon`,
  `documentationUrl` and `supportUrl`, which the directory reads.
- 2026-11-21: the author in `plugin.json` and the marketplace's owner are
  Code By AB (https://codeby.se), the company that owns the domain and
  requests Verified, so the listing and the organization agree. The LICENSE
  copyright is Code By AB's too.
- 2026-11-21: the website has a `robots.txt` and a one-page `sitemap.xml`
  (its `lastmod` changes by hand when the page does), Open Graph and Twitter
  card tags, and schema.org `SoftwareApplication` data naming Code By AB.
- 2026-11-21: the open questions, decided for 1.0. Branches fully merged
  into main stay visible: the Branches tab marks them `merged` and Delete
  cleans them up, so hiding them would hide the cleanup. The log reads 200
  commits, and a local branch counts as old after 90 days, as now.
  Automatic `git fetch` waits until after 1.0, as an opt-in setting
  (dvalfrid/git-branchline#3). Expanding one folded group with a click
  waits too (#4): the tooltip lists the commits and the check box turns
  folding off. A "Show more" past 150 rows is built if people ask (#5).
- 2026-11-22: a one-time notice when Branchline has been updated waits
  until after 1.0 too (#6). Claude Code only says so in the session where
  the update ran, so it is easy to miss. The README now has a FAQ for
  updates that fail over SSH, and it explains how to turn on auto-update.
- 2026-11-30: #6 is built after all, since it is small and stands alone.
  The version last run is kept in `$.store` (`lastVersion`) and compared
  with `plugin.json`'s at start; a change shows a toast for 15 seconds and
  a line at the top of the pane with a link to the release, until it is
  dismissed. A toast draws its text only, so a URL in it cannot be clicked
  (tried in the desktop app); `Link` in the pane can. It waits for a surface, like the pane, and the new
  version is stored only once the toast is shown. With nothing stored it
  stays quiet, since a fresh install cannot be told from an update from a
  version before 0.3.4.
- 2026-11-30: #4 is built. An element press cannot land inside an Svg, so
  on the desktop the graph is cut into slices: one per folded row (or
  expanded stretch's newest commit), drawn narrower with an Expand (Fold)
  button beside it, and one per stretch between them. Each slice draws the
  edges that cross it, cut off by its `viewBox`, so the lines run on. A
  button row is about 33 px against a row's 24, so its slice reaches 5 px
  up and down, showing only lines there. Expanded stretches are kept per
  session by their newest commit. Without folded rows the graph is one Svg,
  as before. The terminal keeps the check box alone.
- 2026-12-01: Code By AB is Verified. The request (CASE-9B90FE34) closed
  by itself as "made Verified another way". The directory submission can go
  ahead, with 0.3.5 so that it carries Expand and fold.
- 2026-12-14: the directory review of 0.3.5 was appealed over the author
  name (CASE-E6CC7CCF, 2026-12-04). Anthropic answered that "Code By AB" is
  fine, and asked for one change: since a mod starts working as soon as it
  is installed, the README must say how to turn it off and on, which
  programs it runs, and what it sends and where. The README has a "Turn it
  off or on" section (`claude plugin disable` / `enable`) and "What it runs,
  reads and sends" now says when `git` runs and what is kept on the
  machine. The root `CLAUDE.md` is not loaded for users, as the review
  noted; it is the starting context for sessions that develop Branchline,
  and holds nothing a user needs, so it stays and no skill is added. The
  next release goes to the directory, and the appeal moves to it.
- 2026-12-14: a narrow pane broke the sliced graph from 0.3.5. The graph
  was drawn at least 360 px wide; in a narrower pane the desktop app scales
  an Svg down to its slot, and a slice beside its Expand button (width less
  84 px, in a row with the button) was scaled less than the full-width
  slices, so its lanes moved right and the lines did not meet. The graph is
  now drawn at the body's width, down to 200 px. The Branches tab keeps its
  360 px floor: each of its rows is scaled alike, so nothing breaks there.
- 2026-12-14: with the graph at the pane's width (0.3.6), a narrow pane
  showed that a row's author and date were always drawn in full, anchored
  at the right, so they ran over the subject, the pills and even the lanes.
  `metaChoices` now gives them longest first (author and date, the date,
  the date without its year, nothing), and a row takes the longest that
  leaves 12 characters for the subject, shortening again if its pills
  reach further. The tooltip still has everything.
- 2026-12-14: the directory's automatic check refused 0.3.7. The finding
  that stops it is the author name: `claude` matched in "Code By AB", which
  the appeal (CASE-E6CC7CCF) already answered: Anthropic wrote that the name
  is fine, so the author stays and the appeal is left to settle it. Of the
  other findings, these were cleared: the root `CLAUDE.md` moved to
  `.claude/CLAUDE.md` (still loaded when developing; `.gitignore` keeps the
  rest of `.claude/` out), the install commands for TypeScript became a link
  to its download page, and the README lists each hook and the `git` calls
  that take a branch name. Left as they are: `icon`, `documentationUrl`,
  `supportUrl` and `privacyPolicyUrl` (listing fields the directory reads),
  image file names in CHANGELOG and ROADMAP (history, not commands), and a
  "credential" in `plugin.json`, which holds none.
- 2026-12-14: the line broke around each Expand button: the button (about
  33 px, more with the screen's scaling) made its row taller than the
  folded row's slice, so the slice sat with gaps above and below. Expand and
  Fold are now `plain` Buttons, drawn as a line of text like the check
  boxes, and the slice reaches 2 px up and down instead of 5 as a margin.
  The room kept for them is 64 px instead of 84. A Button holding a Box (a
  card without chrome) was tried first; Claude Code 2.1.332 refuses it.
- 2026-12-14 (#14): Expand and Fold should look like buttons without breaking
  the line. Every element beside a graph slice failed: the app adds space
  above a Box that holds a Button, padding or not, so the line broke there
  however small the button. Tried and dropped: a rounded Box around it,
  padded slices, stretched lines, a floating Box beside the slice. Now the
  graph is one drawing again, with Expand and Fold drawn in it as chips the
  size of the HEAD label, and an invisible Button floats (position
  absolute) over each chip: from the graph's bottom up, held by a spacer as
  tall as the rows below, and from its left by one as wide as the room
  before the chip, both in the graph's own pixels. Each float is only as
  tall as that, or the last would cover every button. The graph is drawn
  6% narrower than the pane estimate (which ran about 4% wide) and with
  preserveAspectRatio none, so the app never makes it shorter and the
  buttons stay on their chips at any width or screen. A Text colored
  "transparent" is drawn white; #00000000 is invisible.
- 2026-12-14 (#15): the desktop app's tooltip for an SVG <title> joins its
  lines into one, as wide as all of it, so breaking lines did nothing. The
  graph draws each row's tooltip itself: a card under the row (over it near
  the bottom), as wide as its longest line up to the drawing's edge, shown
  by CSS svg:has(.rN:hover). Where the drawing is too short for the whole
  card it ends in … and the row keeps its <title> too. The Expand floats
  took the pointer from the graph under them, so each float now draws the
  graph itself from its chip to the next chip (graphBand), and the graph
  under them only the rows above the first chip: every row is drawn once,
  where the pointer is. Each float starts at its chip's row and draws it,
  and its button covers only the chip, placed from the graph's right edge,
  so a folded row shows its card too. Where a card has no room for two
  lines it is left out and the row keeps its <title>. The Branches tab
  keeps the app's tooltip, whose lines are short.
- 2026-12-14 (#16): the two check boxes beside the tabs wrapped onto a
  line of their own in a narrow pane, at different places by width. The
  settings moved behind a gear (⚙) at the toolbar's right, a view of their
  own with each setting's text and its choices as buttons; the toolbar
  holds only the tabs. Pressing the gear again goes back to the graph.
- 2026-12-14 (#17): the graph fills the pane. The narrower graph (6% under
  the width estimate) left an unused strip at the right, and subjects cut
  by counting characters at 6.6 px (about 5 px drawn) stopped far short of
  the author. Now the markup is 100% wide with no width given, the right
  column is drawn in a nested svg at x=100%, the floats get width 100%
  (without it a float's frame fell back to 300 px), and a mask fades each
  row's text out 6 px before the author and date. Laid out text may run 6%
  past the estimate plus 8 px; the mask cuts it.
- 2026-12-14 (#18): what a graph row shows is the person's choice: author,
  date, tags and remote branches, as four toggles under Show in the graph.
  They change only what is drawn: folding, lanes and branch colors still
  read every ref, so hiding tags does not make a tagged commit quiet. The
  tooltip keeps everything. With remote branches hidden, a local branch is
  not marked ⇅. Defaults come from four boolean userConfig options; the
  prefs atom got a shape tag, so a value from before reloads cleanly.
  On and off as two buttons read ambiguously (which shade is on?), so each
  is a check box (☑/☐ on a plain Button) with its text under it, Tag-only
  commits among them; folding keeps its three buttons. A drawn switch in a
  Button that holds a row was refused by this build: a Button holds only
  strings and Text.
  After review: a toggle is worked out inside the prefs update, so two
  presses before a redraw both count; the dot is larger only where a label
  is drawn; "true"/"false" written as text in userConfig are read; and in
  VS Code, whose font is not measured, the fade before the author and date
  starts at the layout's wider 6.6 px per character.
- 2026-12-15 (#19): the desktop app shows no pane either when it follows a
  session on another computer through Remote Control, as the mobile app
  does not: `/branchline` answers, the side area stays empty. The README's
  known issue now covers both, with a FAQ entry on what to do instead.
- 2026-12-16 (#22, #23): the directory refused every version after 0.3.9.
  #22: the README said a version reaches the directory "after Anthropic has
  checked it", which reads as Anthropic's backing; it says "the Claude
  plugin directory" now. #23: in an update every image must be as in the
  live version, or all must go, and the website's new screenshots were in
  docs/ on main, so part of the plugin. The website moved to the gh-pages
  branch (Pages source gh-pages /), main keeps 0.3.9's images, and the
  README shows the new screenshots from the website's address.
- 2026-12-16 (#24): the directory scans its tracked branch, which was
  main, so 0.4.1 went live from 7f84cef with commits after the release.
  The Release workflow now moves a release branch to each release commit,
  and the directory follows release. It starts at 7f84cef, the live
  version. Auto-publish can then be on: only releases reach it.
- 2026-12-16 (#27): Claude Code on the web runs the mod in a cloud
  session, and /branchline answers, but the web app placed the pane in one
  session (no repository) and not in another (a repository on main), with
  no Plugin entry in the side area's + menu. Documented as a known issue
  and in the FAQ, as for Remote Control (#19).
- 2026-12-16 (#28): /branchline answers from the result of $.ui.open:
  "opened its pane with the latest history" when placed, else that it read
  the history and the app's reason. "Branchline updated." read as a new
  version. In the web and Remote Control cases the app may still report the
  pane as placed; the FAQ does not quote the reply.
- 2026-12-16 (#29): /branchline graph and /branchline branches answer as
  text in the chat (hooks/core/report.ts), for where the app shows no pane.
  A code block of plain text, not a Markdown table, so it reads the same
  whether or not the chat renders Markdown. The graph is folded and cut at
  40 lines, each group at 25 branches. The text goes to the model too, so
  Claude can be asked about it; the pane's answer names both commands when
  the app reports no pane.
- 2026-12-18 (#30): the VS Code extension lays a position "absolute" Box out
  in the flow and draws a transparent color as plain text, so the floats
  from #14 and #15 opened large gaps and their buttons sat apart from their
  chips. On the vscode surface nothing floats: the graph is cut into slices
  stacked in the flow, each folded or expanded run's row a slice of its own
  with a visible Expand or Fold beside it. Stacked in a browser the slices
  are the same picture as the whole graph, pixel for pixel. Whether the
  extension makes a row with a button taller than its 24 px slice, which
  would break the line there, is not measured. The desktop app keeps the
  chips and floats.
- 2027-01-01 (#32): long-lived branches are not counted as ones that can go,
  in `/branchline branches` or by **Delete merged branches**. `release` is
  merged into `main` by design and was counted. The list is short and fixed,
  of the usual names: `main`, `master`, `trunk` (default branches, also when
  the base is another one), `develop`, `dev` (integration), `release`,
  `staging`, `production` (what is released or deployed) and `gh-pages` (a
  published site). Names match exactly, so a finished `release/1.0` or
  `dev/login` is cleaned up like any branch. The rule is `canGo` in
  `hooks/core/details.ts`; deleting one such branch after opening it only asks
  `canDeleteHere`, as before. A setting for other names is not built until
  someone asks.
