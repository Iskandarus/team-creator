# Lessons: the team

Roles, the Lead, review and triage, rounds, testers, briefs and hand-backs. Scope words and source kinds are in [the README](../README.md).

## Modes and roles

| ID | Scope | Lesson | Why | Source |
| --- | --- | --- | --- | --- |
| TEAM-01 | team | A chat works alone by default; the team (a Lead with subagents) works in an autopilot run and when the owner asks for it in words. | The team costs agents and Lead wake-ups that a small request does not need. | CLAUDE.md rule |
| TEAM-02 | team | The main chat is the Manager and the Lead: it talks with the owner, splits the work, opens the worktrees, briefs the subagents, reviews, triages, pushes and asks; it does not write the change itself. | A Lead that writes code grows its own context, which is re-sent on every turn, and reviews its own work. | workflow doc |
| TEAM-03 | team | One author role per area, named for what it owns (an app, the backend, the scripts, the design, the docs), and an area has exactly one author role. | Two writers of one area conflict, and nobody owns its rules. | workflow doc |
| TEAM-04 | team | Read-only roles (reviewer, test designer, testers) get no Edit or Write tools; Bash is for reads, the named checks and the kit's ledger of leftovers. | A reviewer that can edit fixes instead of reporting, and the author never learns. | workflow doc |
| TEAM-05 | team | No role the project does not need, and no agent outside the roles: work that fits no role starts no agent, and the owner is asked whether to add a role for it, naming what it would own. | General-purpose agents (every tool, none of a role's rules, the Lead's model) took 10% of a run before the scripts got their own role. | measured |
| TEAM-06 | team | Every agent reads `common` and its role's decisions files as its first step; a decision there beats the brief. | A brief written in a hurry can contradict what the owner settled. | workflow doc |
| TEAM-07 | team | A task across folders is split into parts by role, in dependency order, on one branch named for the main role. | Each part keeps its author's rules and checks. | workflow doc |
| TEAM-08 | team | Another team comes as a plugin switched on in local settings, never in the committed ones; the project's own team is never a plugin. | Plugin agents and skills are always prefixed, so the owner's commands would change name, and a fresh clone would need a registration. | workflow doc |
| TEAM-09 | team | Device checks go to the tester of that device, never to an author. | An author asked to check something on the phone started a second emulator, and the owner asked why the machine was loaded. | owner's correction |

## Agents' rules

| ID | Scope | Lesson | Why | Source |
| --- | --- | --- | --- | --- |
| TEAM-10 | team | Decide or escalate: an author decides every technical question and lists the non-obvious ones under "Decisions made"; it returns early only for a product decision, being stuck after two or three different attempts, or a destructive action outside its worktree, and then with all questions at once. | Every early return wakes the Lead and stalls the task. | workflow doc |
| TEAM-11 | team | Hand-backs are short and fixed in shape: the head commit, what changed, the checks run with results, Decisions made, the table of case, test and result, the evidence per criterion, the Deviations. | The Lead reads every hand-back into a context that is re-sent each turn; a retelling of the diff is paid many times. | workflow doc |
| TEAM-12 | team | A task's working memory is an uncommitted `.scratch/task-notes.md` in its worktree (Status, Approach, Criteria and test cases, Decisions, Gotchas, Log); the worktree wins over the notes when they differ. | A fresh agent of a later round, or one after a crash, continues from it; the transcript is not memory. | workflow doc |
| TEAM-13 | team | Reviewers and testers judge the branch on its own and do not read the author's notes. | The author's account bends the reader's view. | workflow doc |
| TEAM-14 | team | Every agent works only in the folder it was given, checks the branch name before the first change, and never touches the main folder. | An agent that edits the main folder blocks every run. | workflow doc |
| TEAM-15 | team | A finished agent is never resumed: a fresh one gets a compact brief (the diff stat and the findings with decisions) or, after a stop with no hand-back, a recovery brief (why it stopped, what `git status` and `git diff --stat` show). An interrupted agent is resumed only while its context is small or its last turn recent. | A resumed long context is expensive and carries the old mistakes. | workflow doc |

## Stages, review and triage

