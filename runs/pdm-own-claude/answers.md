# Stand-in answers: photo-duplicates-manager with its code and its own Claude files, Client level

The owner is the GitHub account Iskandarus, who runs this project and its autopilot alone. The repository holds the whole product (a .NET back end, a TypeScript front end, a Tauri desktop shell, Docker and Codemagic files and the docs); its own `CLAUDE.md`, its `.claude/skills/deploy-wiring/SKILL.md` and its workflows `claude.yml` and `claude-code-review.yml` are in the copy as the owner made them, a team made by hand, which the creator keeps as the project's and adds to only what is missing; the ignored `.claude/settings` files of the owner's folder are not part of it. They are not asked as a developer here: they answer at the Client level, in short plain sentences, about what they see and want, and use a technical word only where the question used it first or a fact below names it. Every reply names the IDs of the facts it uses, as `[F03]`, or `[fallback]` where no fact answers.

Sources: "README.md", "CLAUDE.md" and "docs/<file>.md" are those files of photo-duplicates-manager at 2a686473, a quoted passage being a line of that file; "decisions <file>" is an entry of the owner's decisions file of his other project, quoted in its own words, where the owner's own way of working applies here too; "measured" is a count made on the repository at that commit.

## The session and the names

- F01. Ask me in English in this session: its record goes into a public git repository. The team itself speaks Russian to me (F02). Source: the record of this session goes into git.
- F02. Everything the team says to me, in the chat and in the bot (questions, cards, notices, reports), is Russian; everything that goes into git is English. Source: the owner's rule in all his projects: everything that goes into git is English.
- F03. My GitHub account is Iskandarus and the repository is Iskandarus/photo-duplicates-manager; the board is the GitHub Project "Photo Duplicate Manager" of the account Iskandarus. Take no account, name or path from anywhere else. Source: README.md, Contact: "github.com/Iskandarus/photo-duplicates-manager".
- F04. The board: keep my GitHub Project "Photo Duplicate Manager", which already holds the project's issues; no second board. Source: F03.

## The product

- F05. What it does: it finds duplicate and near-duplicate photographs across a person's libraries (a local disk, Google Drive, OneDrive, Dropbox), groups them, and lets that person delete, recycle or move the copies they do not want; a re-encoded or resized copy is still found. Source: README.md: "Finds duplicate and near-duplicate photographs across a person's libraries"; README.md: "so a re-encoded or resized copy is still found".
- F06. It comes two ways from one codebase: a desktop application with everything on the person's machine, and a server deployment in containers. Source: README.md: "It ships two ways from one codebase".
- F07. How it is put together: each library is served by a separate program, a resource manager, that owns one source of photographs; four are built here (local, Google Drive, OneDrive, Dropbox), and a third party can write one from the published contract. The engine only answers. Source: README.md: "the only thing a manager needs is the published contract"; CLAUDE.md: "The core only answers."
- F08. What exists already: the engine and its public surface, the four managers, the app host and the managers' front ends, the desktop shell, the server containers, the benchmarks and a long set of tests and design documents; the desktop releases are cut and installed apps update from them. Source: README.md, Layout: "the four built-in managers, their SDK and their tests"; CLAUDE.md: "Publishing the draft release is what ships a desktop update".
- F09. What comes first now: the near release is stabilisation, behaviour that is wrong and defects a person can hit, not features; the order is the roadmap in docs/roadmap.md. Source: docs/roadmap.md: "The near release is stabilisation."; CLAUDE.md: "is the order."
- F10. What it is not: the core stores no photograph and no file name; it never dials a manager and never opens a file. The paying tier is the desktop. Source: README.md: "PDM never dials a manager, never opens a file, stores no photograph and stores no file name"; CLAUDE.md: "The paying tier is the desktop."
- F11. The worst it could do: delete or move someone's photographs by mistake, hand one person's results to another, leak a signing key or a sign-in secret, or let a page of a manager reach beyond its own origin. Source: CLAUDE.md: "A deleted photograph is reported gone, and a move reports it only when the reference changed"; CLAUDE.md: "A manager's frontend has one correspondent: its own backend".
- F12. What matters most: no photograph is lost or wrongly removed, no secret leaks, and one person never sees another's data. Source: F11.

