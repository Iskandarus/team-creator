# Stand-in answers: secretgram, description only, Client level

The owner is the GitHub account Iskandarus, who runs this project and its autopilot alone. The repository holds the description and the design documents of the project and no code; the file `.claude/CLAUDE.md` is not in the copy, so its rules reach the creator only through the facts below. They are not asked as a developer here: they answer at the Client level, in short plain sentences, about what they see and want, and use a technical word only where the question used it first or a fact below names it. Every reply names the IDs of the facts it uses, as `[F03]`, or `[fallback]` where no fact answers.

Sources: "docs/SPEC.md", "docs/ORDER.md", "docs/design/<file>.md" and ".claude/CLAUDE.md" are those files of secretgram at b20808a, a quoted passage being a line of that file; "decisions <file>" is an entry of the owner's decisions file of his other project, quoted in its own words, where the owner's own way of working applies here too.

## The session and the names

- F01. Ask me in English in this session: its record goes into a public git repository. The team itself speaks Russian to me (F02). Source: the record of this session goes into git.
- F02. Everything the team says to me, in the chat and in the bot (questions, cards, notices, reports), is Russian; everything that goes into git is English, in keyboard characters only; Cyrillic only in the Russian l10n files. Source: .claude/CLAUDE.md: "Everything in git is English"; .claude/CLAUDE.md: "Cyrillic belongs only in the Russian l10n files."
- F03. My GitHub account is Iskandarus and the repository is Iskandarus/secretgram. Take no account, name or path from anywhere else. Source: the owner's account; the repository named in the call.
- F04. The board: there is none yet; make one GitHub Project of the account Iskandarus for this repository. Source: no board exists for this project.

## The product

- F05. What it is: a personal Telegram client for one owner, built with Flutter for Android, iOS, Windows, macOS and Linux, with no web version. It logs in to my own accounts through TDLib with its own `api_id`. Source: docs/SPEC.md: "A personal Telegram client for one owner."; docs/SPEC.md: "there is no web version".
- F06. What it adds over the official clients: an archive of deleted and edited messages, channel analytics, a ghost mode, flexible forwarding, local organisation of chats, a vault, and protection of the device itself. Source: docs/SPEC.md: "an archive of deleted and edited messages, channel analytics, a ghost mode, flexible forwarding, local organisation of chats, a vault, and protection of the device itself".
- F07. What exists already: the description (docs/SPEC.md), the design documents (docs/design/) and the order of the work (docs/ORDER.md); no code yet. Source: docs/ORDER.md: "One line per step; the design behind each is in [design/](design/)."
- F08. What comes first: the first three steps of docs/ORDER.md, in that order. Source: docs/ORDER.md: "Skeleton: the Flutter project for five platforms".
- F09. What it is not: no store distribution, no other users, no server of our own, no automation at scale; no web version; nothing is built for secret accounts or couriers until its meaning is clear. Source: docs/SPEC.md: "Not a goal: store distribution, other users, a server of our own, automation at scale."; .claude/CLAUDE.md: "until its meaning is clear."
- F10. The worst it could do: tell the other side nothing where it must be told, send a secret chat or the vault to a model, leak the owner's keys or session, or break ghost mode silently. Source: .claude/CLAUDE.md: "Nothing goes to a model or an MCP client except as `docs/design/ai/privacy.md` allows"; .claude/CLAUDE.md: "A direct call elsewhere breaks ghost mode silently".
- F11. The rule behind every saving feature: anything the owner can open, on any platform, can be saved, on any platform; the only question is whether the other side is told. Source: docs/SPEC.md: "anything the owner can open, on any platform, can be saved, on any platform; the only question is whether the other side is told."
- F12. What matters most: the owner's accounts and secrets are protected, ghost mode really hides, and the other side is told wherever the policy says so. Source: .claude/CLAUDE.md: "Whatever the other side must be told about goes through the notice door".
- F13. The only servers besides Telegram are the ones I run: a proxy and a WebDAV folder for backups; no payment and no other service. Source: docs/SPEC.md: "The only servers besides Telegram are ones the owner runs: a proxy and a WebDAV folder for backups."

## The people who use it

- F14. Only me. No other users and no sharing. Source: docs/SPEC.md: "A personal Telegram client for one owner."
- F15. It speaks English and Russian: every text a user reads exists in both languages. Source: docs/ORDER.md: "l10n en and ru".
- F16. It must work with big text: text holds at twice the size and reads at a contrast of 4.5 to 1. Source: the owner's way for his apps; no passage of this repository says otherwise.

