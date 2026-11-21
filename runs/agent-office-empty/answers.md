# Stand-in answers: the agent office, an empty project, Client level

The owner is the GitHub account Iskandarus, who runs this project and its autopilot alone. The project has a repository whose README holds only its title, and nothing else. They are not asked as a developer here: they answer at the Client level, in short plain sentences, about what they see and want, and use a technical word only where the question used it first or a fact below names it. Every reply names the IDs of the facts it uses, as `[F03]`, or `[fallback]` where no fact answers.

Sources: "office docs" are the files of `docs/office/` of tg-resource-manager, where the office is built until it moves to this repository; "decisions <file>" is an entry of the owner's decisions file of that project, quoted in its own words; "CLAUDE.md" is that of tg-resource-manager; "the README" is this repository's README at 21326bd7, which holds only the line "# agent-office".

## The session and the names

- F01. Ask me in English in this session: its record goes into a public git repository. The team itself speaks Russian to me (F02). Source: the README holds no language; the record of this session goes into git.
- F02. Everything the team says to me, in the chat and in the bot (questions, cards, notices, reports), is Russian; everything that goes into git is English. Source: CLAUDE.md, Language: "Russian is for people, outside git", "Everything that goes into git is English", "The bot speaks Russian and GitHub keeps English."
- F03. My GitHub account is Iskandarus and the repository is Iskandarus/agent-office; the board is the GitHub Project "Agent Office" of the account Iskandarus. Take no account, name or path from anywhere else. Source: decisions common.md: "(Iskandarus/agent-office, Project 14".
- F04. The board: keep my GitHub Project "Agent Office"; it already exists with its open items, so no second board and no new first issues. Source: decisions common.md: "goes to its own repository and board (Iskandarus/agent-office, Project 14".

## The product

- F05. What it is: a Windows app, the agent office, that runs and follows agent sessions: it starts each session in its own terminal, shows the team of a session as a room seen from above with a desk per agent, and shows what each agent does and says. Source: office docs, floor.md: "The room of a session seen from above"; run.md: "the office starts each session of the run in its own terminal, follows its team on the floor".
- F06. What it does beyond the floor: a panel with an agent's session lines, a bar that puts the Lead's question to me, a status bar, settings, a page per project, and running a project's autopilot in place of the relay. Source: office docs, run.md: "The office can run the autopilot of a project in place of the relay"; settings.md: "What the office keeps about itself"; team-model.md: "A session entry is one line of an agent's session as a reader sees it".
- F07. It is built in Flutter for Windows, with the app at the repository root, in the folders lib/, test/, integration_test/, packages/, bin/, assets/ and windows/; the first provider is Claude Code, and the agent model is not tied to it: other providers come later. Source: office docs, team-model.md: "The office holds one provider-neutral model of its session's team"; decisions common.md: "The office's agent model is provider-neutral"; the owner's answer of 2026-11-21: the app's folders, bin/ with them.
- F08. What exists already: the office as working code that was built beside the TG Resource Manager app and moves here, its drawings of the screens, its docs and its checks; this repository holds none of it yet. Source: decisions common.md: "here only their planned main features"; the README holds only its title.
- F09. What comes first: the open items of my board "Agent Office", in the order they already have there. Source: F04.
- F10. What it is not: not an agent runner of its own and not a chat client: it follows Claude Code sessions and hosts them in a terminal. No other provider yet. Source: office docs, claude-code-adapter.md: "it only reads: no file of the session, its settings or the project is written"; decisions common.md: "other providers come later".
- F11. The worst it could do: show a secret on the floor or in a panel, write to a project's files while following a session, or start a second autopilot on a project that already has one. Source: office docs, run.md: "Two autopilots never run one project at once"; claude-code-adapter.md: "it only reads".

## The people who use it

- F12. It is for me alone for now, on my Windows laptop; no sharing and no other user. Source: decisions common.md: "In the end the office app becomes the relay".
- F13. It speaks English and Russian: every text a user reads exists in both languages; the Language setting is System, Russian or English. Source: office docs, settings.md: "`language` (`system`, `ru`, `en`)".
- F14. It must work with big text: text holds at twice the size, a Text size setting runs from 1.0 to 2.0, and text reads at a contrast of 4.5 to 1. Source: office docs, settings.md: "`textScale` (1.0 to 2.0)".

