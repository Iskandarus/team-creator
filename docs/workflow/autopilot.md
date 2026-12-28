# The autopilot

The autopilot is the team of [team.md](team.md) run by the kit's steps (`node scripts/autopilot/skill.mjs <step>`) with the owner away. The `autopilot` skill describes the loop the Lead follows; this file holds what is this project's own: the stages a change goes through, the models, and why.

The owner answers through the Telegram bot of the autopilot service ([docs/ops/service.md](../ops/service.md)), presses Merge there, and reads the roadmap with `/roadmap`.

## The stages

| Task | Test cases | Review | Testers |
| --- | --- | --- | --- |
| A docs change: `docs/`, `README.md` | `test-designer`, or the author when small | the Lead, on the light path | none |
| A small change to scripts or configuration | `test-designer`, or the author when small | the Lead, on the light path | none |
| A change to `build/`, `compare/`, `docs/`, `edit/`, `live/`, `references/`, `runs/`, `setup/`, `specs/`, `templates/` and `test/` | `test-designer`, or the author when small | `reviewer` | none |
| A change to `scripts/` and `.githooks/` | `test-designer`, or the author when small | `reviewer` | none |
| A change to a security path | `test-designer` on opus, or the author when small | `reviewer` on opus | none |

A task is small when its issue suggests the tier `light` (its Suggested tier, else the Suggested model Haiku) or its Files / modules name at most two files. Why: a test designer for a two-file change costs more than it finds, and the Lead checks the cases a small task's author writes before the work starts.

## The light path

A change of at most 60 added plus removed lines, with nothing on the security paths, gets no reviewer: the Lead reads the diff and runs the tampering scan of `.claude/agents/reviewer.md` itself. Any other change gets the reviewer. Why: a reviewer on a ten-line docs fix costs a whole agent and finds nothing the Lead would miss.

## Security paths

- the ownership of a project's files
- the commits, pushes, pull requests, boards and issues the creator makes in a project
- the tokens
- the check of a kit a team runs on
- the permissions of a built team

A change to any of these gets the `reviewer` on opus whatever its size, and the `test-designer` on opus unless the task is small.

## Models

| Agent | Model | Effort |
| --- | --- | --- |
| Author, tier `light` | `haiku` | `low` |
| Author, tier `main` | `sonnet` | `medium` |
| Author, tier `strong` | `opus` | `high` |
| `test-designer` | `sonnet` | `medium` |
| `test-designer` on a security path | `opus` | `high` |
| `fixer` | `haiku` | `low` |
| `reviewer` | `sonnet` | `medium` |
| `reviewer` on a security path | `opus` | `high` |
| `Explore`, a broad search | `haiku` | `low` |
| `Explore`, a very thorough sweep, research or placing tasks | `sonnet` | `medium` |

The tier of an author is `strong` when a file of the task is on a security path; else the issue's Suggested tier, else its Suggested model (Haiku `light`, Sonnet `main`, Opus `strong`), else `main`; raised to the tier of the role, when `start` prints a higher one. The Suggested model of an issue does not change the model of the `test-designer`.

Why: the Lead's choice of model is most of the cost of a run, and the strongest model pays off only where a mistake is costly.

## Rounds

A round is any pass of a task back to an agent after its author's first hand-back: after a review, a fixer pass, the owner's send-back or a conflict. After the third round the Lead asks the owner whether to split the task or change the approach. Why: a task that keeps coming back is a task that was cut wrong, and more rounds only cost more.

## Done

A task goes to the owner only when every case passes, every criterion has evidence, the checks are green on a head with the current `origin/main`, every finding is triaged, no deviation or question is open and the pull request description carries the cases table and the ticked Done list. The `ready` step refuses it otherwise.

## The run journal and the relay

The Lead's memory across sessions is the run journal ([autopilot/run-journal.md](autopilot/run-journal.md)). Long runs go through the relay, which starts one session after another ([autopilot/relay.md](autopilot/relay.md)). The testers' shared rules are in [autopilot/testers.md](autopilot/testers.md).
