# The autopilot

The autopilot is the team of [team.md](team.md) run by the kit{{#if kit.own.skill}}{{#if kit.own.steps}}'s steps (`node scripts/autopilot/skill.mjs <step>`){{/if}}{{else}} ({{kit.others.start}}){{/if}} with the owner away. {{#if kit.own.skill}}The `autopilot` skill{{else}}The kit{{/if}} describes the loop the Lead follows; this file holds what is this project's own: the stages a change goes through, the models, and why.

{{#if owner.bot}}
{{#if kit.own.ask}}
The owner answers through the Telegram bot of the autopilot service ([docs/ops/service.md](../ops/service.md)){{#if kit.own.queue}}, presses Merge there, and reads the roadmap with `/roadmap`{{else}} and presses Merge there{{/if}}.
{{/if}}
{{else}}
{{#if kit.own.ask}}
This project has no autopilot service yet: the owner wants questions in the chat, so the {{#if kit.own.skill}}`autopilot` skill{{else}}autopilot{{/if}}, which asks in the bot, is not run. The team works when the owner asks for it, and the same stages hold.
{{/if}}
{{/if}}

## The stages

| Task | Test cases | Review | Testers |
| --- | --- | --- | --- |
| A docs change: `docs/`, `README.md` | `test-designer`, or the author when small | the Lead, on the light path | none |
| A small change to scripts or configuration | `test-designer`, or the author when small | the Lead, on the light path | none |
{{#each roles}}
| A change to {{foldersLine}} | `test-designer`, or the author when small | `reviewer` | {{#if testers}}the testers its cases need{{else}}none{{/if}} |
{{/each}}
| A change to a security path | `test-designer` on opus | `reviewer` on opus | {{#if testers}}the testers its cases need{{else}}none{{/if}} |

A task is small when {{#if kit.inIssues}}its issue's Suggested model is Haiku or its Files / modules name at most two files{{else}}the Lead expects it to change at most two files{{/if}}. Why: a test designer for a two-file change costs more than it finds, and the Lead checks the cases a small task's author writes before the work starts.
{{#if uiTasks}}
{{#if testers}}

A UI task goes to the testers whatever its size and its cases: they write its UX report ([team.md](team.md#ui-tasks)).
{{/if}}
{{/if}}

## The light path

A change of at most 60 added plus removed lines, with nothing on the security paths, gets no reviewer: the Lead reads the diff and runs the tampering scan of `.claude/agents/reviewer.md` itself. Any other change gets the reviewer.{{#if uiTasks.byReviewer}} A UI task gets the reviewer whatever its size, since `reviewer` writes its UX report ([team.md](team.md#ui-tasks)).{{/if}} Why: a reviewer on a ten-line docs fix costs a whole agent and finds nothing the Lead would miss.

## Security paths

{{#each securityPaths}}
- {{.}}
{{/each}}

A change to any of these gets the `reviewer` and the `test-designer` on opus, whatever its size.

## Models

| Agent | Model | Effort |
| --- | --- | --- |
| An author or `test-designer`, {{#if kit.inIssues}}issue's {{/if}}Suggested model Haiku | `haiku` | `low` |
| An author or `test-designer`, Sonnet, or no Suggested model | `sonnet` | `medium` |
| An author or `test-designer`, Opus | `opus` | `high` |
| `fixer` | `haiku` | `low` |
| `reviewer` | `sonnet` | `medium` |
| `reviewer` on a security path | `opus` | `high` |
{{#each testers}}
| `{{name}}` | `{{model}}` | `medium` |
{{/each}}
{{#if startingModels}}

An author starts on the model of its role's tier: {{startingModels}}. A task or a security path may raise it, never lower it.
{{/if}}

Why: the Lead's choice of model is most of the cost of a run, and the strongest model pays off only where a mistake is costly.

## Rounds

A round is any pass of a task back to an agent after its author's first hand-back: after a review, a fixer pass{{#if testers}}, a tester's fail{{/if}}, the owner's send-back or a conflict. After the third round the Lead asks the owner whether to split the task or change the approach. Why: a task that keeps coming back is a task that was cut wrong, and more rounds only cost more.

## Done

A task goes to the owner only when every case passes, every criterion has evidence, the checks are green on a head with the current `origin/main`, every finding is triaged, no deviation or question is open and the pull request description carries the cases table and the ticked Done list. {{#if kit.own.ready}}The `ready` step refuses it otherwise.{{else}}The Lead checks each of these before it hands the task over.{{/if}}{{#if uiTasks}} A UI task also needs its UX report, with no rule at `fail`.{{#if kit.own.ready}} The step does not look at the report, so the Lead does.{{/if}}{{/if}}

{{#if kit.parts}}
## What the kit does in a run

{{#if kit.others.longRuns}}
- One session after another, without the owner: {{kit.others.longRuns}}.
{{/if}}
{{#if kit.others.journal}}
- The record of the run: {{kit.others.journal}}. An owner's lasting decision goes into `common.md` of the decisions folder as well, since the agents read it there.
{{/if}}
{{#if kit.others.cloudChecks}}
- The checks in the cloud: {{kit.others.cloudChecks}}.
{{/if}}
{{/if}}

{{#if kit.guides}}
## {{#if kit.own.log}}The run journal{{#if kit.own.relay}} and the relay{{/if}}{{else}}{{#if kit.own.relay}}The relay{{else}}The testers{{/if}}{{/if}}

{{#if kit.own.log}}The Lead's memory across sessions is the run journal ([autopilot/run-journal.md](autopilot/run-journal.md)). {{/if}}{{#if kit.own.relay}}Long runs go through the relay, which starts one session after another ([autopilot/relay.md](autopilot/relay.md)). {{/if}}{{#if kit.has.testers}}The testers' shared rules are in [autopilot/testers.md](autopilot/testers.md).{{/if}}
{{/if}}
