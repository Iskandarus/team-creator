# The testers

{{#if testers}}
The testers check what the tests cannot: the cases at a device level, on a real build. Each group has one tester, and at most one of each runs at a time.

| Tester | Group | Level | What it checks |
| --- | --- | --- | --- |
{{#each testers}}
| `{{name}}` | `{{group}}` | `{{level}}` | {{duties}} |
{{/each}}

{{#if kit.own.testTake}}
## Taking a {{#if kit.own.status}}card{{else}}task{{/if}}

A tester's first step is `node scripts/autopilot/skill.mjs test-take <group>` from the main folder. It picks the {{#if kit.own.status}}card by a rule in code, brings the branch onto `origin/main`, pushes it, moves the card to In test and names the tester in Agent{{else}}task by a rule in code, brings the branch onto `origin/main` and pushes it{{/if}}. With nothing to take, the tester ends.
{{/if}}

{{#if kit.others.testers}}
## The kit's own step

A tester starts with the step the kit has for it: {{kit.others.testers}}.
{{/if}}

## The folder

A tester builds and runs the head it was given in its own QA folder beside the main folder, never in the main folder{{#if kit.has.worktrees}} and never in an author's worktree{{/if}}, so an author's work and the owner's own copy of the product are never touched.

## What counts as passed

{{#if kit.inIssues}}
{{else}}
- The cases of a task are in `docs/cases/<slug>.md` on its branch.
{{/if}}
- A case passes when what it says is seen on the build, with the values of its Then, and the evidence (a screenshot, an output, a log line) is in the report.
- A bug of a case or a criterion is a fail. A bug outside the task's cases but inside its criteria is a fail too, and the Lead adds a case for it. A bug outside the task is reported and does not fail it.
- A step the tester cannot do (a sign-in code, hardware it lacks) is not passed or failed: the report says what it waits for, and the Lead asks the owner.

{{#if uiTasks}}
## The UX report

A UI task ([team.md](../team.md#ui-tasks)) gets a UX report from each tester beside the lines of its cases. It goes by {{uiTasks.reportedOn}}.

The UX report has one line per rule: `pass`, `fail` or `not checked` with the reason.

A rule or a platform the tester's group cannot check is `not checked`, with that reason. A UI task is not passed while a rule is at `fail`; `not checked` with a reason does not hold it back.
{{/if}}

## Data and accounts

A tester works only with test data and test accounts the owner gave for testing, never with the owner's own. Secrets are used only as `$NAME` in a command and never printed.

## The report

One line per case with its result and evidence, then the bugs with their steps, then one line: `QA <group>: passed` or `QA <group>: not passed`. The Lead triages the report{{#if kit.own.testTake}} and records the verdict with `test-done <group> N pass|fail`{{/if}}.
{{else}}
This project has no testers: every case is a `unit` or an `integration` case, proven by the tests the checks run{{#if kit.own.status}}, and no card waits in Ready for test{{/if}}. Why: nothing of the product needs a person or a device to be seen working; when that changes, a tester role and a device level are added here, in `docs/workflow/test-cases.md` and in `.claude/agents/`.
{{/if}}
