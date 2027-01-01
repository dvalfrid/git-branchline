# Branchline

[![Checks](https://github.com/dvalfrid/git-branchline/actions/workflows/checks.yml/badge.svg)](https://github.com/dvalfrid/git-branchline/actions/workflows/checks.yml)

[git-branchline.codeby.se](https://git-branchline.codeby.se)

`git-branchline` is a Claude Code mod that shows the Git history of the
session's repository in a pane beside the chat: branches, tags, remotes,
where `HEAD` is, and how each branch stands against the default branch. The
pane updates by itself when the history changes: a commit, fetch, pull,
checkout or merge, whether Claude ran it or you did in a terminal or another
Git client.

![The Branchline graph updating as commits, a merge and new branches land](docs/branchline.gif)

## Features

- **Graph tab**: the commit graph, colored by branch, with ref pills, `HEAD`
  marked, and a card on hover with the commit, its refs and a folded row's
  commits, its lines broken to fit the pane. Long quiet stretches fold into
  one row when the graph does not fit; **Expand**, a small chip on a folded
  row, shows its commits, and **Fold** folds them again. Commits only a tag
  keeps are hidden; the settings behind **⚙** change both (see Settings).
- **Branches tab**: branches grouped as Active, Local and remote, Remote only
  and Old local, with age, ahead/behind bars and status, the first 30 of a
  group at a time. Open a branch to see its commits and most changed files,
  ask Claude about it, copy its name, or delete it.
- **A row above the prompt** opens the pane while it is closed, with the
  checked-out branch and how it stands against the base.
- **Terminal**: a text graph in the style of `git log --graph`.
- `/branchline` opens the pane and reads the repository again.
- **In the chat, where there is no pane:** `/branchline graph` answers the
  newest commits as a text graph, and `/branchline branches` the branches
  and how each stands against the base. Both work everywhere, also on the
  web and through Remote Control.

<img src="https://git-branchline.codeby.se/screenshot-graph.png" width="420" alt="The Graph tab in the Claude desktop app: a repository with several branches, release tags and folded stretches"> <img src="https://git-branchline.codeby.se/screenshot-branches.png" width="420" alt="The Branches tab: active branches with HEAD marked, how far each is behind and ahead of main, and branches that are only on the remote">

<img src="https://git-branchline.codeby.se/screenshot-tooltip.png" width="420" alt="Hovering the HEAD row: a card with the commit's id, date, author and full message, and its refs"> <img src="https://git-branchline.codeby.se/screenshot-expand.png" width="420" alt="A folded row of seven commits on a branch, with its Expand chip"> <img src="https://git-branchline.codeby.se/screenshot-fold.png" width="420" alt="The same stretch expanded, its seven commits in the graph and Fold on the newest"> <img src="https://git-branchline.codeby.se/screenshot-settings.png" width="420" alt="The settings behind the gear: Fold quiet stretches as Auto, Always or Never, and under Show in the graph a check box for Author, Date, Tags, Remote branches and Tag-only commits, each with what it does">

Branchline only reads the repository. The one exception: it can delete a
**merged local** branch with `git branch -d` (which refuses unmerged work),
after two presses. Anything else that changes the repository, such as
`git branch -D` or deleting a branch on a remote, is handed to Claude as a
prompt for you to send, and runs with Claude's usual permission prompts.

### What it runs, reads and sends

- **One program, `git`, to read the repository.** Branchline starts no other
  program. It runs `git` in the session's repository, as a list of
  arguments, never through a shell. Some arguments come from the repository
  itself, so they are not all fixed text: when you open a branch in the
  Branches tab, its name goes to `git log` and `git diff --numstat` to list
  its commits and changed files, and **Delete** passes it to
  `git branch -d`. A branch name is always a single argument: a revision
  for `git log` and `git diff`, and after `--` for `git branch -d`. Git
  allows no branch name that starts with `-`, so it is never read as an
  option, and it is never run as a command. It never runs `git fetch`, `pull` or `push`, so
  `git` makes no network connection for it.
- **When it runs.** At the start of each session, then every 5 seconds a
  cheap check of the refs and `HEAD` (`git for-each-ref`, `git rev-parse`),
  and the full read (`git log`, `git for-each-ref`) only when that check sees
  a change. Also after Claude runs `git`, and when you use the pane or
  `/branchline`.
- **One file of its own.** It reads its own `plugin.json` to know its
  version, for the notice after an update.
- **Two values kept on your machine.** Your settings from the pane, and
  the version last run, in Claude Code's own store for plugins.
- **Nothing leaves your machine.** Branchline makes no network calls and
  sends nothing anywhere: not to Code By AB, not to Anthropic, not to
  anyone else. What it shows in the pane is drawn by Claude Code on your
  computer and is not added to the conversation with Claude.
- **What it reads of the conversation.** Only the command text of Claude's
  Bash and PowerShell calls, after they have run, to see whether they ran
  `git`; if so it reads the repository again. It does not change the call,
  keeps nothing of it and sends it nowhere. It reads no messages.
- **`/branchline`.** The one command it adds, which opens the pane and
  reads the repository again; `/branchline graph` and `/branchline branches`
  answer the same history as text in the chat. All three only read.

Its hooks, all in `hooks/register.tsx`:

| Hook | What it does |
|---|---|
| `session.start`, `session.attach` | Adds `/branchline`, opens the pane, starts the 5-second check, shows the update notice once |
| `command.run` (`/branchline`) | Answers that command only: opens the pane and reads the repository, or with `graph` or `branches` answers the history as text |
| `tool.call` (Bash, PowerShell) | After the call, reads the repository again if the command ran `git` |
| `ui.render` (its pane, the row above the prompt) | Draws them |
| `ui.close` (its pane) | Notes that the pane was closed, so the row above the prompt offers to open it |

None of them changes or stops anything else: the session, tool-call and
close hooks pass the event on unchanged, and the command and drawing hooks
answer only for Branchline's own command, pane and row.

## Try it

In any session whose folder is a Git repository:

- Type `/branchline`. The pane opens on the Graph tab and shows the history.
- Ask Claude to "make a branch called demo and commit a small change on it".
  The new branch and its commit appear in the graph as the commit lands.
- Open the **Branches** tab and press a branch: its commits and most changed
  files show, with buttons to ask Claude about it or copy its name.
- Ask Claude "which of my branches are merged into main?", then delete one
  of them from the Branches tab with **Delete** and the confirmation.

## Install

### From the Claude plugin directory

Branchline is in the Claude plugin directory, so there is no
marketplace to add:

- **In the Claude app:** open **Customize** → **Plugins**
  ([claude.ai/customize/plugins](https://claude.ai/customize/plugins)),
  search for **Branchline**, open it and press **Add**. A plugin added there
  reaches Claude Code through your account.
- **In a Claude Code terminal:** run `/plugin`, search for **Branchline** on
  the **Discover** tab and install it.

A new version reaches the directory a while after its release here, so the
directory can be a release or two behind this repository.

### From this repository

For the newest release at once, add this repository as a marketplace. At
the prompt of a Claude Code terminal session:

```
/plugin install git-branchline --marketplace dvalfrid/git-branchline
```

Answer `y` to add the marketplace, then pick a scope (user scope loads it in
every session).

From a shell:

```
claude plugin install git-branchline --marketplace dvalfrid/git-branchline
```

In the Claude desktop app, where `/plugin` does not run:

1. Open **Plugins**: in the left sidebar, or under **Settings** → **Plugins**,
   depending on the app's version. Press **Add**, then **Add marketplace**
   and **Add from a repository**.

   <img src="docs/install-1-add-marketplace.png" width="430" alt="The Add marketplace dialog: Browse Anthropic sources, or Add from a repository">

2. Enter `dvalfrid/git-branchline` as the URL and press **Sync**.

   <img src="docs/install-2-repository.png" width="430" alt="The Add marketplace dialog with a URL field for a GitHub owner/repo or a Git URL">

3. The **Directory** opens on the marketplace. Pick **Branchline** (or press its
   **+**).

   <img src="docs/install-3-directory.png" width="700" alt="The plugin Directory showing the git-branchline marketplace and its Branchline plugin">

4. Choose **Install** → **Install for me** to have it in every project on
   this machine, or a project scope to share it through `.claude/` or keep
   it in `.claude.local/`.

   <img src="docs/install-4-install.png" width="700" alt="The plugin in the Directory with the Install menu open: Install for me, Install for project (shared), Install for project (personal)">

A plugin installed from a terminal at the user scope also loads in the
desktop app.

The install clones over SSH and falls back to HTTPS, so no GitHub key is
needed. An update clones over SSH without that fallback: if it fails with
"Permission denied (publickey)", see the [FAQ](#faq). It may say that two userConfig options are not set: both have
defaults (see Settings), so there is nothing to configure.

Requires Git on `PATH`. Git 2.41 or later reads ahead/behind counts in one
call; older versions fall back to one `rev-list` per branch, which takes
seconds in a repository with hundreds of branches. Tried with Git 2.56.

<details>
<summary>Don't have Git? Install it first</summary>

| System | Command |
| --- | --- |
| Windows | `winget install --id Git.Git -e` |
| macOS | `xcode-select --install` (or `brew install git`) |
| Ubuntu, Debian | `sudo apt install git` |
| Fedora | `sudo dnf install git` |

Then restart Claude, and check with `git --version`. Installers for every
system are on [git-scm.com](https://git-scm.com/downloads).

</details>

Needs Claude Code 2.1.284 or later. An older version refuses the mod's code,
and the pane does not load (see the [FAQ](#faq)). The tests pass from 2.1.284;
it is tried by hand with 2.1.326 and later, in the desktop app and the
terminal. The mod API also changes between versions: if a newer Claude Code
breaks Branchline, say so in an issue.

### Turn it off or on

Branchline is a mod: it starts working as soon as it is installed. In every
session it opens its pane, adds a row above the prompt and checks the
repository every 5 seconds (see [What it runs, reads and
sends](#what-it-runs-reads-and-sends)). Closing the pane only hides it for
that session.

To turn it off without uninstalling it:

```
claude plugin disable git-branchline@git-branchline
```

and to turn it on again:

```
claude plugin enable git-branchline@git-branchline
```

In a Claude Code session in a terminal you can also run `/plugin` and
disable or enable Branchline in its list of installed plugins. The change
applies to new sessions, and to a running one after `/reload-plugins`; in
the desktop app, start a new session. Add `--scope project` or
`--scope local` if you installed it for a project rather than for yourself.
Turned off, it runs nothing and shows nothing; your settings are kept for
when you turn it on again.

### Update and uninstall

An install from the Claude plugin directory follows the directory, not this
repository's releases. If you added Branchline in the Claude app, the desktop
app runs the copy synced from your account (under `~/.claude/plugins/synced`),
and after a new version a new session there can still run the older one.
Claude Code in a terminal
[syncs that copy in the background at each start](https://code.claude.com/docs/en/plugins/loading.md#synced-plugins):
start `claude` once in a terminal, signed in with the same account, then
start a new session in the app.

The rest of this section is for an install from this repository.

A new release reaches you when you ask for it, then restart Claude Code:

```
claude plugin update git-branchline@git-branchline
```

Claude Code can also update it by itself. That is off by default for a
marketplace that is not Anthropic's. To turn it on, run `/plugin` in a Claude
Code session in a terminal, open the Marketplaces tab, select `git-branchline`
and turn on auto-update. Alternatively, add `"autoUpdate": true` next to
`source` in the marketplace's entry under `extraKnownMarketplaces` in
`~/.claude/settings.json`. The update runs a few minutes after your first
message in a session and applies after `/reload-plugins` or the next start.

After an update, Branchline says so once: a short notice, and a line at the
top of the pane with a **What's new** link to the release, which stays until
you dismiss it with ✕. A fresh install shows none.

To remove it:

```
claude plugin uninstall git-branchline@git-branchline
claude plugin marketplace remove git-branchline
```

## Known issues

- In the desktop app, after a click in the pane, it can stop scrolling a
  couple of rows short of its top while it holds the keyboard. Press Esc (the
  pane says so). Reported as
  [anthropics/claude-code#111465](https://github.com/anthropics/claude-code/issues/111465).
- In VS Code, a pane cannot be scrolled from code
  ([anthropics/claude-code#104733](https://github.com/anthropics/claude-code/issues/104733)).
  Branchline has not been tried there yet.
- Following a session on another computer through Remote Control, in the
  Claude mobile app or in the desktop app, `/branchline` works (it answers
  that it read the history) but the pane is not shown: the app has no place for
  a mod's pane there. See the [FAQ](#the-pane-does-not-show-in-a-session-on-another-computer).
- In Claude Code on the web (claude.ai/code), `/branchline` works but the
  pane is often not shown: the web app placed it in one cloud session and not
  in another. See the [FAQ](#the-pane-does-not-show-in-claude-code-on-the-web).

## FAQ

### The pane does not show in a session on another computer

`/branchline` answers that it read the history, but no pane opens, and the
side area has no tab for it. This happens when the session runs on another
computer and you follow it through Remote Control: from the desktop app on
your laptop, say, while the session runs on your desktop computer, or from
the mobile app.

Branchline runs in Claude Code on the computer that runs the session, and
it does read the repository there. The pane would be drawn by the app in
front of you, which has no place for a mod's pane in a session from another
computer. Branchline cannot change that. To see the history:

- Type `/branchline graph` or `/branchline branches`: the history as text,
  in the chat.
- Run the session on the computer in front of you, in a clone of the
  repository there.
- Or, on the other computer, run `claude` in a terminal: Branchline draws
  its graph as text there.

### The pane does not show in Claude Code on the web

`/branchline` answers that it read the history, but no pane opens, and the
side area's + menu has only Changes, Files and Side chat. This happens in Claude
Code on the web (claude.ai/code), in a cloud session.

Branchline runs in the cloud session and reads its repository, and it asks
for its pane the same way everywhere. Whether the pane is shown is up to the
web app, which shows it in some sessions (once, as a side tab "Plugin
git-branchline") and not in others. Branchline cannot change that. To see the
history:

- Type `/branchline graph` or `/branchline branches`: the history as text,
  in the chat.
- Use the Claude desktop app, or VS Code, with the repository on your own
  computer.
- Or run `claude` in a terminal there: Branchline draws its graph as text.

### The pane does not open, or "hooks module did not load"

```
git-branchline: hooks module did not load: …register.tsx, compiled line …:
$ is passed to "update", imported from "claude-code": …
```

The Claude Code you run is older than 2.1.284, which Branchline needs. Check
with `claude --version`. The desktop app and the `claude` command in a
terminal update separately: the desktop app runs a copy of its own, so a
current desktop app says nothing about the `claude` on your `PATH`. Update
the terminal one with `claude update`, and the desktop app from its own menu,
then start a new session.

### The update fails with "Permission denied (publickey)"

```
× Failed to update plugin "git-branchline@git-branchline": Failed to clone repository: …
Load key "…": invalid format
git@github.com: Permission denied (publickey).
```

Your own `git` and `gh` can work over SSH while this fails. Claude Code
clones the plugin from `git@github.com:` and runs Git with its own SSH
command, `ssh -o BatchMode=yes -o StrictHostKeyChecking=yes`. That overrides
`core.sshCommand` in your `.gitconfig`. On Windows the bare `ssh` then is the
one bundled with Git for Windows (`C:\Program Files\Git\usr\bin\ssh.exe`),
and that one cannot reach an SSH agent such as 1Password or the Windows
OpenSSH agent. If your key lives only in the agent, and `~/.ssh/config`
points `IdentityFile` at the `.pub` file, that ssh finds no key it can use.

Here are the ways around it, from the most lasting to the quickest:

1. **Tell Claude Code which ssh to use.** If `GIT_SSH_COMMAND` is already set,
   Claude Code keeps it and adds its own options. Put it in the `env` block
   of `~/.claude/settings.json`:

   ```json
   {
     "env": {
       "GIT_SSH_COMMAND": "C:/Windows/System32/OpenSSH/ssh.exe"
     }
   }
   ```

   Then quit Claude Code fully, the desktop app included, and start it again.
   It only affects Claude Code. Use the ssh that already works for you, the
   one `core.sshCommand` names. If your agent asks you to approve the key,
   approve it in time, or the clone ends with "Connection reset".

2. **Let Git for Windows use the system's ssh.** Run the Git for Windows
   installer again and choose **Use external OpenSSH**. Git then has no ssh
   of its own, and every program that runs `git` uses Windows OpenSSH.

3. **Update once over HTTPS.** The repository is public, so no sign-in is
   needed. In PowerShell:

   ```powershell
   $env:GIT_CONFIG_COUNT='1'; $env:GIT_CONFIG_KEY_0='url.https://github.com/.insteadOf'; $env:GIT_CONFIG_VALUE_0='git@github.com:'; claude plugin update git-branchline@git-branchline
   ```

   This holds for the rest of that window, so close it afterwards. In bash:

   ```bash
   GIT_CONFIG_COUNT=1 GIT_CONFIG_KEY_0='url.https://github.com/.insteadOf' GIT_CONFIG_VALUE_0='git@github.com:' claude plugin update git-branchline@git-branchline
   ```

4. **Fetch everything from GitHub over HTTPS.**
   `git config --global url."https://github.com/".insteadOf git@github.com:`
   is also lasting, but it moves all your GitHub repositories to HTTPS,
   pushes too, and they then need the credential manager or `gh auth`.

Turning on auto-update does not get around it: the background update clones
the same way and stops at the same error.

## Settings

Three settings, kept between sessions. Change them behind **⚙** at the right
of the pane's tabs, where each is listed with what it does. Their defaults are the plugin's options, set
with `claude plugin configure git-branchline@git-branchline` (stored under
`pluginConfigs` in `~/.claude/settings.json`); a change made in the pane wins
over them:

| Setting | Values | Default |
|---|---|---|
| `foldQuietStretches` | `auto` (only when the graph does not fit), `always`, `never` | `auto` |
| `showTagOnlyCommits` | `true`, `false` | `false` |
| `showAuthor` | `true`, `false` | `true` |
| `showDate` | `true`, `false` | `true` |
| `showTags` | `true`, `false` | `true` |
| `showRemoteBranches` | `true`, `false` | `true` |

**Fold quiet stretches** is Auto (folds when the graph does not fit), Always
or Never. A folded row lists its commits when you hover it, and **Expand** on it shows
them in the graph.

**Show in the graph** is a list of check boxes, each with what it does:
**Author**, **Date**, **Tags**, **Remote branches** (labels such as
`origin/main`) and **Tag-only commits**. The subject and the lanes always
show, and the tooltip keeps everything. With neither author nor date, the
subject gets the whole row. The terminal's text graph follows the same
choices.

## Develop

Get a copy of this repository, following
[GitHub's instructions for cloning a repository](https://docs.github.com/en/repositories/creating-and-managing-repositories/cloning-a-repository).
Then point Claude Code at the folder:

```
claude --plugin-dir <path to the folder>
```

The folder is watched, and the mod reloads when you save. In the desktop app,
add the folder to `CLAUDE_CODE_PLUGIN_DIRS` in the `env` block of
`~/.claude/settings.json` (and `"CLAUDE_CODE_PLUGIN_DIR_WATCH": "1"`), then
quit the app fully and start it again.

Checks:

```
claude plugin validate .
claude plugin test .
node scripts/check.mjs
tsc -p .
```

`tsc` is TypeScript 5; see [its download page](https://www.typescriptlang.org/download) for how to get it.

See [CONTRIBUTING.md](CONTRIBUTING.md) for how the code is laid out and how
to send a change, and [ROADMAP.md](ROADMAP.md) for what is planned and why
things are the way they are.

## License

[MIT](LICENSE)