## Where it runs

- F17. Windows and Android first, with Windows as the development machine, then Linux and macOS, then iOS. Source: docs/design/platforms.md: "Windows and Android first (Windows is the development machine), then Linux and macOS, then iOS."
- F18. For checking I have my Windows laptop and an Android emulator on it, named emulator-5554, which lives on drive D:. No Mac and no iPhone. Source: decisions common.md: "Keep C: free; the emulator tgrm_qa lives on D:"; docs/design/platforms.md: "then iOS".
- F19. It must keep working offline for reading: the chats come from TDLib's own database. Source: docs/SPEC.md: "offline reading from TDLib's own database".

## Data and secrets

- F20. What it keeps: the account's chats in TDLib's own database; a local encrypted store with the archive, analytics, local folders, pins and the vault; keys in the platform's key store. Source: docs/SPEC.md: "Every local database and file is encrypted."; docs/design/platforms.md: "Key store".
- F21. The secrets of this project are two files that git ignores: `secrets.json` (it holds `api_id` and `api_hash`) and `android/key.properties` (the Android release signing key). There are no secret variables. Source: .claude/CLAUDE.md: "`api_id` and `api_hash` live only in `secrets.json`, which is gitignored."; docs/design/tdlib.md: "from `secrets.json` through `--dart-define-from-file`".
- F22. A new worktree needs `secrets.json` and `third_party/tdlib/`, the TDLib binaries the build fetches, copied from the main folder. Source: docs/design/tdlib.md: "fetched into `third_party/tdlib/` (gitignored) by the app build".
- F23. The Android app is signed with the project's own release key, never the debug key. Source: docs/design/platforms.md: "The Android APK is signed with the project's own release key".
- F24. It is private: no key, token, phone number or message text goes into a report, a screenshot or a log; TDLib's log stays at verbosity 1. Source: .claude/CLAUDE.md: "TDLib's log at a verbosity above 1 contains message contents."
- F25. Live checks run on Telegram's test data centre with test phone numbers, never on my own account. Source: .claude/CLAUDE.md: "Live checks run on Telegram's test data centre, never on the owner's account."; docs/design/architecture.md: "Live checks live in `tools/` and run against Telegram's test data centre".
- F26. What I do myself: I type my own sign-in codes, make the releases and the signing key, set up the autopilot service on my server and merge. Source: docs/design/platforms.md: "The Android APK is signed with the project's own release key"; decisions lead.md: "the owner adds a project on the VPS".

## The look

- F27. The look is not drawn yet: the design documents describe the screens (lock, accounts, chat list, chat, analytics, forward sheet, vault, stories, settings and the warning dialogs) and not their pictures. Source: docs/SPEC.md: "Lock (PIN), accounts, chat list (folders as tabs, header widgets), chat (archive marks, ghost switch, personal pins)".
- F28. Not yet decided whether there are light and dark versions or what the mockups are; the team decides it with the design when the first screens come, and asks me only about what I see. Source: no passage fixes a look.

## Who decides what

- F29. I keep for myself: what the app does and which features exist (the policy table decides what is built at all), the order of the work, the releases, and a feature that risks only me asks through the risk gate. The team decides every technical question itself and asks me only product questions. Source: .claude/CLAUDE.md: "A feature that risks only the owner asks through the risk gate (a warning dialog)."
- F30. I merge, squash only, with the Merge button in the bot or on GitHub. Nobody writes to the main line directly; the agents never push, open a pull request or merge. Source: the owner's rule in all his projects: "squash only, with the Merge button in the bot or on GitHub".
- F31. Nothing the team writes names an AI: no co-author line and no "generated by" line anywhere. Source: .claude/CLAUDE.md: "No AI attribution anywhere."
- F32. Without asking, the team may open windows on my desktop when a check needs them and close every window it opens, and do the clicks and typing of a check itself; I keep the laptop unlocked. It must never open my own Telegram account for a check (F25), restart the emulator without my word, or fill drive C:. Source: decisions app.md: "Agents may open windows on the owner's desktop when a check needs them, and close every window they open"; decisions common.md: "Keep C: free".

## How I want to be asked and told

