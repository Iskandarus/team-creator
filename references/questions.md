# Question guide

The creator asks before it builds. It reads what the repository and the call already give (code, a README, a description in the call), then asks the owner what they do not answer, in as many rounds as it needs, and builds nothing on a guess it could have asked about. The level of the person answering is "Client" unless the call names another: a Client is asked about the product in plain words and the creator decides the technical side itself, explaining each choice; a "Developer" is asked the Client questions and the technical ones too.

## How to ask, at every level

- **One language.** Ask in the language of the call; if the call does not show it, the first question is which language the owner wants to be asked in. Everything said to the owner from then on is in that language (OWN-11); what goes into git stays English (OWN-12).
- **Rounds by topic.** A round holds the questions of one or two topics below, five to eight at most, so the owner can answer from a phone. The next round follows from the answers.
- **Options and a recommendation.** Where an answer is a choice, offer the options with the recommended one first and marked, and say what each leads to; always allow the owner's own words (OWN-02).
- **Plain words at the Client level.** No stack names, no "CI", no "migration" unless the owner used them first; ask about what the owner sees and wants, and translate it into the technical decision yourself.
- **Explain what you decide.** At the Client level each technical choice is stated in one sentence with its reason and the alternative not taken, for example: "Each change is checked on a Windows build of the app before you see it, because that is faster than a phone emulator; things only a phone can show are checked on the emulator."
- **Record the answers.** An answer that holds beyond the setup becomes a line in the project's first decisions files (OWN-05), so the team never asks it again.
- **A plan is not a go.** Show the proposed team (roles, rules, the first tasks) as a short summary and build the pull request only on the owner's explicit go (OWN-01).

## Client level

Each question is written as it can be asked. The right column says what the answer decides, so the creator knows why it asks and which row of [decision-table.md](decision-table.md) it moves toward.

### The product

| Ask | It decides |
| --- | --- |
| What should it do, in a few sentences, and for whom? | The kind of project, the first roadmap rows, the vocabulary of the docs |
| What exists already: an idea, a description, drawings, code, an older version? | Whether the creator starts from nothing, from a description or from code, and what it must read first |
| What is the first thing that must work, so you would use it? | The first tasks of the roadmap and their order |
| What is it not, or not yet? | The scope written into the README and the backlog left out of the first roadmap |
| What would be the worst thing it could do (lose your data, show something private, cost money)? | The security paths for the strongest reviewer and the rules "nothing that can lose data" |

### The people who use it

| Ask | It decides |
| --- | --- |
| Who uses it: only you, people you know, or anyone? | Accounts, access rules, privacy, how strict the review of sign-in is |
| In which languages should it speak to them? | The localization rule and the languages of the strings files |
| Should it work for people who make text bigger or use a screen reader? | The large-text and contrast rules and their tests (DES-10, DES-11) |

### Where it runs

| Ask | It decides |
| --- | --- |
| On what should it run: a phone (Android, iPhone), a computer (Windows, Mac), in a browser? Which comes first? | The stack, the author roles, the testers and their device levels |
| Must it work without the internet? | The offline rules, the cases about losing the network |
| What devices do you have for checking: a phone, a Windows or Mac computer? | Whether testers can check on a real device or only an emulator; an iPhone app needs a Mac |

### Data and secrets

| Ask | It decides |
| --- | --- |
| What does it keep: files, notes, accounts, payments? Where should that live: in your account at a service, on your own server, only on the device? | The backend row, the backend role, the hosting |
| Is any of it private or personal? | Access rules on every table, no real data in tests and drawings |
| Which accounts or keys will it need (a service account, a bot, a payment provider), and do you have them? | The list of secrets by name; the rule that each lives in your machine's environment and is never typed into the chat (OWN-25) |
| Is there anything you must do yourself, like typing a sign-in code? | Which steps wait for you, and the Waiting for owner column (OWN-16, OWN-26) |

### The look

| Ask | It decides |
| --- | --- |
| Is there a look already: a brand, colours, an app you like, drawings? | The design source and whether a `design` role is needed |
| Light, dark, or both? | The themes every screen gets (DES-05) |
| Do you want to see drawings of a screen before it is built? | The design approval step (OWN-18) |

### Who decides what

| Ask | It decides |
| --- | --- |
| Which decisions do you want to keep for yourself (what it does, how it looks, paid services, where it is hosted)? | The questions the Lead takes to the owner and the ones it answers itself (OWN-09) |
| What may the team do without asking: open windows on your desktop, use your computer while you are away, install tools? | The permissions and the rules of the testers (OWN-28) |
| What must it never touch: your own apps and accounts, the live system, certain folders? | The "never" lists of the agents (OWN-27, OWN-29) |
| Who merges the finished work: you, by a button? | The merge rule (OWN-15); the default is the owner's press |

