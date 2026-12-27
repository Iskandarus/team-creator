# The team

The team works when the owner asks for it{{#if autopilotRuns}}, and when the autopilot runs ({{#if kit.own.skill}}the `autopilot` skill in an editor chat{{else}}{{kit.others.start}}{{/if}}{{#if kit.own.relay}}, or the relay{{/if}}{{#if kit.others.longRuns}}, for a long run {{kit.others.longRuns}}{{/if}}){{/if}}. Any other chat works alone, as `CLAUDE.md` says. {{#if autopilotRuns}}How the autopilot runs the team is in [autopilot.md](autopilot.md); {{/if}}this file holds the rules of the team itself.

## The Lead

The main chat is the Manager and the Lead. It talks with the owner, takes the next {{#if kit.has.roadmap}}rows of the roadmap{{else}}tasks of the task list{{/if}}, splits them, opens a {{#if kit.has.worktrees}}worktree{{else}}branch{{/if}} for each task, hands the work to the subagents in `.claude/agents/`, reviews it, pushes the branch and opens the pull request. It writes no change itself{{#if uiTasks}} but {{#if kit.leadWrites}}{{kit.leadWrites}} and, {{/if}}in `docs/ux/`, the learned UX rules and the ways to check a platform,{{else}}{{#if kit.leadWrites}} but {{kit.leadWrites}},{{/if}}{{/if}} and never starts an agent that is not a role of `.claude/agents/`.

Only the main chat creates {{#if kit.has.worktrees}}worktrees and {{/if}}branches. A subagent does not push, open a pull request or merge. {{owner.merges}}.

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

{{#if kit.has.worktrees}}
## Worktrees and parallel work

Each task has its own worktree under `{{worktreesFolder}}/<role>-<slug>`, and the main folder stays on `main`. Every author of the task works in that worktree and `reviewer` checks it{{#if testers}}; a tester checks its head in the tester's own QA folder{{/if}}.

Several tasks run at once: at most {{#if atOnce}}{{atOnce.authors}}{{else}}three authors{{/if}}{{#if testers}}, and one tester per group{{/if}}. A task starts beside the others only when it needs nothing that is still in flight and touches none of its files.{{#if atOnce}} The limit is {{atOnce.tasks}} at once. When the owner asks for another number, the Lead sets it itself with `{{atOnce.step}} <number>`, and never on its own; `{{atOnce.step}} reset` goes back to `tasks.atOnce` of `autopilot.config.json`{{#if atOnce.standard}}, {{atOnce.standard}} when the file names none{{/if}}.{{/if}}
{{else}}
## One task at a time

Tasks run one at a time in the main checkout, each on its own branch; the next one starts when the one before has left it. Every author of the task works there and `reviewer` checks it there{{#if testers}}; a tester checks its head in the tester's own QA folder{{/if}}.
{{/if}}
{{#if kit.own.begin}}
{{else}}

Before the first task the main chat adds the line `.scratch/` to the file that `git rev-parse --git-path info/exclude` prints, unless it is there: the notes and the logs of every task live in that folder and are never committed.
{{/if}}

## Statuses

{{#if kit.own.status}}Statuses live on the GitHub Project board: Backlog, Todo, In progress, In review, Ready for test, In test, Waiting for owner, Blocked, Done, Cancelled. A task sent back is Todo with the `reopened` label. When no Todo task can start, the Lead takes the next unblocked Backlog task in {{else}}{{#if kit.lacks.board}}The task list is the state of the work: a task is open, or it is marked done there. {{/if}}{{#if kit.others.board}}The states of the work are kept by the kit ({{kit.others.board}}){{#if kit.states}}: {{kit.states}}{{/if}}. {{/if}}A task sent back stays open{{#if kit.inIssues}} with the `reopened` label{{/if}}. A task with an open branch or pull request is in the work and is not taken again as a new one. The Lead takes the next unblocked open task in {{/if}}{{#if kit.has.roadmap}}the roadmap's order{{else}}the order of the task list{{/if}}; {{#if kit.inIssues}}an issue with `on-hold` or an open blocker is never taken. One issue goes the whole way; no issues are opened for review or testing.{{else}}one that waits for another or for the owner is never taken. One {{kit.task}} goes the whole way; none is added for review or testing.{{/if}}{{#if kit.lastCommit}} After the review {{#if testers}}and the testers have{{else}}has{{/if}} passed and before the owner is asked to merge, the Lead's last commit on the task's own branch {{kit.lastCommit}}, so the owner's merge puts that on `main`. When the task is sent back after that commit, the Lead reverts it first.{{/if}}

## The order of a change

1. {{#if kit.others.tasks}}The Lead takes the next {{kit.task}} from the task list ({{kit.others.tasks}}) and opens its branch. {{/if}}Test design: `test-designer` proposes the cases and the Lead writes them into {{#if kit.inIssues}}the issue{{else}}`docs/cases/<slug>.md` on the task's branch, with the criteria they cover{{/if}} ([test-cases.md](test-cases.md)). In a small task the author writes them first into its notes, and the Lead checks them and writes them in before the author codes.{{#if kit.inIssues}}{{else}} Nobody else writes in `docs/cases/`: the owner's decision on an agreed case goes there too, beside the case.{{/if}}
2. The author commits in the branch and the pull request opens.
3. The Lead review{{#if kit.others.review}}, started with the kit's own step ({{kit.others.review}}){{/if}}: `reviewer` posts its findings as a comment on the pull request; a round of mechanical findings only goes to `fixer`.{{#if kit.lacks.review}} The kit has no review step: the Lead starts `reviewer` itself.{{/if}}
{{#if testers}}
4. After the Lead review the {{#if kit.own.status}}card goes to Ready for test{{else}}task goes to the testers{{/if}}; a free tester of each group the task needs takes it ({{testersLine}}). Their bugs go as one comment on {{#if kit.inIssues}}the issue, which is marked `reopened`{{else}}the pull request, and the task goes back to the author{{/if}}.
5. The owner, then merge.{{#if kit.marked}} After the owner's merge the {{kit.task}} is {{kit.marked}}.{{/if}}{{#if kit.inFile}} The merge itself brings the mark, which is in the last commit of the branch.{{/if}}
{{else}}
4. The owner, then merge.{{#if kit.marked}} After the owner's merge the {{kit.task}} is {{kit.marked}}.{{/if}}{{#if kit.inFile}} The merge itself brings the mark, which is in the last commit of the branch.{{/if}} This project has no testers: the cases are proven by the tests the checks run.
{{/if}}

Findings go back to the author on the same branch, and the change goes through the Lead review again. A reopened task is taken before any new one.

{{#if uiTasks}}
## UI tasks

A UI task changes what people see or do on a screen.{{#if uiTasks.foldersLine}} Any change under {{uiTasks.foldersLine}} counts as one.{{/if}} Before one {{uiTasks.agentsLine}} read `docs/ux/profile.md` and `docs/ux/rules.md`{{#if uiTasks.skill}}, and their part of the UX rules of `{{uiTasks.skill}}`{{/if}}.

{{#if uiTasks.byReviewer}}
With no tester in the team `reviewer` writes the UX report of a UI task from the code, whatever the size of the change. It goes by {{uiTasks.reportedOn}}.
{{else}}
A UI task goes to the testers also when no case of it needs a device: the UX report is written by {{testersLine}}. It goes by {{uiTasks.reportedOn}}.
{{/if}}

The UX report has one line per rule: `pass`, `fail` or `not checked` with the reason.

A UI task is not done while a rule is at `fail`; `not checked` with a reason does not hold it back.

A learned UX rule lives in `docs/ux/rules.md`, in the form that file gives. Whoever finds one puts it in its report, and only the Lead writes it there, on the branch of the task, so the owner accepts it with the merge.

When a rule would hold in any project, the Lead also asks the owner whether to propose it to the kit, `{{kitSource}}`, and proposes nothing before a yes.

Where the instructions of the installed kit give a form or a file of their own for a learned rule or a way to check a platform, those go first; the Lead still writes it.

How each platform is checked:

{{#each uiTasks.platforms}}
{{#if kitWay}}
- `{{name}}` is checked the kit's way: `{{kitWay}}`.
{{else}}
- `{{name}}`: the kit declares no way to check it. The project's way is in `docs/ux/platforms/{{name}}.md`; while that file holds none, the Lead has an agent that can run the product find one and try it, and writes it there. Until then a rule that needs `{{name}}` is `not checked`, with that reason.
{{/if}}
{{/each}}
{{/if}}

## A failed step

An agent that cannot finish a step hands back one `Failure` block with a category the Lead acts on; the keys, the categories and the reasoning are in [failure-block.md](autopilot/failure-block.md).

## Questions for the owner

{{#if owner.bot}}
Questions go to the owner in the chat{{#if kit.own.ask}}; under the autopilot they go to the Telegram bot{{/if}}{{#if kit.others.ownerQuestions}}; under the autopilot they go through the kit ({{kit.others.ownerQuestions}}){{/if}}. Each carries the options and a recommendation, and work goes on with whatever does not depend on the answer. They are written in {{owner.language}}; the {{kit.task}} keeps English.
{{else}}
Questions go to the owner in the chat, in {{owner.language}}, each with the options and a recommendation, and work goes on with whatever does not depend on the answer.{{#if kit.others.ownerQuestions}} The kit's own way to ask ({{kit.others.ownerQuestions}}) is not used.{{/if}}
{{/if}}
{{#if kit.lacks.journal}}

The Lead writes an owner's lasting decision into `common.md` of the decisions folder itself.
{{/if}}

{{#if kit.hasExtras}}
## What else the kit has

{{#each kit.more}}
- For {{subject}}, in addition to what these documents name: {{names}}{{#if asks}}{{#if owner.bot}}{{else}}, not used, since the questions go to the owner in the chat{{/if}}{{/if}}.
{{/each}}
{{#each kit.beyond}}
- {{name}}: {{sentence}} Command: `{{run}}`.
{{/each}}
{{/if}}
