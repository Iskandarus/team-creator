# Other kits

What eight kits of the same kind as the default one have and lack. The survey was made on 2026-12-14 from each kit's own repository and documents, read on the web with nothing downloaded or run. Kits change, so a kit is read again before a team is built on it, and its profile ([kit-contract.md](../kit-contract.md#the-profile)) is what the check compares with the kit's files.

Example profiles of three of them, spec-kit, BMAD-METHOD and ccpm, each read at its pin with nothing of it run, are in [specs/kits/](../../specs/kits/); [the guide](../../guide.md#the-kit-at-hand) says how the creator writes one for a kit it has none for.

The kits are not smaller copies of one another: they differ in shape. What nearly all of them share is small: a way to put files into the project, a list of tasks an agent reads and marks, a command that starts the work, and state on disk. Everything else is there in some and absent in others, which is why the core of a profile is short.

## What each has and lacks

Y yes, P partly, N no, nc not confirmed from what was read, which is not the same as absent. A profile has no word for "not confirmed": it is written as `lacks` until the kit's files show it.

| Kit | Install | Configuration | Entry command | Worktrees | Form check | Hooks | Board | Roadmap | Asks the owner | Testers | Review | Journal | Cloud checks |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| github/spec-kit | Y, tags, a manifest with hashes | P, no single file | Y, `/speckit-implement` | nc | P, analyze only | P, its own, not git | nc | nc | P, `/speckit-clarify` in the chat | nc | P, checklists, converge | nc | nc |
| automazeio/ccpm | P, copy or symlink, no tags | N | Y, plain-language triggers | Y, per epic | nc | nc | P, issues as state | P, PRD to epic | nc | nc | nc | Y, `updates/` files | nc |
| eyaltoledano/claude-task-master | P, npm or MCP | Y, `.taskmaster/config.json` | Y, `next`, MCP tools | nc | nc | nc | P, tags as lists | P, PRD to `tasks.json` | nc | P, `testStrategy` field | P, status `review` | nc | nc |
| bmad-code-org/BMAD-METHOD with bmad-loop | Y, npx, non-interactive | Y, TOML in layers | Y, `bmad-build-auto`, the loop | P, an option of the loop | P, `[verify]` commands | nc | Y, publishes to Jira, Linear, GitHub | Y, a ticket tree | Y, per-ticket flags, decisions | P, test audit | Y, a fresh session | P, a tab of its screen | nc |
| snarktank/ralph | P, copy or plugin, no tags | N | Y, `ralph.sh` | N | P, in the prompt | nc | N | P, a `priority` field | N | N | N | Y, `progress.txt` | N |
| Yeachan-Heo/oh-my-claudecode | Y, plugin or npm | Y, `.claude/omc.jsonc` | Y, `/autopilot`, `/team` | P, an option | nc | P, Claude hooks | N | P, `goals.json` | Y, Telegram, Discord, Slack | P, a verify stage | Y | Y, sessions, ledger | nc |
| gastownhall/gastown | P, global tools, outside the project | Y, per repository | Y, `gt sling` | Y | nc | P, Claude hooks | P, its own list and dashboard | P, convoys | Y, escalations | nc | P, merge-queue gates | Y, events | P, Docker only |
| github/gh-aw | Y, a `gh` extension | Y, Markdown with front matter | P, triggers in Actions | nc | N | nc | N | P, safe outputs | nc | P | P, logs | P | Y, runs in Actions |

The survey had no column for `tasks`, whose form is in the notes below where it was seen, for `longRuns`, one session after another without the owner, or for `update` apart from the install.

## The kits and their sources

- **github/spec-kit** (MIT, v1.5.0 of 2026-12-09): `specify init --here --force --non-interactive --integration claude`; the tool itself is global (`uv tool install`, Python 3.11 or newer). It writes `.specify/` with `integration.json`, the hashes of its files, and `.claude/skills/`; tasks are checkboxes in `specs/*/tasks.md`, with no states. Source: `docs/installation.md` and `docs/upgrade.md` of [its repository](https://github.com/github/spec-kit).
- **automazeio/ccpm** (MIT, no tags or releases): a clone and a symlink of `skill/ccpm` into `.claude/skills/`. Tasks are files under `.claude/epics/<feature>/`, synced to GitHub issues, with `depends_on`, `parallel` and `conflicts_with`; a worktree `../epic-<name>/` for each epic. Source: the README and `skill/ccpm/references/` of [its repository](https://github.com/automazeio/ccpm).
- **eyaltoledano/claude-task-master** (MIT with Commons Clause by its README, not confirmed; tags `task-master-ai@x.y.z`): `task-master init`, interactive without `--rules`. Tasks are in `.taskmaster/tasks/tasks.json` with the states `pending`, `in-progress`, `review`, `done`, `deferred` and `cancelled`. Source: the README, `docs/configuration.md` and `docs/task-structure.md` of [its repository](https://github.com/eyaltoledano/claude-task-master).
- **bmad-code-org/BMAD-METHOD** (MIT, v7.2.1 of 2026-12-07): `npx bmad-method install -m method -t claude-code -y`, with Node 22 or newer and uv. `_bmad/config.toml` has a team and a personal layer, tickets have the states `planned` to `done` and `blocked` with a reason, outside trackers are mapped, and the loop has a written contract. bmad-loop is a separate tool, before 1.0, experimental on native Windows. Where its Claude files land is not confirmed. Source: the README and `docs/reference/` of [its repository](https://github.com/bmad-code-org/BMAD-METHOD).
- **snarktank/ralph** (MIT, no tags, last commit 2026-02-02): `ralph.sh` and a prompt file copied into `scripts/ralph/`; stories are in `prd.json` with `passes` true or false, and each gets a fresh context. It needs `jq`. Source: [its repository](https://github.com/snarktank/ralph).
- **Yeachan-Heo/oh-my-claudecode** (MIT, v5.8.10 of 2026-12-01): a plugin and `/omc-setup`, which writes the user's own `~/.claude/CLAUDE.md` unless `--local` is given; its state is in `.omc/`. Source: the README and `docs/REFERENCE.md` of [its repository](https://github.com/Yeachan-Heo/oh-my-claudecode), read in part.
- **gastownhall/gastown** (MIT, v1.2.1 seen): the work lives in `~/gt/`, outside the project; it needs Dolt, Beads and tmux. Source: [its repository](https://github.com/gastownhall/gastown).
- **github/gh-aw** (MIT, v1.4.12 of 2026-12-14): workflows compiled to lock files that run in GitHub Actions on triggers; no task list, secrets in the repository. Source: [its repository](https://github.com/github/gh-aw).

Seen and not counted: BloopAI/vibe-kanban (being shut down), OrchestratorInc/agent-orchestrator (a desktop app), ryanmac/code-conductor (stale) and davehunter-dev/tickwork (small, but the closest in shape: a GitHub Projects board and roles).

## What others have beyond the capabilities

A configuration with a team and a personal layer; a mapping to outside trackers; which tasks may run together or conflict, written on the task; a reason on a blocked task; a fresh context for each task and a stop word; a merge queue that finds the failing change; a manifest of hashes that shows edited kit files; notices to several messengers; an agent that only reads, with its writes applied separately; the model chosen by the size of a task.
