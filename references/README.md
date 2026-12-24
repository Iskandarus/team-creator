# The creator's references

The `/autopilot-creator` skill builds a team of agents for a project by asking its owner. What it knows about fitting a team to a project is what these files say. They were distilled from the first project the autopilot ran, a Flutter app with a hosted Postgres backend, Node scripts and a Python service, and they hold only what is expected to hold for other projects.

This folder sits at the root of the creator's own repository: the kit is what a project installs and commits, and it lives in Iskandarus/autopilot-kit, while the creator runs from its own clone and is never installed into a project.

## What each reference is for

| File | Read it when | What it gives |
| --- | --- | --- |
| [interview.md](interview.md) | Before the first question, by whoever holds the interview | The course of the interview: what it needs, what is read, asked and done, in order, and what is never done |
| [questions.md](questions.md) | Before anything is built, and in every round of questions | What to ask the owner at the Client level and at the Developer level, what each answer decides, and how to ask |
| [decision-table.md](decision-table.md) | After the answers, to choose the team | A kind of project and stack leads to the roles with their folders and tools, the checks per area, how a feature is proven end to end, the design source and the form rules |
| [lessons/](lessons/) | When writing the agents, `CLAUDE.md`, the workflow docs and the configuration | One line per lesson, with its reason and the kind of source it came from |
| [worked-example.md](worked-example.md) | As a model of a finished team | The first project's team, each role and rule annotated with why it is there |
| [kit-contract.md](kit-contract.md) | Before a team is built or set up on a kit other than the owner's, when a kit is described by a profile, or when a template, the render or the setup starts relying on something new of the kit | What any kit must hold for a built team and for the setup, the creator's file that relies on each item, and how `setup/kit-check/check.mjs` checks a kit against it without running it; the format of a kit profile, its capabilities and core, and how `setup/kit-check/describe.mjs` checks what a kit has and lacks |
| [setup/team-on-kit.md](setup/team-on-kit.md) | When a template, the render, the proposal or the settings change what a team on another kit gets | What the documents of a team say for each capability its kit has, has in its own way or lacks, the files outside the templates, the texts of its proposal, and what its settings may allow |
| [setup/kit-in-spec.md](setup/kit-in-spec.md) | Before a team spec names a kit with a profile, or when the reader of such a spec changes | What the `kit` of a team spec takes, how the build checks a described kit, and every fault of a profile against the rest of its spec with the line that refuses it |
| [setup/described-kit.md](setup/described-kit.md) | Before a team on a kit its spec describes by a profile is set up, or when the setup of such a kit changes | How the setup installs that kit by the way its profile names, and which of the board, the roadmap and the first tasks it takes for it |
| [setup/installed-kit.md](setup/installed-kit.md) | Before a team is built or set up on a project that holds one of the example kits already, or when the marks of a profile change | How the read step recognises such a kit by its marks, and why the setup installs nothing of it |
| [setup/kit-settings.md](setup/kit-settings.md) | When the creator asks about a setting of the kit's configuration, or is to ask about a new one | How a kit is seen to have the setting, what the build writes and leaves out, and the lines that stop it on a kit without it |
| [setup/kits.md](setup/kits.md) | When a kit other than the default one is to be described, or when the list of capabilities is in question | What eight other kits have and lack, each with its source, as read on one date |
| [keeping-current.md](keeping-current.md) | After a project's run, or when the owner corrects the work | How lessons from the projects the creator builds come back here as pull requests |

## The lessons

Each file of `lessons/` is a table with one lesson per row: `| ID | Scope | Lesson | Why | Source |`.

- [owner.md](lessons/owner.md) - working with the owner: asking, language, decisions, approvals, the owner's own things
- [repository.md](lessons/repository.md) - branches, worktrees, commits, pushes, the form rules and the code rules that hold in any stack
- [tests.md](lessons/tests.md) - test cases, regression tests, tampering, offline tests, gates, evidence
- [team.md](lessons/team.md) - roles, the Lead, review and triage, rounds, testers, briefs and hand-backs
- [cost.md](lessons/cost.md) - tokens, sessions, waiting and plan limits
- [host.md](lessons/host.md) - the owner's machine, Windows, devices and external services
- [design.md](lessons/design.md) - the source of the look, themes, text size, board checks

An ID (`OWN-07`, `TST-11`) is never reused. A lesson that stops holding is struck through with the reason, not deleted, so a reference to it still resolves ([keeping-current.md](keeping-current.md)).

### Scope words

| Word | The lesson holds for |
| --- | --- |
| `all` | every project, alone or in a team |
| `team` | a project run by a Lead with subagents |
| `autopilot` | a project run by the autopilot steps, the relay and the bot |
| `ui` | a project with screens |
| `devices` | a project checked on a phone, an emulator or a desktop build by testers |
| `windows` | a project whose owner's machine runs Windows |
| `backend` | a project with a live database or a deployed service |

### Source kinds

"Source" names the kind of place a lesson came from, never an issue or pull request number:

| Kind | What it is |
| --- | --- |
| owner's decision | A lasting decision of the owner, recorded in the decisions files of a run |
| owner's correction | The owner stopped or corrected the work in the chat, and the Lead kept it in its memory |
| Lead's memory | A trap the Lead met and kept in its memory, with no correction by the owner |
| owner's answer | The owner's answers to the questions of a run, read across many issues |
| owner's send-back | The owner sent a finished pull request back with a comment |
| Lead review | The Lead's triage of a review round on a pull request |
| QA round | A tester's report and its triage |
| run journal | A trap or a step seen during a run, kept under Open items of the run journal |
| measured | A figure of the run report or of a probe, written in the workflow docs |
| CLAUDE.md rule | A rule of the project's `CLAUDE.md` or of the owner's global rules |
| workflow doc | A rule of the project's workflow documents or agent files |

## How the creator uses them

1. Read what the repository and the call give, then ask by [questions.md](questions.md), as many rounds as needed. Build nothing on a guess the owner could have answered.
2. Find the row of [decision-table.md](decision-table.md) that fits; a project that spans kinds takes the roles of each row once. A row marked as an assumption is said to be one when the creator explains its choice.
3. Take the lessons whose scope fits the project and turn them into the rules of `CLAUDE.md`, the agents and the workflow docs: a rule a person must follow goes into `CLAUDE.md` or an agent; a rule code can check goes into the configuration or a check.
4. Compare the result with [worked-example.md](worked-example.md): every role and rule there that the new project lacks needs a reason, and every one it adds needs one too.
