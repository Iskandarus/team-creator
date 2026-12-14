# The team

The team works when the owner asks for it{{#if autopilotRuns}}, and when the autopilot runs (the `autopilot` skill in an editor chat{{#if kit.own.relay}}, or the relay{{/if}}){{/if}}. Any other chat works alone, as `CLAUDE.md` says. {{#if autopilotRuns}}How the autopilot runs the team is in [autopilot.md](autopilot.md); {{/if}}this file holds the rules of the team itself.

## The Lead

The main chat is the Manager and the Lead. It talks with the owner, takes the next rows of the roadmap, splits them, opens a worktree for each task, hands the work to the subagents in `.claude/agents/`, reviews it, pushes the branch and opens the pull request. It writes no change itself and never starts an agent that is not a role of `.claude/agents/`.

Only the main chat creates worktrees and branches. A subagent does not push, open a pull request or merge. {{owner.merges}}.

## The roles

{{#each roles}}
- `{{name}}` writes {{foldersLine}} and is the only one who does: {{duties}}. Why: {{reason}}.
{{/each}}
- `test-designer` proposes test cases before the work and reads only.
- `reviewer` reads the diff, runs the checks and the tampering scan, and reports.
- `fixer` applies the mechanical findings of a review round, on the small model.
{{#each testers}}
- `{{name}}` checks the `{{level}}` cases in the `{{group}}` group: {{duties}}. Why: {{reason}}.
{{/each}}

{{#if notTaken}}
## Choices not taken

{{#each notTaken}}
- {{choice}}: {{reason}}.
{{/each}}
{{/if}}

## Worktrees and parallel work

Each task has its own worktree under `{{worktreesFolder}}/<role>-<slug>`, and the main folder stays on `main`. Every author of the task works in that worktree and `reviewer` checks it{{#if testers}}; a tester checks its head in the tester's own QA folder{{/if}}.

Several tasks run at once: at most three authors{{#if testers}}, and one tester per group{{/if}}. A task starts beside the others only when it needs nothing that is still in flight and touches none of its files.

## Statuses

Statuses live on the GitHub Project board: Backlog, Todo, In progress, In review, Ready for test, In test, Waiting for owner, Blocked, Done, Cancelled. A task sent back is Todo with the `reopened` label. When no Todo task can start, the Lead takes the next unblocked Backlog task in the roadmap's order; an issue with `on-hold` or an open blocker is never taken. One issue goes the whole way; no issues are opened for review or testing.

## The order of a change

1. Test design: `test-designer` proposes the cases and the Lead writes them into the issue ([test-cases.md](test-cases.md)). In a small task the author writes them first into its notes, and the Lead checks them and writes them in before the author codes.
2. The author commits in the branch and the pull request opens.
3. The Lead review: `reviewer` posts its findings as a comment on the pull request; a round of mechanical findings only goes to `fixer`.
{{#if testers}}
4. After the Lead review the card goes to Ready for test; a free tester of each group the task needs takes it ({{testersLine}}). Their bugs go as one comment on the issue, which is marked `reopened`.
5. The owner, then merge.
{{else}}
4. The owner, then merge. This project has no testers: the cases are proven by the tests the checks run.
{{/if}}

Findings go back to the author on the same branch, and the change goes through the Lead review again. A reopened task is taken before any new one.

## A failed step

An agent that cannot finish a step hands back one `Failure` block with a category the Lead acts on; the keys, the categories and the reasoning are in [failure-block.md](autopilot/failure-block.md).

## Questions for the owner

{{#if owner.bot}}
Questions go to the owner in the chat{{#if kit.own.ask}}; under the autopilot they go to the Telegram bot{{/if}}. Each carries the options and a recommendation, and work goes on with whatever does not depend on the answer. They are written in {{owner.language}}; the issue keeps English.
{{else}}
Questions go to the owner in the chat, in {{owner.language}}, each with the options and a recommendation, and work goes on with whatever does not depend on the answer.
{{/if}}
{{#if kit.lacks.journal}}

The Lead writes an owner's lasting decision into `common.md` of the decisions folder itself.
{{/if}}

{{#if kit.beyond}}
## What else the kit has

{{#each kit.beyond}}
- {{name}}: {{sentence}} Command: `{{run}}`.
{{/each}}
{{/if}}
