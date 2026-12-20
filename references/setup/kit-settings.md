# The settings of a kit the owner chooses

Some settings of `autopilot.config.json` change how the owner works with the team, so the creator asks about them in plain words ([questions.md](../questions.md)) and writes the answer. The field of the team spec has the name of the kit's own setting: the creator's reader checks its shape, and the pinned loader of the kit checks its value, so a value that does not fit stops the build with `team spec: the configuration it gives is refused by the kit: autopilot.config.json: <field> <problem>.`

## The table

| Setting | What the kit's files hold when it has it | Used only with |
| --- | --- | --- |
| `tasks.atOnce` | `'tasks'` in `scripts/autopilot/config/load.mjs`, and the step `tasks-at-once` of `scripts/autopilot/skill.mjs` | `worktrees`: without them the tasks run one at a time |
| `liftedBans` | `'liftedBans'` in `scripts/autopilot/config/load.mjs` | `longRuns`: without them there are no sessions to open the command to |

Whether a kit has a setting is read as text from its files, never run and never told from its tag: an owner may name an older tag, a fork or another kit. A kit whose profile does not name the default loader has none of them.

Known limit: a kit that has a setting but names it in another file than these is taken for one without it; the field is left out of the spec and the owner sets it in `autopilot.config.json` by hand.

- **Which kit is looked at.** With no `kit` in the spec, or with the default kit at the pinned tag, the creator's own `.kit/`, with nothing fetched. With another kit, that kit at its tag or commit, in the files the check of the kit has read; the default kit at another tag is fetched only when the spec holds one of these fields. In addition the kit installed in the project, when `HEAD` holds `autopilot-kit.lock.json`: its loader and its `skill.mjs` on `HEAD`.
- **Why the installed one too.** Its loader refuses a field it does not know, so a field written for a newer kit would stop the project's autopilot from the merge on until the owner updates the kit.

## Before the questions

`node setup/kit-check/settings/list.mjs --target <project>` prints one line of JSON, `{"ok":true,"settings":[...],"lacks":[...]}`, the settings the kit has and the ones it or the installed kit lacks. `--from <source> --ref <tag>` names another kit and `--profile <file>` a described one; with neither, the pinned kit is read. When the kit cannot be read it prints `{"ok":false,"reason":...}` and exits 1. It is a command of its own, beside `check.mjs` and `describe.mjs`, whose answers say whether a kit is fit and what its profile names.

## In the build and the edit

- **A standard answer is recorded and not written**, as the regression kind `none` is: the configuration names only what differs from the kit's own value, and the record keeps the answer, so it is known that the owner was asked. The value is checked before it is dropped. This holds only for the creator's pinned copy, whose own values it knows. On any other kit, another tag of the default one included, every answer is written, since that kit may take another value without the field, and neither the pull request nor `docs/workflow/team.md` names a value as that kit's own.
- **A spec that holds a field the kit lacks** stops the build before any write, the missing settings joined with `, `:
  - `the kit at <ref or commit> of <source> has no setting <name>, and nothing was written: leave it out of the team spec, or name a kit that has it`
  - `the kit installed in the project has no setting <name>, and nothing was written: the owner updates the kit first, or <name> is left out of the team spec`
- **The pull request** has `### The settings the owner chose` with a line for each field the spec holds. When the project keeps its own `autopilot.config.json`, or removed it, the answer of the build names under `settingsNotApplied` the settings that file does not hold as chosen, and the section says that they are not applied; one the file holds already is in force and has its usual line. On a kit other than the pinned copy a setting that file does not name counts as not applied.
- **A command the kept file leaves open** is said in a line of its own, whatever the spec answers on `liftedBans` or when it says nothing: the project's own `autopilot.config.json` then opens `gh api` though no yes of this spec did, and only the owner can close it there. The answer of the build holds `commandLeftOpen` for it. Nothing is said on a kit whose profile shows that it cannot have the setting. A yes the file holds too has its usual line, also when the file names the command twice, as the loader reads it once.

Known limit: with no `kit` in the spec the setup installs the newest version of the default kit, so an answer equal to the pinned copy's own value is not written and would follow a later version that has another one.

Known limit: the documents of the team are written from the answers, so `docs/workflow/team.md` names the number the owner chose also when the project keeps a configuration with another one; the pull request says so, and the owner carries the field over by hand.

## The number of tasks at once

`tasks.atOnce` is the number the project starts from. The kit's step `tasks-at-once <number>` sets another one for the project in the kit's own state, at once and with no pull request, and that number wins until `tasks-at-once reset`. So a number the creator's edit changes shows only after the reset when somebody set one before, and the line of the pull request says it.

The step is no item of [the contract](../kit-contract.md#the-contract), since a kit without it is fit for a team, so no template names it: its command comes with the number from `build/spec/settings.mjs`, after the kit was seen to have it.

## The one command of the sessions

`liftedBans` opens `gh api` to the sessions of the kit's relay, so only the owner's own yes puts it into a spec: no model spec and no recorded run has it, the question recommends no, and a no is recorded as `[]`. It is asked only with the bot channel, since with the chat the autopilot is not run and the answer would change nothing. The deny list of the team's `.claude/settings.json` is the same either way ([what it stops](../../docs/build/team-settings.md#what-the-deny-list-stops)), so four merge spellings of the command stay denied after a yes, and the texts say "little more than the rules stands in the way" and not "nothing". An edit takes the field out, or puts it in, by its pull request; the relay reads it from `origin/main`, so it counts once merged and fetched.

## A new setting

It is one entry in `setup/kit-check/settings/table.mjs` (what the kit's files hold), one in `build/spec/settings.mjs` (how the spec gives it, the value the pinned kit takes without it, the line of the pull request), a row of the table above, a question in [questions.md](../questions.md) and a row of the spec table of [guide.md](../../guide.md#the-team-spec).
