# Worked example: the first project's team

The first project the autopilot ran, described as a model of a finished team. It is an app that keeps a user's large files in a messenger chat the user owns and keeps their structure, links, photos and tags in a hosted Postgres backend; Android first, then Windows. Beside it grew a second Flutter app for the Windows desktop, a set of Node scripts that run the autopilot, and a Python service in its own repository that talks to the owner through a Telegram bot. One owner, who reads Russian, works mostly from a phone and merges every pull request.

Each role and rule below says why it is there, mostly by the lesson IDs of [lessons/](lessons/). The agent files are described, not copied: their product-specific parts are listed at the end under What not to copy.

## Modes

- **A chat works alone by default** and does the task itself, opening the task with a step that switches the main folder to the task branch and moves the card, so the autopilot does not take it too. Why: most owner requests are small, and a team costs agents and wake-ups (TEAM-01).
- **The team works in an autopilot run, or when the owner asks for it in words.** Why: the team is how work goes on while the owner is away.
- **Another team is a plugin switched on in local settings.** Why: TEAM-08.

## The Lead

The main chat is the Manager and the Lead. It takes the next rows of the roadmap, splits them, opens a worktree per task, briefs the subagents in the background, triages their work, pushes, opens the pull request and hands it to the owner through the bot. It never writes the change itself, never merges, never edits the main folder and never starts an agent that is not a role. Why: its context is re-sent on every turn (COST-01), a reviewer must not review its own work, and general-purpose agents cost a tenth of a run (TEAM-05).

## The roles

| Role | Owns | Tools | Model | Why it is there |
| --- | --- | --- | --- | --- |
| `flutter` | Both Flutter apps, and only it writes there | Read, Grep, Glob, Edit, Write, Bash | the issue's suggestion | One writer per area (TEAM-03). Has its own emulator serial, so it never touches the testers' device (HOST-15) |
| `supabase` | Migrations with rollbacks, access policies, storage, the scripts that prove them | the same, plus the backend's MCP server | the issue's suggestion | Data rules are the costliest to get wrong; every policy is proven by a check that also shows it can fail; nothing reaches the live project without the owner's word (OWN-29) |
| `ops` | Scripts, hooks, and the service in its own repository | Read, Grep, Glob, Edit, Write, Bash | the issue's suggestion | Added after general-purpose agents did the scripts and took 10% of a run (TEAM-05). Never touches the live server or real secrets |
| `design` | The HTML mockups and the design docs | Read, Grep, Glob, Edit, Write, Bash | the issue's suggestion | The mockups are the source of the look (DES-01); a mismatch with the app is reported, not fixed, since only `flutter` writes the app |
| `docs` | README and `docs/` | the same | small | A document that reads well but describes something other than the code is not a result; facts come from the code or from whoever measured |
| `test-designer` | Nothing; proposes cases, a slug, files, a model and dependencies | Read, Grep, Glob, Bash (reads and the ledger of leftovers) | middle, strongest on security paths | Cases before the work, by someone other than the author (TST-01); skipped for small tasks (TEAM-17) |
| `reviewer` | Nothing; reports | Read, Grep, Glob, Bash (reads, checks and the ledger of leftovers) | middle, strongest on security paths | The case checklist, the tampering scan, the rules and lenses, severities and marks, the part of the kit's rule "Fix or known limit" for each finding, as the test designer and the testers name it too (TST-19, TEAM-19 to TEAM-21) |
| `fixer` | Only the listed fixes | Read, Grep, Glob, Edit, Write, Bash | small, low effort | Cheap rounds for mechanical findings; it skips anything that needs a choice or touches a test case (TEAM-19) |
| `qa-desktop` | Nothing; tests the Windows build | Read, Grep, Glob, Bash, the backend's MCP server read-only | middle | Every screen is checked on the desktop build, which builds and drives faster than the emulator; never starts the emulator (TEAM-28) |
| `qa-mobile` | Nothing; tests the APK on the emulator | the same | middle | Only what a phone alone shows; the only role that drives the emulator (TEAM-09, HOST-15) |

### What every agent file holds

Each agent file has the same sections, in the same order, and each exists for a reason:

- **A turn cap and no Agent tool** in the opening of the file: `maxTurns` 40 for the fixer, 80 for the reviewer and the test designer and 150 for every author and tester, so a run nobody watches ends; `disallowedTools: Agent` is a second lock beside a `tools` line without it, so no agent starts another (TEAM-05).
- **Decisions first**: read `common` and the role's decisions files before anything else; a decision beats the brief; the older ones in `decisions/archive/` are not read at the start but grepped when in doubt (TEAM-06).
- **Where it works**: the worktree it is given, the branch checked before the first change, never the main folder, never a branch switch (TEAM-14, REP-05); an author does only the work of its ticket and lists any other change asked for.
- **The rules of its area** as short bullets, with the full text left in `CLAUDE.md` and the README (REP-29).
- **Known traps** of its area, each one line (for the app: a framework field that moved between versions, a made-up id that breaks a foreign key).
- **Before every commit**: the exact checks of its area, the form check after the commit (TST-24), and committing from inside the worktree (REP-16).
- **Test cases**: implement every unit and integration case by its ID, never change one, report a wrong case under Deviations (TST-08, TST-09, TST-11).
- **Decide or escalate** (TEAM-10), **Task notes** (TEAM-12) and **Hand-back** in a fixed shape (TEAM-11).
- **Temporary files**: what it makes outside its scratchpad and the task's worktree is recorded at once in the machine's ledger of leftovers, under the name of the repository, removed after the work and closed there; a path that could not be removed is named in the hand-back and in a Failure block. The testers are told their usual leftovers too (HOST-01).
- **What it never touches**: other roles' folders, the live systems, real secrets (OWN-25, OWN-29).