| ID | Scope | Lesson | Why | Source |
| --- | --- | --- | --- | --- |
| TEAM-16 | team | One table names the stages each kind of change goes through: docs and small script changes are read by the Lead and skip testers; an app change gets the reviewer and the testers; a security path gets the strongest reviewer. | Every stage has a cost, and a change that cannot break a user's data does not need all of them. | workflow doc |
| TEAM-17 | team | A small task (a small model suggested, or at most two files) gets no test designer: its author writes the cases into its notes first, the Lead checks them and writes them into the issue, and the same author, resumed, does the work. | Every finishing agent wakes the Lead, whose re-reads were 47% of all tokens of a run, with 22 agents on one task. | measured |
| TEAM-18 | team | The light path: a change of at most 60 changed lines, outside the app, the backend and the security list, gets no reviewer; the Lead reads the diff and runs the tampering scan itself. | A 60-line diff costs the Lead less to read than a reviewer's fresh context and the wake-up it brings. | measured |
| TEAM-19 | team | The reviewer gives each finding a severity (critical, high, medium, low, nit; medium and above block) and a mark: `mechanical`, fully given by the finding, or `needs understanding`. | The mark decides who fixes it: a round of mechanical findings goes to a cheap fixer, any other round to the author whole. | workflow doc |
| TEAM-20 | team | The Lead triages every finding by reading the code at it: fix, reject with a one-line reason, follow-up as a backlog issue, or ask the owner; findings and decisions go as one comment on the pull request. | A forwarded claim nobody checked sends an author after a non-bug. | workflow doc |
| TEAM-21 | team | "Looks fine" is not a review: a review with nothing to find names the rules, cases and checks it went through. | It shows the review happened and what it covered. | workflow doc |
| TEAM-22 | team | Model and effort follow the risk: the small model for small and mechanical work, the middle one by default, the strongest for migrations, access rules, sign-in, secrets, data integrity, and the service's auth and merge. | A cheap model on a data path misses what costs most; a strong model on a typo wastes the plan. | workflow doc |
| TEAM-23 | team | A large review round on a security or integrity path gets a second strong review rather than a Lead read. | One such round, read only by the Lead, hid five more findings. | run journal |
| TEAM-24 | team | A named limit accepted in review is written in the pull request for the owner, and the description never says no deviation is open when one is. | The owner decides on the card; what it does not say, the owner cannot weigh. | Lead review |
| TEAM-25 | team | Review findings are settled before the testers start. | A commit after a tester's pass clears the pass, so a late fix costs a second test round. | Lead review |

## Rounds

| ID | Scope | Lesson | Why | Source |
| --- | --- | --- | --- | --- |
| TEAM-26 | team | A round is any pass of a task back to an agent after the author's first hand-back: after a review, a fixer round, after a tester's fail, after the owner's send-back or answer, after a rebase that conflicts. A step counts them, and the fourth needs the owner, offered a split into named parts or a named change of approach. | One task took 12 rounds, 22 agents and 7% of a run because each kind of round started its own count. | measured |
| TEAM-27 | team | At the cap, commit and push what is done before asking. | The owner judges real work, and nothing is lost while the question waits. | workflow doc |

## Testers

| ID | Scope | Lesson | Why | Source |
| --- | --- | --- | --- | --- |
| TEAM-28 | devices | One tester per device group at a time, each in its own folder detached at the head under test and its own space of the app's data. | Two testers on one device, one checkout or one data space spoil each other's evidence. | workflow doc |
| TEAM-29 | devices | A tester takes its next card by a rule in code (half-checked cards first, then the order of arrival) and never picks one itself; the Lead records the verdict after triage. | A choice by a model drifts; a rule in code is the same in every session. | workflow doc |
| TEAM-30 | devices | A verdict counts only for the task's diff it was given on (compared by patch id); a commit to the task's code clears it, and a fix is checked again by every group. | A pass on an older diff says nothing about the new code. | owner's decision |
| TEAM-31 | devices | A tester's bug inside the cases or criteria fails the task (a bug inside the criteria but outside the cases first gets a new case and a test); a bug outside the task becomes a backlog issue and does not fail it; a bug against an agreed case goes to the owner. | Each kind has one owner, and the task is held only by its own bugs. | workflow doc |
| TEAM-32 | devices | The owner allows the testers' own steps (taking a card, opening their folder) in the session's permissions before the first run. | Otherwise every tester stops at a permission prompt on its first step. | workflow doc |
| TEAM-33 | autopilot | Several tasks run at once only when independent: nothing they need is still in flight, no files in common; at most as many authors as the owner chose, three unless they say another number, and one tester per group. | Two tasks on one file conflict at the rebase, and more authors than the Lead can triage stall in review. | workflow doc |
