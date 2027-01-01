# Changelog

All notable changes are listed here. Versions follow
[Semantic Versioning](https://semver.org/).

## Unreleased

- The README and CONTRIBUTING point to GitHub's instructions for cloning, so
  that the plugin directory's check does not read them as a command that
  downloads and runs code (#13).
- The README says what to do when the desktop app still runs an older
  version after a release of a plugin added from the directory.
- Long-lived branches (`main`, `master`, `trunk`, `develop`, `dev`,
  `release`, `staging`, `production`, `gh-pages`) are no longer counted as
  merged branches that can go, and **Delete merged branches** leaves them.
  Each can still be deleted by itself (#32).

## 0.5.0 (2027-01-01)

- In VS Code, a graph with folded stretches no longer opens large gaps,
  and Expand and Fold work again: the graph is drawn in slices with a
  visible Expand or Fold beside each folded row (#30).
- `/branchline graph` and `/branchline branches` answer the history as
  text in the chat: a text graph of the newest commits, and the branches
  and how each stands against the base. They work where the app shows no
  pane, such as Claude Code on the web and Remote Control (#29).
- `/branchline` says what it did: "Branchline opened its pane with the
  latest history.", or, where the app shows no pane, that it read the
  history and why there is no pane. It used to say "Branchline updated.",
  which read as a new version (#28).
- The README says that the pane is often not shown in Claude Code on the
  web, with a FAQ entry on what to do instead (#27).
- The README and the website say how to install Git, for those who do not have it (#26).
- A release also moves the `release` branch, which the Claude plugin
  directory follows, so only releases reach the directory (#24).
- The website moved to the `gh-pages` branch, and the README shows its
  screenshots from the website. The plugin keeps the images of 0.3.9, which
  the plugin directory needs to accept an update (#23).
- The README and the website say that Branchline is in the Claude plugin
  directory, and how to add it from there (#21, #22).
## 0.4.1 (2026-12-16)

- The short description, shown in the plugin directory, says what Branchline
  is for and that it never changes the repository without asking (#20).

## 0.4.0 (2026-12-16)

- The README says why the pane does not show when you follow a session on
  another computer through Remote Control, from the desktop app too, and
  what to do instead (#19).
- Choose what each row of the graph shows, behind the gear under **Show in
  the graph**: author, date, tags and remote branches, each a check box with
  what it does, beside Tag-only commits. The tooltip keeps everything, a row with neither author nor date gives the
  subject the room, and the terminal follows the same choices. The plugin's
  options `showAuthor`, `showDate`, `showTags` and `showRemoteBranches` give
  the defaults (#18).
- The graph fills the pane's width: author, date and the Expand and Fold
  chips sit at the right edge, the settings gear lines up with them, and a
  long subject runs on until it fades out just before the author (#17).
- The settings moved behind a gear at the right of the tabs, each with what
  it does: Fold quiet stretches as Auto, Always or Never (Always was only
  in the plugin's options before), and Show tag-only commits.
  The toolbar looks the same at every width (#16).
- **Expand** and **Fold** are small blue chips drawn in the graph, the size
  of the HEAD label, and the graph is one drawing again: its lines no longer
  break at a folded row, at any pane width (#14).
- Hovering a commit or a folded row in the graph shows a card drawn in the
  graph, its lines broken to the pane's width, instead of the app's tooltip,
  which put every line on one and grew as wide as all of it (#15). A row
  with no room for the whole card gets a card of one line over itself.
- The website and README show the Expand chips and the hover card in new
  screenshots.

## 0.3.9 (2026-12-14)

- **Expand** and **Fold** beside a folded row are plain text the size of
  the row's own text, not a button taller than the row, and the graph's
  line runs on through that row without a break.

## 0.3.8 (2026-12-14)

- The README lists Branchline's hooks and what each does, which `git`
  commands take a branch name and how, and what it reads of the
  conversation (only the command text of Bash and PowerShell calls).
- The contributors' `CLAUDE.md` moved to `.claude/CLAUDE.md`: Claude Code
  loads it there when you develop Branchline, and the plugin root no longer
  has a `CLAUDE.md` that is never loaded for users. The docs point to
  TypeScript's own download page instead of an install command.

## 0.3.7 (2026-12-14)

- In a narrow pane the graph's text no longer runs together. A row's
  author and date are shortened to fit: the date alone, then the date
  without its year, then nothing (hover the row for all of it), so they
  never cover the subject, the pills or the lanes.

## 0.3.6 (2026-12-14)

- In a narrow pane with folded rows, the graph's lines no longer break and
  shift sideways at each **Expand** row. The graph was drawn at least 360 px
  wide and scaled down to fit, and the slices beside a button were scaled
  less than the rest. It is now drawn at the pane's own width, down to
  200 px.

- A privacy policy on the website (Branchline collects and sends nothing),
  linked from `plugin.json` for the plugin directory, and the README says
  what Branchline runs and reads.
- The README says how to turn Branchline off and on again without
  uninstalling it, when it runs `git`, what it keeps on your machine, and
  that it sends nothing anywhere.

## 0.3.5 (2026-12-03)

- A folded row in the graph ("9 commits") has an **Expand** button that
  shows that stretch's commits alone; **Fold** on its newest commit folds it
  again. Before, the only way was to turn folding off for the whole graph.

## 0.3.4 (2026-11-30)

- After an update, Branchline says so once at the next start: a notice
  such as "Updated to 0.3.4", and a line at the top of the pane
  with a link to that release until you dismiss it. A fresh
  install shows none, and so does the first start after updating from 0.3.3
  or earlier, which kept no version to compare with.
- The website said Branchline needs Claude Code 2.1.326; it says 2.1.284,
  as the README does.

## 0.3.3 (2026-11-25)

- The README has a FAQ. Its first entry covers an update that fails with
  "Permission denied (publickey)" when the SSH key lives in an agent, with
  ways around it. The README also explains how to turn on auto-update.
- The README says Branchline needs Claude Code 2.1.284 or later (measured,
  where it said 2.1.326), and a FAQ entry covers a pane that does not load
  because the `claude` in the terminal is older than the desktop app.
- Fixed: in a narrow pane the Branches tab lost the branch names, and the
  age was drawn over the dot. A narrower pane now gets shorter ahead/behind
  bars and a short age ("3w"), then the counts as text ("↓49 ↑4") instead of
  a bar, then no age, so the name keeps its room.

## 0.3.2 (2026-11-21)

- The plugin's icon, documentation and support links are set in
  `plugin.json`, where the plugin directory reads them.
- The author and the marketplace's owner are Code By AB.

## 0.3.1 (2026-11-21)

- Fixed: a branch name holding backticks (Git allows them) is shown and put
  in a prompt exactly, instead of with `'` in their place or broken apart.
- `git diff` runs with `--no-ext-diff --no-textconv`, so a repository's own
  diff programs never run.
- The plugin is now called **Branchline** in the desktop app's Directory and
  in the plugin list, without "for Claude Code".

## 0.3.0 (2026-11-21)

- The desktop app's plugin Directory shows the plugin as **Branchline for
  Claude Code**, with a description, instead of "Git branchline".

## 0.2.0 (2026-11-21)

- All the pane's buttons are in one row under the headline.
- A branch group shows its first 30 branches, with **Show all N branches**
  below; each branch is a drawing of its own, and a repository can have
  hundreds.
- **Fold quiet stretches** and **Show tag-only commits** sit beside the tabs
  as check boxes, kept between sessions. Their defaults are settings
  (`userConfig`). A folded row lists its commits on hover.
- Changing either setting opens the pane again. After any other press, while
  the pane holds the keyboard, it says "Esc to scroll freely": the desktop
  app can then stop scrolling short of the pane's top.
- An icon for the plugin directory (`.claude-plugin/icon.png`, drawn from
  `assets/icon.svg`).
- An animated picture of the graph in the README (`docs/branchline.gif`).
- A website at https://git-branchline.codeby.se, served by GitHub Pages from
  `docs/`.

## 0.1.0 (2026-11-20)

First public version.

- Graph tab: commit graph colored by branch, ref pills, `HEAD`, hover
  tooltips, folding of quiet stretches, tag-only commits on request.
- Branches tab: grouped branches with age, ahead/behind and status; open a
  branch, ask Claude about it, copy its name, delete merged local branches.
- A row above the prompt that opens the pane while it is closed.
- Text graph in the terminal.
- Live updates after Claude's Git commands and every 5 seconds.
- `/branchline` command.