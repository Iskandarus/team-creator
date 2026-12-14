# The kit contract

A team the creator builds runs on the autopilot kit its project installs, and the setup installs that kit. This file lists what any kit must hold for that to work, whatever its source: the owner's kit at Iskandarus/autopilot-kit passes it, and a kit from any other source is checked against it before the creator reads or installs anything from it.

`node setup/kit-check/check.mjs --from <source> --ref <tag>` checks a kit at a tag against this list and prints one line of JSON: `{"ok":true,"source":S,"ref":R,"commit":C}` with exit 0, `{"ok":false,"source":S,"ref":R,"missing":[...]}` with exit 1 when items are missing, or `{"ok":false,"source":S,"ref":R,"reason":...}` with exit 1 when the source or the tag cannot be read. Without both options it prints its usage on stderr and exits 2. The list it checks is `CONTRACT` in `setup/kit-check/contract.mjs`, kept in the order of the table below; the unit suite holds the two together.

## How the check reads a kit

- **Statically.** It reads the tag's tree with the pinned `readTag` (a bare fetch of the tag, `ls-tree` and `cat-file`) into a temp folder that it removes in the same run, pass or fail. It never imports, spawns or otherwise runs a file of the kit: an export, a step or a command is found by reading the module's text with its comments dropped. A kit's code runs only after the check passed, when the setup loads the project's configuration with it.
- **A ref is a tag.** The pinned `readTag` and installer take only `refs/tags/<tag>`, so a branch name or a commit is refused as a tag the source does not have.
- **Only what the manifest installs counts.** A file counts when the pinned installer's own rules (`readManifest`, `classify`) would install it: matched by `files` and not by `exclude` for a kit file, matched by `seeds` for a seed. A file in the tree that would not be installed counts as missing.
- **In the build and the edit.** A team spec's `kit` that names a source other than the default kit's three spellings is checked the same way (`setup/kit-check/named.mjs`) before the build or an edit reads anything from it; on a pass the seeds come from the bytes the check read, so the team gets the commit that was checked, and a failure stops it before any write with the missing items, one per line.
- **In the setup.** A kit that the team spec or `--from` names by a source other than the default kit's three spellings is checked the same way before `checkTag` and before any write, and a failure stops the setup with the missing items, one per line. `checkTag` refuses a fetched commit other than the checked one before the kit's loader runs, and keeps what it fetched as a local snapshot of that commit at the tag; the pinned installer reads the kit from that snapshot, pointed at it through git's environment alone while the lock names the source as given, so a tag moved after `checkTag` installs the checked commit and none of the new commit's code runs; a second run that installs a recorded kit again, its branch gone with no pull request, calls `checkTag` afresh with the recorded commit and installs from that new snapshot. Once the installer has written the kit, the setup still compares the commit in the installed lock with the checked one before anything is staged or committed. `git ls-remote --get-url` confirms the redirect in the project, while the installer fetches in a temporary repository of its own, so an `includeIf "gitdir:..."` section of the owner's own git configuration whose `insteadOf` matches only that temporary folder could still send the installer's fetch elsewhere; that comparison of the lock stops another commit fetched that way before anything of it is staged or committed. An install that fails is undone with hooks off: only what the pinned installer wrote is removed, never a file that was on disk before it ran (a path whose name is not plain ASCII or that Windows takes for another name, one git listed before in another case, or one under a folder or a submodule it listed whole, is kept when in doubt and named in the stop), and the setup removes its own branch, naming any path it could not remove and saying after every undo whether the branch was removed.
- **The answer.** `missing` follows the order of the rows. A missing file is named alone, without its steps, exports, commands or lines. With no manifest, or one the installer refuses, only the manifest is listed, in the installer's words (a symlink, a path both a kit file and a seed, an unsafe path).

## The contract