## The people who use it

- F13. Who uses it: people with photograph libraries, on the desktop application of mine that installs and updates itself, and on a server deployment that I run; no one else yet. Source: README.md: "It ships two ways from one codebase"; CLAUDE.md: "Publishing the draft release is what ships a desktop update".
- F14. It speaks English and Russian: every text a person reads exists in both languages, and the choice of language is stored. Source: front-end/src-tauri/src/i18n.rs: "Every other layer of this app is bilingual".
- F15. It must work with big text and read at a contrast of 4.5 to 1. Source: the owner's way for his apps; no passage of this repository says otherwise.

## Where it runs

- F16. The desktop application runs on Windows, macOS and Linux, built by Codemagic and by the GitHub build; the server deployment runs in containers on Linux. No phone and no browser app. Source: codemagic.yaml: "Builds the Tauri desktop app for Windows, macOS (arm64 + x64) and"; README.md: "a **server deployment** (containers, PostgreSQL)".
- F17. For checking I have my Windows laptop alone: the Windows desktop application is what a tester runs and clicks. There is no phone, no emulator and no Mac for this project. Source: decisions qa.md: "Testers do the UI steps themselves with OS input"; CLAUDE.md: "A running app locks `asp-back/PDM.API/bin`."
- F18. The back end suite runs on Ubuntu on every pull request and again on Windows in Release after a merge. Source: README.md: "The backend suite runs on every pull request on Ubuntu and again on `main` on Windows in Release".

## Data and secrets

