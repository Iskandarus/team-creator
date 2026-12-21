# Team creator

The `/autopilot-creator` skill for Claude Code. It asks a project's owner about the project, in as many rounds as it needs, and hands the team of agents to the owner as one pull request ([SKILL.md](SKILL.md), [guide.md](guide.md)). It lives in this repository, apart from the autopilot: the kit installed into projects is in [Iskandarus/autopilot-kit](https://github.com/Iskandarus/autopilot-kit) and the service is in [Iskandarus/autopilot](https://github.com/Iskandarus/autopilot).

## What is here

| Folder | What it holds |
| --- | --- |
| `build/` | The team spec, its checks and the render of the templates into a project; `propose.mjs` commits the team and opens its pull request |
| `edit/` | Reads the team a project already has and edits it, keeping what the project changed |
| `setup/` | Sets the project up after the merge: the board, the kit the spec's `kit` or `--from` names (by default the owner's kit at its newest tag), the first tasks; `board/` holds the steps on a GitHub Project every board takes, the board of a kit that keeps its number in its own configuration and the commit of that number; `install/` installs a kit its spec describes and says which steps it has a use for, with `install/manifest/` for a kit its manifest installs, the default one among them; `undo/` puts the project back when a setup stops on its branch, the owner's bytes it handles kept on disk first; `task-list/` appends the first tasks to the task file of a kit that keeps them in one; `register/` hands the owner the add-project block; `kit-check/` checks that a kit at a tag holds what a built team relies on, and its `describe.mjs` says what the kit of a profile has and lacks and its `browse.mjs` lists and prints a kit's files, while its `settings/list.mjs` says which of the settings the owner may choose a kit has ([kit-contract.md](references/kit-contract.md)) |
| `compare/` | The scorer and the gate that compare a built team with a reference |
| `live/` | Dry runs and scored attempts with a real Claude Code CLI; they run only on request |
| `runs/`, `references/`, `specs/`, `templates/` | The recorded runs and their facts, what the creator knows about fitting a team, model specs, the files of a team |
| `test/` | The offline unit suite |
| `scripts/` | The kit fetch, the test runner and the form check |

## Install the skill

The skill runs from a clone of this repository and is never installed into a project. Link the clone into the skills folder of Claude Code, as a link and not as a plugin, which would prefix the name. On Windows:

```
git clone https://github.com/Iskandarus/team-creator.git
cmd /c mklink /J "%USERPROFILE%\.claude\skills\autopilot-creator" "<clone>"
```

and elsewhere `ln -s <clone> ~/.claude/skills/autopilot-creator`. Then fetch the kit once with `node <clone>/scripts/kit/fetch.mjs`, which reads only the public kit repository. A link that points at the old `creator/` folder of Iskandarus/autopilot is replaced: remove the link (`rmdir` on Windows, which leaves the target alone) and make it again.

## The kit

The creator reads the kit's own code and files (the config loader, the form check, the seeds, the issue template) from a tag of [Iskandarus/autopilot-kit](https://github.com/Iskandarus/autopilot-kit), never from a neighbouring folder. `scripts/kit/kit.json` pins the source and the tag; `node scripts/kit/fetch.mjs` puts that tag's `kit/` into `.kit/`, which git ignores, and contacts nothing else. The profile of that kit, `setup/kit-check/profile/autopilot-kit.json`, names the same source and tag, so a new pin changes both files. What an owner gets who names an older tag, and what an install writes beside the kit, is in [kit-contract.md](references/kit-contract.md#an-older-tag-of-the-owners-kit). The same file pins `addProject`: the `scripts/add-project/` of the service repository Iskandarus/autopilot at one 40-hex commit. The block of a bot-channel project runs the VPS's own deployed copy of those scripts, not this one; the suite reads this copy's `check.sh` to keep the registration check in step with it. They go into `.kit/scripts/add-project/` only with `node scripts/kit/fetch.mjs --add-project`, and the stamp `.kit/.fetched-tag` names that commit, so a new pin fetches them again and the same one fetches nothing. The service stays private, so only that fetch needs read access to it; the build, the propose step, the setup, the registration of either channel and the offline suite need none, and the suite skips its one check that reads `check.sh` when the scripts are absent. A project's setup installs the kit the team spec's `kit` names, else the one `--from` names (at `--ref` or its newest `v<n>` tag), else the newest tag of the source, as before; a kit from another source is checked statically by `setup/kit-check/` first, and an unfit one stops the setup with the items it lacks before anything is written, while a fit one is installed from a local snapshot of the commit the check read, so a tag moved after the check never reaches the project. A kit the spec describes by a `profile` is checked against it and installed by its manifest, by copying the files the profile names from a commit a branch or a tag of its source holds, or by its own installer at the pinned tag, which the setup runs in the project only with `--run-installer`, the owner's go, showing its lines as it writes them and stopping it with every process it started after `--installer-limit <seconds>` (600 by default), and the setup makes the board and the roadmap rows only for a kit that has them ([described-kit.md](references/setup/described-kit.md)). The fetch also puts the first kit tag (`oldTag`) into `.kit/old/`, which the test of a kit too old to load a configuration builds its source from. A team spec that names another kit in its `kit` gets its seeds (the pull request and issue templates and the test cases doc) from that kit's tag instead, read only after the static check of `setup/kit-check/` passed, and the creator's own tooling keeps reading `.kit/`. A `kit` with a `profile`, the description of what that kit has and lacks, at a tag or at a commit, is checked against the profile instead, and the team is built, proposed and edited for that kit ([kit-in-spec.md](references/setup/kit-in-spec.md)).

## Tests

`node scripts/test.mjs` fetches the kit and runs the offline unit suite; `node scripts/test.mjs <file>` runs one file. `test/support.mjs` gives every test file a temp folder of its own with `AUTOPILOT_RESOURCES_DIR` in it, so no install of a test reaches `~/.claude/resources`, the queue command every session of the computer shares. The dry runs of `live/dry-run.test.mjs` drive a real, signed-in Claude Code CLI with a stand-in owner who answers from `runs/<run>/answers.md`; they run only with `CREATOR_LIVE=1` and cost plan usage. `node live/attempt.mjs --run <name> --root <live root>` makes one live attempt of a named run of `live/runs/table.mjs` and scores it ([keeping-current.md](references/keeping-current.md#the-recorded-runs-and-the-gate)). `live/setup-real.test.mjs` checks the owner's real run of the setup and the registration once, read-only, with `CREATOR_SETUP_LIVE=1`; the offline suite skips it.

The unit suite runs in the cloud and seven test files run on this computer only; [docs/ops/remote-checks.md](docs/ops/remote-checks.md) says what runs where, which image the checks use and how to turn the cloud off.

`node scripts/check-repo-form.mjs` checks the form rules of [CLAUDE.md](CLAUDE.md) over the files git knows; its exemptions are in `autopilot.config.json`, each with its reason.