## The rules of CLAUDE.md, annotated

`CLAUDE.md` is short bullets of rules and traps; every argument lives in `docs/` (REP-29).

- **Language.** Everything in git is English; the owner's language only for people outside git, in the localization files and in one data file of the automation's texts; the bot speaks the owner's language and the git host keeps English (OWN-11 to OWN-13).
- **Form.** Keyboard characters only; files of 200 lines as the target and 350 as the ceiling; at most 6-7 files per folder; every exemption listed with its reason; no task numbers; code that describes itself; one form check names the owner of every file it fails on (REP-22 to REP-30).
- **Secrets.** Named only as `$NAME`, typed by a helper that prints only the length; the defines file is never printed (OWN-25).
- **No AI attribution, small commits, never revert unfinished work of others** (REP-06, REP-12 to REP-15).
- **Framework rules.** No interface string in code; a layer with no screen returns a failure kind; branch on codes, not messages; nothing baked into a build; generated code committed; limits read at run time; one lint set with justified exceptions (REP-31 to REP-35, DES-14).
- **Design.** Mockups first, light and dark, text at twice the size and 4.5:1, nothing appears at once (DES-01 to DES-13).
- **Testing discipline.** Cases in the issue before the work; the normal suite offline; a regression test checked against the old code; measure before diagnosing; a test leaves the temp folder as it found it; the framework's widget-test traps (TST-01, TST-14, TST-17, TST-22, TST-23).
- **Branches and pull requests.** One task, one branch, one worktree in the team; `--no-track`; the owner merges, squash only; the cleanup after a merge (REP-01 to REP-04, REP-18, REP-19, OWN-17).
- **The backend.** Every schema change a new migration with its rollback; an applied migration is never edited; access rules on every table, a table without a policy is a defect; the service key never reaches the app.

## The stages of a task

| Stage | Who | Card | Why |
| --- | --- | --- | --- |
| Test design | `test-designer`, or the author first for a small task; the Lead writes the cases into the issue | Todo | The contract exists before the code (TST-01, TEAM-17) |
| Begin | a step opens the worktree from `origin/main`, copies the files a build needs, sets the card and its Agent field | In progress | REP-02, REP-03, REP-07 |
| Author | the role of the folder, on the issue's model | In progress | TEAM-03, TEAM-22 |
| Push | one step: fetch, rebase, push with lease, open the pull request | In review | REP-17 |
| Lead review | the reviewer, or the Lead alone on the light path; the triage as one pull request comment | In review | TEAM-16 to TEAM-21 |
| Ready for test | a step queues the card with the device groups it needs | Ready for test | TEAM-29 |
| Testers | one per group, each in its own folder and data space; the Lead triages and records each verdict | In test | TEAM-28 to TEAM-31 |
| Back to the author | a fail, a send-back or a conflict, counted as a round; the fourth needs the owner | Todo with `reopened` | TEAM-26 |
| Ready | a gate refuses until the pull request is clean, current, ticked, every case has a test and the checks pass; a Russian summary goes to the bot | Waiting for owner | TST-26, OWN-15 |
| Merge | the owner presses Merge and the service merges; the next step tidies up | Done | OWN-15, OWN-17 |

The kind of change chooses the stages: docs and small script changes go on the light path with no testers, a change to the app gets the reviewer and the testers, a security path the strongest reviewer (TEAM-16).

## Decisions files

`common` (read by every agent), `lead` (workflow, merges, the board, rounds), `qa` (devices, the emulator, sessions, test data), `design` (the look), `app` (the product's behaviour). Each agent reads only `common` and its own, and each file is capped. Why: a decision the owner made once must reach every agent that it binds, and nothing else (OWN-05, OWN-06).

## The automation around it

- **The steps** are one script with subcommands for what code decides: start, the baseline, the next tasks, begin, push, the testers' queue, ready, ask, wait, rounds, continue. Why: a status decided by code is the same in every session, and each step saves the Lead requests (COST-05).
- **The run journal** on disk is the Lead's memory across compactions and sessions (COST-08).
- **The relay** starts sessions one after another, a batch each, and waits for the owner when nothing is left (COST-01, COST-10).
- **The service and its bot** carry the questions, the cards, the Merge button and the owner's notes; the roadmap lives there, not in git (REP-09).
- **The analyzer** turns the journal, the events and the transcripts into a report per session, role, task and agent (COST-15).

## What came late, and belongs in a new team from the start

Each of these was added after a run showed its cost. A team the creator builds starts with them:

- a role for the scripts, so no general-purpose agent is ever needed (TEAM-05);
- the reviewer's marks and the fixer, and a round cap that counts every kind of round (TEAM-19, TEAM-26);
- no test designer for small tasks, and the light path (TEAM-17, TEAM-18);
- sessions sized by the Lead's context, and the journal edits chained (COST-01, COST-04);
- one step for push and pull request (REP-17);
- testers split by device group, with their own folders and data spaces, and debug data apart from the owner's release app (TEAM-28, HOST-14);
- decisions split per role (OWN-05);
- the Waiting for owner column and the owner's language in the bot (OWN-16, OWN-11);
- design in HTML mockups in the repository rather than a hosted editor (DES-02).

## What not to copy

These are the first project's own and do not belong in another team unless its answers bring them back:

- the messenger library, its session rules, the upload limit read from the account and the split of files into parts;
- the three places a tester compares (the screen, the messenger channel, the backend rows) as a fixed list: another product has its own places (TST-30 keeps the rule);
- the emulator's name and serials, folder paths of the owner's machine, the testers' app spaces;
- the second app's own look and its design source;
- the backend provider's MCP server and its key rules, unless the project uses that provider;
- Russian as the owner's language.