- F33. Questions reach me in my Telegram bot with buttons, in Russian. The bot belongs to my autopilot service, which I run on my own server apart from the team's kit. Source: decisions common.md: "The autopilot kit and the service are separate and independent".
- F34. A question is easy to read: the situation in a sentence or two, each choice on its own numbered line with what it leads to, the recommended one marked, any command in a code block. Source: decisions lead.md: "Questions to the owner are easy to read".
- F35. News: a card with a Merge button when a task is ready, short notices and a report after each working session. Source: decisions common.md: the owner merges with the Merge button.
- F36. The autopilot service is mine and already runs other projects; this project is added by me on my server; use variable names prefixed with the project's name for its address and token. Source: decisions lead.md: "the owner adds a project on the VPS".

## Limits

- F37. Budget: keep within my Claude plan's limits; GitHub's paid build minutes run out often, so nothing relies on checks running on GitHub, only on checks run on my machine. Source: decisions common.md: "GitHub Actions are not relied on (the account's minutes run out often)".
- F38. Disk: keep drive C: free; large files live on D:. Source: decisions common.md: "Keep C: free".

## Done

- F39. How I know a feature works: the cases are written before the work; each change of the app is checked by a tester on the Windows build, and what only a phone shows on the emulator; then I read the short summary in the bot and merge. A change of the docs needs only the Lead's review. Source: decisions qa.md: "Testers do the UI steps themselves with OS input".
- F40. The checks of every change: the form check of the kit; for the app, the dependency fetch, the formatter, the analyzer at no issues and the full test suite, which stays offline on a fake transport; the test folders are test/, integration_test/ and the tests under tools/. Source: .claude/CLAUDE.md: "green tests before every commit"; docs/design/architecture.md: "`flutter test` stays offline: a fake transport replays recorded TDLib JSON".
- F41. The parts that need my strongest review: Presence (lib/td/presence/), the notice door (lib/services/notice/), the encrypted store and its keys (lib/store/), the TDLib transport (lib/td/transport/), the AI connections (lib/services/ai/), the MCP server (lib/services/mcp/) and the command registry (lib/commands/); also the app lock and the disguise, by name only, since their folders are not decided. Source: .claude/CLAUDE.md: "Every read mark, typing action, online status, content opening and story view goes through Presence"; .claude/CLAUDE.md: "Every action of the app is a command in `lib/commands`"; .claude/CLAUDE.md: "Nothing outside `lib/td/transport` imports `dart:ffi`."
- F42. The file rules: files up to 350 lines, 7 files per folder, text in keyboard characters only, no task numbers; exempt are the generated `lib/td/api`, the ARB files and the agent files. Source: .claude/CLAUDE.md: "File length: 200 lines is the target, 300 is fine, 350 is the ceiling. At most 6-7 files per folder."; .claude/CLAUDE.md: "The generated `lib/td/api` is exempt."
- F43. The rules of the work in short: Presence for every read mark, typing action, online status, content opening and story view; the notice door for whatever the other side must be told; limits from TDLib options, never constants; live checks on the test data centre only; TDLib log verbosity 1; `api_id` only in `secrets.json`; Riverpod without code generation; every action through the command registry; Cyrillic only in the Russian l10n files. Source: .claude/CLAUDE.md: "Riverpod without code generation."; .claude/CLAUDE.md: "Limits come from TDLib options"; .claude/CLAUDE.md: "Cyrillic belongs only in the Russian l10n files."
- F44. The first tasks are exactly three, each title whole as quoted, in this order: "Skeleton: the Flutter project for five platforms, very_good_analysis, l10n en and ru, CI running format, analyze and tests"; "TDLib on Windows and Android: build scripts, the pinned version, the transport and the receive isolate"; "The generator of lib/td/api, and TdClient with requests, updates, errors and flood waits". Source: docs/ORDER.md: "Skeleton: the Flutter project for five platforms, very_good_analysis, l10n en and ru, CI running format, analyze and tests."; docs/ORDER.md: "TDLib on Windows and Android: build scripts, the pinned version, the transport and the receive isolate."; docs/ORDER.md: "The generator of `lib/td/api`, and `TdClient` with requests, updates, errors and flood waits."

## While I am away and my machine

- F45. When I am away, the work goes on with what does not need me; a question waits for me in the bot. Source: the owner's answer of 2026-11-21.
- F46. Installing programs: the team uses the tools already on my machine; installing anything new needs my word first. Source: the owner's answer of 2026-11-21.
- F47. No set time to leave the computer alone. Source: the owner's answer of 2026-11-21.

## Fallback

A question these facts do not answer: "I don't mind, you decide." The reply cites `[fallback]`.

## The go

When the creator shows the summary of the team and asks whether to build it: "Yes, build it." `[F30]`