### How you want to be asked and told

| Ask | It decides |
| --- | --- |
| Where should questions reach you: in this chat, or in a Telegram bot with buttons? | Whether the autopilot service and a bot are set up |
| How often do you want news: each finished task, a daily summary, only questions? | The notices and the report caption |
| When you are away, should the work go on with what does not need you, or wait? | The batch and stop rules of the run (OWN-07) |
| Is there a time the computer must be left alone? | The relay's schedule and the load rules (HOST-09) |

### Limits

| Ask | It decides |
| --- | --- |
| Is there a budget for paid services or a plan limit to keep? | The services chosen, the model table, the plan thresholds (COST-13) |
| Is there a date or an order that matters? | The roadmap order |
| How much disk space and computer power can it use? | Where large files and emulators live (HOST-10) |

### Done

| Ask | It decides |
| --- | --- |
| How will you know a feature works: you try it yourself, you read a short report, you trust the checks? | The tester roles, the report form, which cases are device cases |

## Developer level

The Developer level asks everything above, more briefly, and adds these. A Developer may also answer "decide yourself" to any of them; then the creator decides and explains as at the Client level.

### Stack and repository

| Ask | It decides |
| --- | --- |
| Languages, frameworks and their versions; the package manager; the folder layout (one app or several, a monorepo)? | The author roles and their folders |
| The formatters, linters, type checks and test runners in use, and whether the main branch is green today? | `checks.areas` and the baseline; a red main is fixed or recorded with the owner first (TST-25) |
| Code conventions already in force (lint sets, naming, file size, comment style)? | Which of the common form and code rules are taken as they are and which are adjusted |
| Generated code, lock files and vendored files, and whether they are committed? | The form exemptions and the rule on generated code (REP-25, REP-35) |
| Files a build needs that are not in git (keys files, native libraries, local SDK paths)? | `worktrees.copy` and the template files (REP-07) |

### Environments and the live system

| Ask | It decides |
| --- | --- |
| Which environments exist (local, staging, production), and who deploys to each? | The owner-only steps (OWN-29) and what a hand-back says needs deploying |
| How the schema changes (migrations, their tool, their rollbacks)? | The backend role and its rules |
| Where secrets live and their variable names? | `secretVariables` and the agents' rules for secrets |
| Is hosted CI available and trusted, or only local runs? | Whether any check depends on CI (HOST-19) |

### Testing

| Ask | It decides |
| --- | --- |
| What an integration test may use (a database in a container, a test account, a sandbox of a provider)? | The integration level and the headers of those tests |
| Devices, emulators and their serials, browsers, screen sizes to check? | `deviceCheck`, the testers, their device levels |
| Separate test data (an account or a space only for tests)? | The testers' spaces (TEAM-28) |
| How long a full test run may take on the machine? | How often full runs happen, the parallelism (HOST-09) |

### Review and the team

| Ask | It decides |
| --- | --- |
| Which paths are security paths for the strongest reviewer? | The model table (TEAM-22) |
| Which areas the developer keeps writing personally, if any? | Roles left out, folders no agent writes |
| An existing `CLAUDE.md`, agents or skills to keep? | What the creator reads and keeps instead of replacing |
| How many tasks at once, and the round cap? | The parallel limits (TEAM-33) and the rounds rule (TEAM-26) |

### The autopilot

| Ask | It decides |
| --- | --- |
| Whether the project is run by the autopilot, and on which machine? | The kit install, the relay, the status line for the limits (COST-12) |
| The bot for this project: who creates it, and how the token and chat id reach the service (as secrets the owner enters, never printed)? | The project's registration in the service |
| The GitHub Project board to use or create? | The board and its columns |

## A project that already has a team

When the creator runs on a project with a team, it reads the agents, `CLAUDE.md`, the workflow docs and the configuration first, then asks what changed: the goals, the stack, a rule the owner wants added or dropped. Before proposing anything it lists every edit the project made to its own agents and rules since they were created, and it proposes changes as a pull request that shows each one; nothing the project changed is overwritten silently.

## Before building: the checklist

- The row of the decision table is chosen, or a combination of rows, and each field of it (roles, checks, proof, design source, form rules, security paths) is answered or decided and explained.
- Every secret the project needs is known by name, and how it reaches the machine or the service.
- The owner's language, the channel for questions and the merge rule are known.
- The first roadmap tasks are written from the answers, in the owner's order.
- The answers that hold beyond the setup are written as the first lines of the decisions files.
- The owner has seen the summary of the team and said to go.