| Item | Relied on by | How |
| --- | --- | --- |
| `autopilot-kit.json` | `setup/kit-branch.mjs`, `setup/kit-tag.mjs` | The pinned `runKit install` and `readTag` read the manifest (`root`, `files`, `exclude`, `seeds`; regular files only; nothing both a kit file and a seed) |
| `scripts/autopilot/skill.mjs` | `templates/claude.md`, `templates/workflow/autopilot.md`, `templates/workflow/autopilot/run-journal.md`, `templates/agents/tester.md`, `templates/workflow/autopilot/testers.md` | The team runs `node scripts/autopilot/skill.mjs <step>` |
| `scripts/autopilot/skill.mjs: step begin` | `templates/claude.md` | A chat working alone opens its task with it |
| `scripts/autopilot/skill.mjs: step done-here` | `templates/claude.md` | A chat working alone closes its task with it |
| `scripts/autopilot/skill.mjs: step start` | `templates/workflow/autopilot/run-journal.md` | Opens a run and its journal |
| `scripts/autopilot/skill.mjs: step round` | `templates/workflow/autopilot/run-journal.md` | Records a review or fix round |
| `scripts/autopilot/skill.mjs: step baseline` | `templates/workflow/autopilot/run-journal.md` | Runs the checks on main before the work |
| `scripts/autopilot/skill.mjs: step log` | `templates/workflow/autopilot/run-journal.md` | The Lead's events and the handoff |
| `scripts/autopilot/skill.mjs: step decide` | `templates/workflow/autopilot/run-journal.md` | Writes an owner's decision |
| `scripts/autopilot/skill.mjs: step ready` | `templates/workflow/autopilot.md`, `templates/agents/reviewer.md` | Hands a task to the owner once its test cases have tests |
| `scripts/autopilot/skill.mjs: step test-take` | `templates/agents/tester.md`, `templates/workflow/autopilot/testers.md` | A tester's first step |
| `scripts/autopilot/relay.mjs` | `templates/workflow/autopilot/relay.md` | Long runs go through the relay |
| `scripts/autopilot/config/load.mjs` | `setup/kit-tag.mjs` | `checkTag` loads the project's configuration with it |
| `scripts/autopilot/config/load.mjs: export validConfig` | `setup/kit-tag.mjs` | `checkTag` imports it |
| `scripts/autopilot/config/load.mjs: export ConfigError` | `setup/kit-tag.mjs` | `checkTag` tells a refused configuration by this name |
| `scripts/autopilot/kit/kit.mjs` | `setup/kit-branch.mjs` | The pull request of the kit tells the owner to run it |
| `scripts/autopilot/kit/kit.mjs: command update` | `setup/kit-branch.mjs` | The pull request body names `kit.mjs update --ref <tag>` |
| `scripts/check-repo-form.mjs` | `build/render/config.mjs` | `FORM_CHECK`, the form check of the built configuration |
| `scripts/form/check-commit-messages.mjs` | `templates/agents/reviewer.md`, `build/render/settings.mjs` | The reviewer runs it, and the settings allow it |
| `.githooks/` | `build/render/config.mjs`, `build/spec/project/hooks-folder.mjs` | `hooksPath` of the configuration, and the role that writes the hooks |
| `.claude/skills/autopilot/SKILL.md` | `templates/workflow/autopilot.md`, `templates/workflow/team.md` | The `autopilot` skill the docs name |
| `.claude/skills/analyze-autopilot/SKILL.md` | `templates/workflow/autopilot/run-journal.md` | `/analyze-autopilot` after a run |
| `.github/pull_request_template.md` | `build/render/files.mjs` | A seed the build writes (`KIT_SEEDS`) |
| `.github/ISSUE_TEMPLATE/task.md` | `build/render/files.mjs` | A seed the build writes (`KIT_SEEDS`) |
| `.github/ISSUE_TEMPLATE/bug.md` | `build/render/files.mjs` | A seed the build writes (`KIT_SEEDS`) |
| `.github/ISSUE_TEMPLATE/config.yml` | `build/render/files.mjs` | A seed the build writes (`KIT_SEEDS`) |
| `docs/workflow/test-cases.md` | `build/render/files.mjs` | The seed the build renders for the team |
| `docs/workflow/test-cases.md: the line of the seed` | `build/render/files.mjs` | `SEED_OWNER`, the line the build replaces with the project's ownership |
| `docs/workflow/test-cases.md: the line of the device levels` | `build/render/files.mjs` | `SEED_LEVELS`, the line the build replaces with the team's device levels |

The project's own `kit.mjs install` is not in the contract: the creator installs with its pinned `runKit`, and no file of the creator relies on the project's `install`.

## Out of the contract

Only the creator's own tooling imports these, from its pinned `.kit/`, so a project's kit need not hold them:

- the installer `kit/kit.mjs` (`runKit`), `kit/source.mjs` (`readTag`), `kit/git.mjs` and `kit/manifest.mjs`;
- `kit/project.mjs` (`LOCK_FILE`, `sameContent`, `TEAM_RECORD`) and `kit/seed/mcp.mjs`;
- `config/load.mjs` and `config/active.mjs` running in the creator's own process;
- `parallel/agent.mjs`, `parallel/fields/*` and `parallel/project.mjs`;
- `service/api.mjs` and `shell.mjs`;
- `check-repo-form.mjs` run on the built branch;
- the kit's test helpers `temp.mjs` and `cli-shim.mjs`, and `strings.ru.json`.

## What a static check cannot see

- The Status, Agent and `Test on` fields the pinned kit sets on the board must be the ones the project's kit reads.
- The `.autopilot/` state folder `build/propose.mjs` ignores must be the one the project's kit keeps, and its `start` and `baseline` must need only that folder clean.
- The lock the pinned installer writes must be what the project's `kit.mjs update` reads.
- The configuration must load in the project's loader, which `checkTag` checks at setup, after the static check.
- The kit's skills should link only to docs the build renders.
- The scan reads its items only in these forms: an export declared, listed or re-exported by name in `load.mjs` itself; the steps as the first `const steps = { ... }` object literal; a command as a whole string literal. A pattern written right after a `)`, as in the head of an `if`, is read as division.
