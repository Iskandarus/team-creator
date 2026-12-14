# The run journal

Every autopilot run leaves a journal the Lead works from, an event log, and, once the run is analyzed, a report of what it used. All of them live in `<git-common-dir>/autopilot/`, beside the logs, so they are {{#if kit.has.worktrees}}shared by every worktree and {{/if}}never committed.

| File | What it is |
| --- | --- |
| `run-<YYYY-MM-DD-HHMM>.md` | The journal; the time in the name is local time |
| `run-<...>.events.jsonl` | The events, one JSON object per line |
| `run-<...>.history.md` | What left the journal at each handoff; never read back during a run |
| `decisions/` | The owner's lasting decisions, one file per name {{#if kit.own.config}}in `decisionFiles` of `autopilot.config.json`{{else}}listed below{{/if}} |
| `logs/` | The {{#if kit.own.relay}}copies of the relay's sessions and the {{/if}}logs of the checks{{#if kit.own.ready}}{{#if kit.own.baseline}} of `ready` and `baseline`{{/if}}{{/if}} |

## The journal

{{#if kit.own.start}}`start` creates the journal or continues the newest one not marked finished, and prints its path as `journal`.{{else}}A run creates the journal or continues the newest one not marked finished.{{/if}} The Lead edits it after every change of state and re-reads it after a compaction. Its sections, in this order:

- `## Open items`: what the next session must do first, one `- [ ] ` line per item; a finished item is ticked `- [x] ` and leaves at the next handoff.
- `## State`: the tasks in flight, one block per task, `### <{{kit.task}}> <title>`, with the lines `- branch:`{{#if kit.has.worktrees}} and `- worktree:`{{/if}}{{#if kit.own.open}} (written by `begin`){{/if}}, `- rounds:`{{#if kit.own.round}} (written by `round`){{/if}}{{#if kit.lacks.review}} (counted by the Lead){{/if}}, the triage and the owner's decisions, and one line per agent: `- agent: <id> | <role> | <model> | <last turn, ISO 8601> | <context tokens>[ | ended]`. The Lead ends the agent line with `| ended` when the agent returns.
- `## Previous session`: the notes of the session before this one.
- `## This session`: the notes of the running session.

An edit of the journal never takes a request of its own: it is chained onto the command of the next step with `&&`, or sent in the same message as the next tool call.

## The handoff

`node scripts/autopilot/skill.mjs log handoff '<json>'` rotates the journal: `Previous session` goes to the history file, the ticked open items and the blocks of merged tasks go with it, and `This session` becomes `Previous session`. Nothing is deleted.

## The decisions files

The files of `decisions/` are {{decisionFiles}}. Every agent reads `common.md` and its own files as its first step; the Lead reads `common.md` and `lead.md` {{#if kit.own.start}}after `start`{{else}}when a run starts{{/if}} and before every question.{{#if kit.own.decide}} `node scripts/autopilot/skill.mjs decide '<text>' --for <files>` adds an entry; each file holds at most 40 entries and 4096 bytes.{{/if}}

## The events and the report

The Lead writes its judgments with `node scripts/autopilot/skill.mjs log <event> '<json>'`, chained onto a command it runs anyway; the steps write the events they know themselves.{{#if kit.own.analyze}} When a run is over, `/analyze-autopilot` turns the journal, the events and the transcripts into a report per session, role, task and agent.{{/if}}
