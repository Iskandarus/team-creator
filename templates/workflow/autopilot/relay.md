# The relay

The relay runs the autopilot for a long time without the owner: it starts one Lead session after another, each a batch of tasks{{#if kit.own.log}}, and each continues from the run journal of the one before ([run-journal.md](run-journal.md)){{/if}}.

{{#if autopilotRuns}}
## Starting{{#if kit.own.ask}} and stopping{{/if}}

- Start it from the main folder, on `main`: `node scripts/autopilot/relay.mjs`. It refuses while the main folder is on another branch{{#if kit.lacks.worktrees}}, so the Lead first commits what a task left there on that task's branch, unfinished work too, and brings the folder back to `main`{{/if}}.
{{#if kit.own.ask}}
- The owner stops it from the bot: `/stop` lets the tasks of the session finish, `/stopnow` stops everything at once. {{#if kit.own.status}}The cards keep their statuses{{else}}The tasks stay open{{/if}}, and the next start continues them.
{{/if}}
{{#if kit.lacks.ownerQuestions}}
- The kit has no way to ask the owner during a run: a question waits in the chat, and so does the work that needs its answer.
{{/if}}
- The relay starts no session while a plan limit is low; it {{#if kit.own.ask}}tells the owner and {{/if}}starts after the reset.

## What it prints

The relay prints the name of each tool call and the description the Lead wrote, never a command, an output or a secret. The values of the {{#if kit.own.config}}variables named in `secretVariables` of `autopilot.config.json`{{else}}project's secret variables{{/if}} ({{#if secrets}}{{secretsLine}}{{else}}none named yet{{/if}}){{#if kit.own.ask}} and of `{{service.tokenVariable}}`{{/if}} are replaced by `***` in every printed line.

## After a session

The relay {{#if kit.own.ask}}sends the session's report to the bot, {{/if}}removes what the session left in `<git-common-dir>/autopilot/logs/` beyond the latest copies, and starts the next session{{#if kit.own.log}}, which continues from the journal{{/if}}.
{{else}}
This project asks the owner in the chat, so it has no autopilot service and the relay, which waits for the owner in the bot, is not run. When the owner wants the bot, the project is registered in the service and this file says how the relay starts.
{{/if}}
