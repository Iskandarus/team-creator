# The team

The team works when the owner asks for it, and when the autopilot runs (the `autopilot` skill in an editor chat, or the relay). Any other chat works alone, as `CLAUDE.md` says. How the autopilot runs the team is in [autopilot.md](autopilot.md); this file holds the rules of the team itself.

## The Lead

The main chat is the Manager and the Lead. It talks with the owner, takes the next rows of the roadmap, splits them, opens a worktree for each task, hands the work to the subagents in `.claude/agents/`, reviews it, pushes the branch and opens the pull request. It writes no change itself and never starts an agent that is not a role of `.claude/agents/`.

Only the main chat creates worktrees and branches. A subagent does not push, open a pull request or merge. The owner merges, squash only.

## The roles

- `core` writes `build/`, `compare/`, `docs/`, `edit/`, `live/`, `references/`, `runs/`, `setup/`, `specs/`, `templates/`, `test/` and the files at the repository root (`CLAUDE.md`, `README.md`, `SKILL.md`, `guide.md`, `.gitignore`, `autopilot.config.json` and `autopilot-kit.lock.json`) and is the only one who does: the build, edit, setup and compare scripts, the templates of a team, SKILL.md, guide.md, the references, the model specs, the recorded runs and the tests. Why: one writer for the skill, since its scripts, its guide and its templates change together and the tests quote the texts.
- `ops` writes `scripts/` and `.githooks/` and is the only one who does: the kit fetch and its pin, the test runner, the form check and the kit's scripts and hooks. Why: the kit installs its scripts and hooks into scripts/ and .githooks/, beside the creator's own kit fetch, test runner and form check.
- `test-designer` proposes test cases before the work and reads only.
- `reviewer` reads the diff, runs the checks and the tampering scan, and reports.
- `fixer` applies the mechanical findings of a review round, on the small model.

## Choices not taken

- A separate docs role: the guide, the references and the reasoning docs are the skill's behaviour and change with the scripts and tests that quote them, so the Node engineer keeps them.
- A tester: the skill has no screens and no devices; the offline suite and the live runs a task names prove it.
- A formatter or a linter: the project has no manifest and no dependency, and the suite and the form check are its checks.
- The creator's own form check beside the kit's: the owner chose one set of form rules in one place.
- A new board made by the setup: the owner keeps the Team Creator board with its open issues.
- Questions in the chat: the owner chose the Telegram bot.
- Fetching .kit/ in each new worktree: it needs the network.
- The strongest review of all of build/: the rest of it is caught by the suite and the reviewer.
- A role for .github/: it will hold only the kit's issue and pull request templates, and no workflow.
- Worktrees beside the clone in D:/Programming: the owner's rules keep that folder for permanent clones, so worktrees go under D:/tmp.

## Worktrees and parallel work

Each task has its own worktree under `../../tmp/team-creator-wt/<role>-<slug>`, and the main folder stays on `main`. Every author of the task works in that worktree and `reviewer` checks it.

Several tasks run at once: as many as can run, up to the number `start` prints as `tasksAtOnce`, and the quality gates stay whole. A task starts beside the others only when it needs nothing that is still in flight and touches none of its files. The Lead hands a session over at the threshold `continue` reads and never raises it.

## Statuses

Statuses live on the GitHub Project board: Backlog, Todo, In progress, In review, Ready for test, In test, Waiting for owner, Blocked, Done, Cancelled. A task sent back is Todo with the `reopened` label. When no Todo task can start, the Lead takes the next unblocked Backlog task in the roadmap's order; an issue with `on-hold` or an open blocker is never taken. One issue goes the whole way; no issues are opened for review or testing.

## The order of a change

1. Test design: `test-designer` proposes the cases and the Lead writes them into the issue ([test-cases.md](test-cases.md)). In a small task the author writes them first into its notes, and the Lead checks them and writes them in before the author codes.
2. The author commits in the branch and the pull request opens.
3. The Lead review: `reviewer` posts its findings as a comment on the pull request; a round of mechanical findings only goes to `fixer`.
4. The owner, then merge. This project has no testers: the cases are proven by the tests the checks run.

Findings go back to the author on the same branch, and the change goes through the Lead review again. A reopened task is taken before any new one.

## A failed step

An agent that cannot finish a step hands back one `Failure` block with a category the Lead acts on; the keys, the categories and the reasoning are in [failure-block.md](autopilot/failure-block.md).

## Questions for the owner

Questions go to the owner in the chat; under the autopilot they go to the Telegram bot. Each carries the options and a recommendation, and work goes on with whatever does not depend on the answer. They are written in Russian; the issue keeps English.