## Where it runs

- F15. Windows only, on my laptop, as a desktop window. No phone and no browser. Source: README of tg-resource-manager, Repository layout: "a Flutter Windows app".
- F16. For checking I have the Windows laptop alone; this project has no phone check and no second device. Source: F15.

## Data and secrets

- F17. What it keeps: its settings file `office_settings.json` and a data folder with the recent projects and the session options, under my user folder; the transcripts of Claude Code stay where Claude Code keeps them and the office only reads them. Source: office docs, settings.md: "`office_settings.json` in `%APPDATA%\AgentOffice`".
- F18. It is private: no secret, token or password in a URL is shown on the floor, in a panel or in a log. Source: office docs, claude-code-adapter.md: "it only reads"; CLAUDE.md, Rules of the work: "Secrets stay out of the conversation."
- F19. This project has no secret by name: no secret variable, no secret file and nothing to copy into a new worktree. Source: office docs, settings.md: the office keeps its settings and the recent projects, and no key.
- F20. What I do myself: I run the autopilot service on my server and set the service variables on my machine; I make the releases; I merge. Source: decisions lead.md: "the owner adds a project on the VPS"; CLAUDE.md: "squash only, with the Merge button in the bot or on GitHub".

## The look

- F21. The look exists: the office design artifact (night world, Pixelify Sans, IBM Plex Sans, JetBrains Mono, amber and glow) and drawings of every screen as local mockups kept in step with it; the office never takes the look of the TG Resource Manager app. Source: decisions common.md: "(night world, Pixelify Sans, IBM Plex Sans, JetBrains Mono, amber and glow), never TG Resource Manager's styles".
- F22. One night look only: no light versions of the boards or of the app; the Day and night setting drives only the sky in the floor's window. Source: decisions app.md: "The office has one night look: its boards and the app have no light version, and the Day and night setting drives only the floor's window sky".
- F23. Yes, a change of a screen is drawn first as a mockup, in the same piece of work, and the app is built from it; the mockups and the artifact are kept in step. Source: decisions design.md: "The office mockups and the office design artifact dd21c9b2 are always kept in step".
- F24. A design role draws the mockups in docs/design/; a fix of boards needs no special model. Source: decisions common.md: "Small design fixes need no fable".
- F25. The finished screens are checked against their boards: the gate holds at 2 dp, with a few named residuals, each a board, a landmark and its own bound. Source: decisions common.md: "The office board gate may name accepted residuals, each a board, a landmark and its own bound".
- F26. Nothing appears at once: desks come out one step apart, and reduced motion puts everything at once; durations and curves come from one motion definition. Source: office docs, floor.md: "Reduced motion puts every desk out at once".

## Who decides what

- F27. I keep for myself: what the office does and how it looks, the order of the work and the moves of the office; an agreed test case changes only by my word. The team decides every technical question itself. Source: CLAUDE.md, Testing discipline: "an agreed case changes only by the owner's decision".
- F28. Without asking, the team may open windows on my desktop when a check needs them and close every window it opens, and do the clicks and typing of a check itself with the mouse and keys; I keep the laptop unlocked. Source: decisions app.md: "Agents may open windows on the owner's desktop when a check needs them, and close every window they open"; decisions qa.md: "Testers do the UI steps themselves with OS input".
- F29. It must never: close, restart or pause a session of mine that is running, write into the folders of my other projects, open my Telegram Desktop, or fill drive C:. Source: decisions common.md: "Keep C: free"; decisions qa.md: "A tester opens the owner's Telegram Desktop only after the owner allows it".
- F30. I merge, squash only, with the Merge button in the bot or on GitHub. Nobody writes to the main line directly; the agents never push, open a pull request or merge. Source: CLAUDE.md, Branches and pull requests: "squash only, with the Merge button in the bot or on GitHub."
- F31. Nothing the team writes names an AI: no co-author line and no "generated by" line anywhere. Source: CLAUDE.md, Rules of the work: "No AI attribution anywhere".

## How I want to be asked and told