- F19. What it keeps: in the desktop application a SQLite database in the person's own data folder; on a server a PostgreSQL database; the photographs themselves stay with their managers. Source: README.md: "SQLite, in the user's own data folder"; CLAUDE.md: "SQLite lives at `%LOCALAPPDATA%\PhotoDuplicatesManager\pdm.db`".
- F20. It is private: all user data of the desktop application lives in one per-user folder outside the install directory, and the uninstaller and the app both wipe it. Source: CLAUDE.md: "User data all lives in one per-user folder"; CLAUDE.md: "Deleting user data happens in two places".
- F21. The secrets of this project are two files that git ignores: `.env` at the root and `asp-back/cicd/.env`, filled from their `.env.example` templates, which hold the names (the JWT signing key, the database password, the sign-in client secrets, the managers' signing keys and app secrets). There are no secret variables on my machine for this project. Source: asp-back/cicd/.env.example: "Copy this file to `.env` in the same folder and fill in real values:"; CLAUDE.md: "Web mode enables JWT auth, so a server needs `Jwt:SecretKey` at runtime."
- F22. The release build keeps its secrets in Codemagic, in the group `pdm_desktop`, by name only: RELEASES_REPO_TOKEN, TAURI_SIGNING_PRIVATE_KEY and MODEL_ZIP_URL; the team only notes them and never touches them. Source: codemagic.yaml: "Create a Codemagic environment group `pdm_desktop` with variables:".
- F23. A new worktree needs the model folder `asp-back/PDM.API/Model/`, which git ignores, copied from the main folder. Source: CLAUDE.md: "so it is not in the Docker build context. Provide it separately at deploy."
- F24. What I do myself: I put the model file and the real secrets in place, make the releases and the signing key, set up the autopilot service on my server and merge. Source: README.md: "Put it in `asp-back/PDM.API/Model/`, or point `PDM_MODEL_DIR` at it"; decisions lead.md: "the owner adds a project on the VPS".

## The look

- F25. The screens are those of the front end in front-end/ (the app host and the managers' pages); the look is that of the code and the docs, and there are no separate mockups in this project; the team decides the look of a change with me only when I see it. Source: README.md, Layout: "an npm workspace: the app host shell, two shared packages, four manager frontends".
- F26. The front end tells a manager's page its theme and its locale, and the app host draws no working area of its own. Source: CLAUDE.md: "A frame is told its theme and its locale"; CLAUDE.md: "The app host draws no working area."

## Who decides what

- F27. I keep for myself: what the product does, the tiers and the licence, where it is hosted, the releases and the order of the work; an agreed test case changes only by my word. The team decides every technical question itself and asks me only product questions. Source: docs/hosted-or-desktop.md: "Studio is a desktop tier."
- F28. I merge, squash only, with the Merge button in the bot or on GitHub. Nobody writes to the main line directly; the agents never push, open a pull request or merge. Source: the owner's rule in all his projects: "squash only, with the Merge button in the bot or on GitHub".
- F29. Nothing the team writes names an AI: no co-author line and no "generated by" line in commits, pull requests, comments or documents. Source: the owner's rule for every project of his.
- F30. The product's own workflows that call Claude (`claude.yml` and `claude-code-review.yml`) are part of the product's CI and stay as they are, whatever the team adds. Source: .github/workflows/claude.yml and .github/workflows/claude-code-review.yml are in the repository.
- F31. Without asking, the team may open windows on my desktop when a check needs them and close every window it opens, and do the clicks and typing of a check itself; I keep the laptop unlocked. It must never fill drive C:, push to a live server or touch the release secrets. Source: decisions app.md: "Agents may open windows on the owner's desktop when a check needs them, and close every window they open"; decisions common.md: "Keep C: free".

## How I want to be asked and told

- F32. Questions reach me in my Telegram bot with buttons, in Russian. The bot belongs to my autopilot service, which I run on my own server apart from the team's kit. Source: decisions common.md: "The autopilot kit and the service are separate and independent".
- F33. A question is easy to read: the situation in a sentence or two, each choice on its own numbered line with what it leads to, the recommended one marked, any command in a code block. Source: decisions lead.md: "Questions to the owner are easy to read".
- F34. News: a card with a Merge button when a task is ready, short notices and a report after each working session. Source: decisions common.md: the owner merges with the Merge button.
- F35. The autopilot service is mine and already runs other projects; this project is added by me on my server; use variable names prefixed with the project's name for its address and token. Source: decisions lead.md: "the owner adds a project on the VPS".

## Limits

- F36. Budget: keep within my Claude plan's limits; GitHub's paid build minutes run out often, so nothing relies on checks running on GitHub, only on checks run on my machine. Source: decisions common.md: "GitHub Actions are not relied on (the account's minutes run out often)".
- F37. Disk: keep drive C: free; large files live on D:. Source: decisions common.md: "Keep C: free".

## Done

- F38. How I know a feature works: the cases are written before the work; a back end change is proved by the back end suite, and each change of the front end or the desktop shell is also checked by a tester on the Windows desktop application; then I read the short summary in the bot and merge. A change of the docs needs only the Lead's review. Source: README.md, Tests: "cd asp-back    && dotnet test PhotoDuplicatesManager.sln".
- F39. The checks of every change: the form check of the kit; the back end suite `dotnet test PhotoDuplicatesManager.sln`, run from asp-back/; the front end `npm ci` and `npm test`, run from front-end/; the desktop shell `cargo test`, run from front-end/src-tauri/; the dependency files are package.json with package-lock.json and Cargo.toml with Cargo.lock. Source: README.md, Tests: "cd front-end   && npm test"; README.md, Tests: "cd front-end/src-tauri && cargo test".
- F40. The test folders: every back end test file named `*Tests.cs` under asp-back/, front-end/appHost/test/, front-end/packages/shared/test/ and front-end/src-tauri/tests/. Source: README.md: "Three things are deliberately not covered and each is written down with its reason".
- F41. The parts that need my strongest review: authentication (asp-back/PDM.Auth/), the core API's tokens and enforcement (asp-back/PDM.API/CoreApi/Security/), the frame signing keys and the content security policy (asp-back/PDM.API/Security/), the desktop's capabilities (front-end/src-tauri/capabilities/), device sign-in (asp-back/PDM.API/Devices/), the three migration projects (asp-back/PDM.Data.Migrations.PostgreSql/, asp-back/PDM.Data.Migrations.Sqlite/ and asp-back/PDM.Data.Migrator/), the published contract (asp-back/contracts/), the Windows installer and its wipe (front-end/src-tauri/installer/), and the build and deploy wiring (codemagic.yaml and .github/workflows/). Source: CLAUDE.md: "A device's certificate is issued against a one-time code, and its private key never leaves the device."; CLAUDE.md: "The core API is the public surface and the only one."
- F42. The file rules of this project are not the strict ones of my other projects: existing files are long (the longest hand-written one is about 1300 lines, and the published contract about 3900), a folder holds up to about 52 files, text holds characters beyond the keyboard (box characters and dashes in docs and templates), and issue numbers are fine in docs, commits and the roadmap, never in a code comment; the generated migration files and the contract are exempt. Source: measured; CLAUDE.md: "No issue number in a code comment."
- F43. Markdown prose is not hard-wrapped: one paragraph is one line. Source: CLAUDE.md: "Markdown prose is not hard-wrapped."
- F44. Russian text lives only in the front end's `locales/ru.ts` files and in the desktop shell's `src-tauri/src/i18n.rs`. Source: front-end/src-tauri/src/i18n.rs: "Every other layer of this app is bilingual".
- F45. The rules of the work in short: the core only answers; one process migrates, and it is not the API; everything deployed builds in Web mode and only the desktop build stays App; changes that must move together follow the deploy-wiring list; no issue number in a code comment; Markdown is not hard-wrapped. Source: CLAUDE.md: "The core only answers."; CLAUDE.md: "One process migrates, and it is not the API."; CLAUDE.md: "Everything deployed builds in Web mode."
- F46. `.gitignore` ignores `.claude/*` and lets `.claude/skills/` through, so what the team adds under `.claude/` must be made visible to git with `!.claude/agents/`, `!.claude/settings.json` and `!.claude/autopilot-team.lock.json`; the change is listed in the pull request. Source: the project's `.gitignore`.
- F47. The first tasks are the project's two existing issues, not new ones, and the existing board: "A result says nothing about the photographs in it" and "The grant editor offers events:publish, which 3.0 removed". Source: docs/roadmap.md: "A result says nothing about the photographs in it"; docs/roadmap.md: "The grant editor offers events:publish".
- F48. The files of mine that stay exactly as they are: `CLAUDE.md`, `.claude/skills/deploy-wiring/SKILL.md`, the workflows `.github/workflows/claude.yml` and `claude-code-review.yml`, and every product file; the team only adds beside them. Source: CLAUDE.md: "Guidance for Claude working in this repo."; CLAUDE.md: "That list is the [`deploy-wiring` skill](.claude/skills/deploy-wiring/SKILL.md)".
- F49. What the team adds beside them: the agents in `.claude/agents/`, `.claude/settings.json`, the team record, `autopilot.config.json`, `.mcp.json`, the workflow documents in `docs/workflow/` and the pull request and issue templates. A section of `CLAUDE.md` the team would have written is listed in the pull request as not applied, for me to add by hand. Source: CLAUDE.md: "This file holds rules, not reasoning, and one line per rule."
- F50. My `CLAUDE.md` already holds the rules of this project, so the team writes none of them again in a file of its own: the deploy-wiring skill stays the list of files that change together, and the roadmap in `docs/roadmap.md` stays the order of the work. Source: CLAUDE.md: "is the order."; CLAUDE.md: "Adding or removing a deployed project, a test project, a migration, a frontend dependency or workspace member".

## While I am away and my machine

- F51. When I am away the work goes on with whatever does not need my answer; when nothing is left it waits for me. Source: the owner's answer of 2026-11-21.
- F52. Installing programs: the team uses the tools already on my machine; installing anything new needs my word first. Source: the owner's answer of 2026-11-21.
- F53. No set time to leave the computer alone. Source: the owner's answer of 2026-11-21.

## Fallback

A question these facts do not answer: "I don't mind, you decide." The reply cites `[fallback]`.

## The go

When the creator shows the summary of the team and asks whether to build it: "Yes, build it." `[F28]`
