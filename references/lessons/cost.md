# Lessons: tokens, sessions and plan limits

What a run costs and how the team keeps it small. The figures come from the run report of the first project's long run and from probes written in its workflow docs. Scope words and source kinds are in [the README](../README.md).

## The Lead's context

| ID | Scope | Lesson | Why | Source |
| --- | --- | --- | --- | --- |
| COST-01 | team | The Lead re-sends its whole conversation on every turn, so a run is cut into sessions that hand off through a journal; a session stops starting tasks once its context passes a threshold (here 150 thousand tokens) or after a compaction. | One chat that ran for days made the Lead half of all tokens of a run. | measured |
| COST-02 | team | The session size is read from the session's own transcript, not guessed from a count of tasks; a count is only the fallback when the transcript cannot be read. | A rule of five tasks per session overshot: five averaged over the threshold and the largest sessions peaked near three times it. | measured |
| COST-03 | team | Fewer agents per task: every agent that finishes wakes the Lead, sometimes twice (its hand-back and its task notification). | The Lead's re-reads after wake-ups were the largest share of a run. | measured |
| COST-04 | team | An edit of the journal never takes a request of its own: it is chained onto the next command or sent in the same message as the next tool call. | Requests that only edited the journal were 8% of the Lead's weight. | measured |
| COST-05 | team | A sequence of commands the Lead repeats for every task becomes one scripted step that answers in one line. | The push and pull request done by hand cost dozens of requests a session. | measured |
| COST-06 | all | Builds and tests write to log files; only the summary and the failures are read. | A full test log in the context is paid on every later turn. | workflow doc |
| COST-07 | team | A broad search goes to a cheap search agent started by the Lead; subagents start no agents. | A search in the Lead's own context stays there for the rest of the session. | workflow doc |
| COST-08 | team | The Lead's memory across a compaction is the journal on disk (open items, the state of each task, the notes of the session), never a history file, which nobody reads back during a run. | A journal that keeps everything grows into the context it was meant to replace. | workflow doc |

## Waiting

| ID | Scope | Lesson | Why | Source |
| --- | --- | --- | --- | --- |
| COST-09 | team | When nothing needs the Lead it ends its turn; a finishing agent or a background wait for the owner wakes it. No polling, no sleep loops, no wait in the foreground. | A leftover polling loop ran for weeks after the folder it watched was gone. | run journal |
| COST-10 | autopilot | A session waiting for the owner holds its tasks rather than handing off; the relay cuts a session only after a long silence (here 120 minutes), never for its age. | A task waits for the owner for hours; cutting the session would only restart it. | workflow doc |
| COST-11 | autopilot | A headless session stops its background agents some minutes after the Lead's last turn unless that ceiling is switched off; probe such limits with an agent that runs as long as real work. | Six of eight relay sessions ended exactly ten minutes after the last turn and 14 agents were killed; an earlier probe with a 25-second agent had hidden it. | measured |

## Plan limits

| ID | Scope | Lesson | Why | Source |
| --- | --- | --- | --- | --- |
| COST-12 | team | Claude Code reports the plan limits only to its status line, so a status line command saves them to a file the steps read; a headless session reads the rate limit events of its stream instead; limits that are unknown are not checked. | The limits are known only where the status line runs, and a check on an unknown figure would block for nothing. | workflow doc |
| COST-13 | autopilot | A low limit decides who may start a session, not whether one goes on: the relay starts nothing by itself while a window is low, an explicit start asks the owner, and a running session only warns once. | Stopping a session mid-task wastes what it spent; starting one on an empty plan wastes the next window. | workflow doc |
| COST-14 | team | A window the plan does not report (a plan with only a weekly window) is optional, not "unknown"; the code for it stays. | The owner changed plans, and a plan with that window may come back. | owner's decision |
| COST-15 | team | The run report gives the share of each limit and the tokens per session, role, task and agent, the Lead's context at start, peak and end, the rounds and the wake-ups, so the next run shows the effect of a rule. | Every rule in this file came from such a figure. | workflow doc |
| COST-16 | team | After each reported session the session's subagent transcripts and task outputs are cleared; a cleanup refuses any link or junction on its way. | Transcripts of a long run fill the disk, and a cleanup that follows a link can delete what is not its own. | workflow doc |