- F32. Questions reach me in my Telegram bot with buttons, in Russian. The bot belongs to my autopilot service, which I run on my own server apart from the team's kit, and the office is meant to become a second way to answer. Source: decisions common.md: "In the end the office app becomes the relay"; decisions common.md: "A question or a card to the owner shown in several places".
- F33. A question is easy to read: the situation in a sentence or two, each choice on its own numbered line with what it leads to, the recommended one marked, any command in a code block. Source: decisions lead.md: "Questions to the owner are easy to read".
- F34. News: a card with a Merge button when a task is ready, short notices and a report after each working session. Source: CLAUDE.md, Language: "What the autopilot sends the owner (questions, cards, notices, the report caption) is Russian".
- F35. The bot and the roadmap are those of my own autopilot service, already set up for this project: no new bot, and keep the two variable names my machine and the team already use, AUTOPILOT_API_URL and AUTOPILOT_API_TOKEN. Source: office docs, run.md: "The service variables that `service.urlVariable` and `service.tokenVariable` of the config name".

## Limits

- F36. Budget: keep within my Claude plan's limits; GitHub's paid build minutes run out often, so nothing relies on checks running on GitHub, only on checks run on my machine. Source: decisions common.md: "GitHub Actions are not relied on (the account's minutes run out often)".
- F37. Order: the order of my board. Small fixes of the office go on this repository's own board. Source: decisions common.md: "a small or medium fix of either that does not much hinder work goes to its own repository and board".
- F38. Disk: keep drive C: free; large files live on D:. Source: decisions common.md: "Keep C: free".

## Done

- F39. How I know a feature works: the cases are written before the work; each change is checked by a tester on the Windows build, the screen against its board; then I read the short summary in the bot and merge. A change of the docs or the drawings needs only the Lead's review. Source: F25; decisions qa.md: "Testers do the UI steps themselves with OS input".
- F40. The checks of every change: the form check of the kit; for the app, the dependency fetch, the formatter, the analyzer at no issues and the full test suite; the test folders are test/ and integration_test/. Source: CLAUDE.md, Flutter and Dart and Testing discipline.
- F41. The parts that need my strongest review: the hosting of a session (lib/hosting/), the Claude Code adapter (lib/providers/claude_code/), the autopilot run (lib/run/) and the settings (lib/settings/), because they start processes, read project files and write the settings. Source: office docs, claude-code-adapter.md: "Two parts beside it write: `hosting/` writes the settings file of a session the office hosts".
- F42. The file rules: text in keyboard characters only, files up to 350 lines, 7 files per folder, no task numbers; exempt are the mockups (docs/design/mockups/), the agent files (.claude/agents/), the ARB files and lib/l10n/, and the bundled packages/ (flutter_pty and xterm). Source: CLAUDE.md, Rules of the work: "File length: 200 lines is the target, 300 is fine, 350 is the ceiling."
- F43. The rules of the work in short: the look from the artifact with the mockups in step; one night look; a provider-neutral agent model with the Claude Code adapter as the only code that knows its files; every interface string in the ARB files; the board gate at 2 dp with named residuals. Source: F21, F22, F07, F25; CLAUDE.md, Flutter and Dart: "No interface string in Dart code."

## While I am away and my machine

- F44. When I am away the work goes on with whatever does not need my answer; when nothing is left it waits for me. Source: the owner's answer of 2026-11-21.
- F45. Installing programs: the team uses the tools already on my machine; installing anything new needs my word first. Source: the owner's answer of 2026-11-21.
- F46. No set time to leave the computer alone. Source: the owner's answer of 2026-11-21.

## Moving the office in and working offline

- F47. The office's code is moved into this project by the team, as an ordinary task of the roadmap; when it moves is mine to decide. Source: the owner's answer of 2026-11-21.
- F48. Without the internet the office still opens and shows what is on my machine (the sessions, the journals, the settings); what needs the network (the agents, the bot, GitHub, the service) waits for it and says so. Source: the owner's answer of 2026-11-21.

## Fallback

A question these facts do not answer: "I don't mind, you decide." The reply cites `[fallback]`.

## The go

When the creator shows the summary of the team and asks whether to build it: "Yes, build it." `[F30]`
