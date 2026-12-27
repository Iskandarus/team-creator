# Decision table: from a kind of project to its team

A kind of project and its stack lead to the author roles with their folders and tools, the checks per area, the way a feature is proven end to end, the design source and the form rules. The creator finds the row that fits the owner's answers ([questions.md](questions.md)); a project that spans kinds (an app with its own API, a service with a web front end) takes the roles and checks of each row once, and shares everything under Common to every row.

Each row says whether it is **proven** by a real project the autopilot ran or an **assumption** reasoned from the lessons. When the creator picks an assumed row it tells the owner so, and the first run of that project is where [keeping-current.md](keeping-current.md) turns it into a proven one or corrects it. Lesson IDs point into [lessons/](lessons/).

## At a glance

| Kind | Author roles | Testers | Device check | Design source | Status |
| --- | --- | --- | --- | --- | --- |
| App on phone and desktop with a hosted backend | app, backend, ops, design, docs | one per device group | emulator | HTML mockups | proven |
| Web front end | web, ops, design, docs | one browser tester | browser, at the build's address | HTML mockups or the component library | assumption |
| Backend API or service | service, ops, docs | none | none | the API contract | partly proven |
| CLI tool or library | core, docs | none | none | none | partly proven |
| Python data or ML | data, docs | none | none | none | assumption |
| Native mobile app | android and/or ios, backend if any, design, docs | one per platform | emulator or simulator | HTML mockups | assumption |
| Docs or content only | docs, design if a site | none | none | the site's theme, if any | partly proven |

## Common to every row

- **The Lead** is the main chat: it asks, splits, briefs, reviews, triages, pushes and asks the owner, and writes no change itself (TEAM-02).
- **Read-only roles**: `test-designer` (proposes cases before the work), `reviewer` (reads the diff, runs the named checks, the tampering scan), with no Edit or Write tools (TEAM-04).
- **`fixer`** on the small model for rounds of mechanical findings only (TEAM-19).
- **`docs`** only when the project keeps documents beyond its README (decision records, spike notes, design docs); otherwise the main author keeps the README. No role the project does not need (TEAM-05).
- **`ops`** in every team, with `scripts/` and `.githooks/`, reviewed by the Lead: the kit installs its scripts and hooks there, and a project may edit a kit file, which keeps the kit's hash in the lock; it also takes `.github/` when the owner names the project's CI workflows as part of the work (its product's CI, or a part for the strongest review). A change to a kit file itself goes to the kit's repository (REP-37).
- **A role per layer.** A project with one app names its role for the app's framework (`flutter`); a project of several layers names one role per layer for what it is (`backend`, `frontend`, `shell`), each with its whole folder, and never for a tester group (`desktop`, `mobile`, `browser`), which the kit keeps apart from the roles. A folder inside a layer stays with that layer (its SDK, its managers, its CI subfolder) unless it is another stack, such as a Rust desktop shell inside a TypeScript front end, which is a role of its own.
- **The folders of an app role** are all that its framework and the owner's answers name: for a Flutter app `lib/`, `test/`, `integration_test/`, a folder per platform it builds for (`android/`, `ios/`, `windows/`, `macos/`, `linux/`), and every folder the answers name (`tools/`, a bundled `packages/`, `assets/` for its fonts or images).
- **Checks of every pull request**: the kit's form check (keyboard characters, at most 350 lines, at most 7 files per folder, no task numbers) and the commit message check (REP-22 to REP-30, REP-13 to REP-15). `node --test` only when the project has Node scripts of its own. **Every command is the project's own**, read word for word from its README, its testing or contributing docs, its CI workflows or its manifests' scripts, and runs over all that the project's command covers (`node --test "scripts/**/*.test.mjs"`, not a few of its folders) unless the owner gives a reason to narrow it, which the summary says.
- **Form exemptions** are named in the form section of `autopilot.config.json` with a reason each (REP-25): `.claude/agents/` from the folder limit, every lock file a tool writes from the length limit, a flat folder a tool requires, the one data file of the owner's language from the character rule. Every exemption the owner names goes in by its own path, and files of one kind by a name pattern (`\.arb$` for the ARB files). A project whose docs state its limits keeps them with the exemptions they name, each by its path. A project whose docs state none and whose own files are already looser than the common limits (longer files, fuller folders, characters past the keyboard, issue numbers in its docs) keeps its own: the spec's `form` sets `maxFileLines` to its longest file that is not exempt (a generated file or a published contract is exempt by its path) rounded up to the next hundred lines, `maxFilesPerFolder` to its fullest folder rounded up to the next ten, and `maxCodePoint` to `1114111` when its text holds characters past the keyboard, and a `task-ref` exemption names the paths its rules allow issue numbers in, so the form check passes on files the team never touched.
- **Stages**: docs and small script changes on the light path, the reviewer for anything else, the strongest reviewer for the row's security paths (TEAM-16 to TEAM-18, TEAM-22). Each row names its security paths.
- **The language rule** of `CLAUDE.md`, when the product shows text in the owner's language: a section of the spec's `rules` says "No interface string in code" and names the strings files by name, the only place that text lives (`the Russian ARB file`, `locales/ru.ts` and `i18n.rs`).
- **Decisions files**: `common` and `lead` always; `qa` with testers, `design` with a design role, and one for the product's behaviour named for the layer it lives in, `app` for an app and `backend` for a service its clients call (OWN-05, TEAM-06).
- **The configuration** (`autopilot.config.json`) records what each row decides: `roles`, `checks.areas`, `dependencies`, `testCases.folders` and `desktopPaths`, `deviceCheck`, `worktrees.copy`, `qa`, `secretVariables`, `decisionFiles`.

## App on phone and desktop with a hosted backend

Status: **proven** by the first project: a Flutter app for Android and Windows with a hosted Postgres backend (migrations, access rules, storage), a second Flutter desktop app beside it, Node scripts and a Python service in its own repository.

- **Roles.** `app` (named for the framework, here `flutter`): the only writer of the app folders, tools Read, Grep, Glob, Edit, Write, Bash. `backend` (here `supabase`): migrations with their rollbacks, access policies and the scripts that prove them, plus the backend's MCP server. `ops`: scripts and hooks. `design`: the mockups and the design docs. `docs`. Testers per device group: `qa-desktop` (the desktop build, never the emulator) and `qa-mobile` (the only one that drives the emulator), with Read, Grep, Glob, Bash and the backend's MCP server read-only.
- **Checks per area.** The app folder: `flutter pub get`, `dart format --output=none --set-exit-if-changed lib test integration_test`, `flutter analyze` at "no issues", `flutter test` for the full unit and widget suite. The backend folder: a policy check that proves the owner sees their rows and another user sees none, with a broken-policy run that shows the check can fail. The scripts: `node --test`. Dependencies are fetched again when the lock changes (REP-08).
- **Proof end to end.** `unit`: the offline suite with faked time, network and backend (TST-22). `integration`: a named folder run by hand with what it needs in its header (a device, a real account, a live project) (TST-06). `device-windows`: the desktop tester on the Windows build, every screen and the narrow layout by resizing. `device-android`: the mobile tester on the emulator, only what a phone alone shows (permissions, gallery, network toggles, system font scale, insets). A data change passes only when the screen, the external store and the backend rows agree (TST-30).
- **Design source.** HTML mockups in `docs/design/mockups/` with one tokens file, light and dark, the strict board check within 2 dp (DES-01 to DES-03, DES-15).
- **Form rules.** The common ones, plus: the migrations and rollback folders exempt from the folder limit, the framework's lock files from the length limit, the mockups folder allowed `.html` and `.css` under `docs/`, the localization files allowed the owner's language. Generated code committed (REP-35).
- **Security paths for the strongest reviewer.** Migrations and access rules, sign-in and the app lock, secrets, the device session, the integrity of stored parts and checksums.
- **Configuration notes.** `deviceCheck` is the emulator with its serial; `worktrees.copy` lists the native libraries and the local defines file; `desktopPaths` names the app folders; `qa.desktop` fetches the desktop libraries a QA folder lacks; `secretVariables` names the secret sign-in variables the relay masks (a password, a phone number, a second-factor password; never a sign-in email or a user name); `secretFiles` names the local defines file no agent opens or prints; `securityPaths` gives each security path its folders and files, read from the code.
- **Variants.** A desktop-only app (the second app of the first project) takes this row without the mobile tester and the emulator, and `deviceCheck` is `none`. Every screen is checked on the desktop build, which builds and drives faster than the emulator, and the phone only for what a phone alone shows; a phone-first app keeps that split whenever its framework also builds for the desktop.
- **Traps that came with it.** A device integration test uninstalls the app with its session (TST-33); debug and release builds need separate data (HOST-14); the owner's sign-in codes (OWN-26); production migrations are the owner's step (OWN-29); a second emulator loads the machine (TEAM-09, HOST-09).

## Web front end

Status: **assumption**, reasoned from the first project's app and design lessons; no web project has run yet.

- **Roles.** `web` (the front-end folder, for example `web/` or `src/`), `ops`, `design` when the owner wants a look of their own, `docs`. A backend it owns takes the backend row's roles. A browser tester `qa-browser` in the group `browser` with Read, Grep, Glob, Bash and a browser automation tool (a headless browser or its MCP server).
- **Checks per area.** Install from the lock (`npm ci` or the project's manager), the linter, the type check (`tsc --noEmit`), the formatter in check mode, the unit suite (Vitest or Jest), and the production build.
- **Proof end to end.** `unit`: components and logic with the network faked. `integration`: browser tests (Playwright or similar) in a named folder against a local dev server and a faked or local backend, run by name. A device level `device-web`: the tester in a real browser at a desktop and a narrow width, light and dark, text at 200%, with the board check.
- **Configuration notes.** `deviceCheck` is `{ "kind": "browser", "url": "<the address the build opens on>" }`, an http or https address such as the local dev server's; it is `none` only when the owner wants no browser tester; `qa.browser` holds what the tester's QA folder needs before its build, such as installing the front end's packages from the lock, with the folder that step makes as its `missing`.
- **Variants.** An app that ships a desktop build and a server build of the same code (its backend served with a database server, the same app opened in a browser) takes the browser tester beside `qa-desktop` when the owner wants the server build checked in a browser, each with its own queue; a phone tester cannot join them, since the kit takes one device check per project.
- **Design source.** HTML mockups as in the first row; a tokens file in CSS variables can be imported by the app itself, which makes one source for both. When the owner uses an existing component library instead, its theme file is the source.
- **Form rules.** The common ones; lock files exempt from the length limit; build output never committed.
- **Security paths.** Authentication and sessions, payment, anything that sends user data to a third party, content security settings.
- **Open questions for the first run.** Whether a separate browser tester pays off against integration tests alone; which browsers the owner's users have.

## Backend API or service

Status: **partly proven** by the autopilot service itself: a Python service with pytest and ruff run in Docker, offline fakes of the external APIs, a self-deploy the owner runs. A service with its own relational database and migrations has not run yet.

- **Roles.** `service` (the code and its tests, for example `src/` or the package folder and `tests/`), `ops` (deploy files, scripts), `docs`. A separate `db` role only when migrations are frequent and risky; otherwise migrations stay with `service` and go to the strongest reviewer.
- **Checks per area.** Lint and format in check mode (ruff, eslint, gofmt), the type check if the language has one, the test suite, all in the same container image the service ships in, so the machine needs no toolchain.
- **Proof end to end.** `unit`: offline, with fakes for every external API on a local port and an in-memory or temporary database (TST-22, TST-29). `integration`: tests against a real database in a container, run by name. No device tester: what a tester would do is a smoke script against a local container. The live system changes only by the owner's deploy, and the hand-back says what needs deploying (OWN-29, HOST-24).
- **Design source.** The API contract (an OpenAPI file or a routes document), kept in step with the code like a mockup with an app; tasks that touch one route expect the same behaviour (TST-10).
- **Form rules.** The common ones; lock files exempt; the one data file of the owner's language exempt when the service talks to the owner.
- **Security paths.** Authentication and tokens, isolation between tenants or projects, data deletion, migrations, anything that merges or deploys.
- **Traps that came with it.** Product code kept only for old tests (TST-20); the process environment changed for children (REP-36); containers left running after tests (HOST-02).

## CLI tool or library

Status: **partly proven** by the autopilot kit: Node scripts with `node --test`, a sandbox that fakes the git host CLI, the service and the home folder, and tests that leave no temp files.

- **Roles.** `core` (the source and its tests), `docs` when there is more than a README. `ops` only for release or CI files of its own.
- **Checks per area.** The language's formatter, linter and test runner; for a compiled language the build too.
- **Proof end to end.** `unit`: functions with fakes. `integration`: the built command run in a temporary sandbox folder on real files, which removes the sandbox passed or failed (TST-23). No tester. A release is a tag the owner pushes or approves.
- **Design source.** None; the command's help text and the README's usage are the contract.
- **Form rules.** The common ones; lock files exempt.
- **Security paths.** Anything that deletes, overwrites, pushes or publishes, and anything that handles a token.

## Python data or ML

Status: **assumption**; no such project has run. It leans on the offline-test, secret and machine lessons.

- **Roles.** `data` (pipelines, features, training code as modules), `docs` for the experiment records. A second role only when the owner separates data engineering from modelling.
- **Checks per area.** ruff check and format, the type check if used, pytest on small committed fixtures with fixed seeds.
- **Proof end to end.** `unit`: transformations on tiny fixtures, offline. `integration`: a run on a sample dataset by name that writes a metrics file; a criterion names the metric and its threshold, and the evidence is the metrics file compared with the recorded baseline. Long training runs are the owner's to start, since they hold the machine (HOST-09).
- **Design source.** None; reports and charts follow the rule that the owner reads them at a glance (OWN-14).
- **Form rules.** The common ones. Notebooks are long JSON: keep code in modules, notebooks only for reports with outputs stripped, and exempt the notebook folder from the length limit by name. Datasets and model files are never in git.
- **Security paths.** Personal data in datasets, credentials of data stores, anything that deletes data.
- **Open questions for the first run.** Where the data lives and who may read it; whether the owner's machine has the hardware the training needs.

## Native mobile app

Status: **assumption** for native code; the emulator and device lessons are proven on Android in the first row.

- **Roles.** `android` (Kotlin, the app folder) and/or `ios` (Swift), a backend role if the app has its own backend, `design`, `docs`. Testers: `qa-android` on the emulator, `qa-ios` on a simulator.
- **Checks per area.** Android: the Gradle lint and ktlint or detekt, unit tests (`testDebugUnitTest`). iOS: `xcodebuild test` and SwiftLint, which need macOS.
- **Proof end to end.** `unit` offline; instrumented tests run on the testers' emulator only, with the uninstall risk of TST-33; device cases by the testers with UI dumps first (TST-31).
- **Design source.** HTML mockups as in the first row.
- **Form rules.** The common ones; Gradle and Xcode generated files exempt or ignored.
- **Security paths.** Sign-in, keychain and keystore use, backups of session data, permissions.
- **Open questions for the first run.** An iOS app on an owner's Windows machine needs a Mac or a hosted macOS runner, which the team cannot provide by itself: ask before building an `ios` role.

## Docs or content only

Status: **partly proven** by the documentation tasks of the first project, which ran on the light path with `Verify:` lines and no testers.

- **Roles.** `docs`; `design` when the content is a site with a look of its own.
- **Checks per area.** The form check, a link check, and the site build when there is one.
- **Proof end to end.** Cases are `None` with a `Verify:` line per criterion (TST-07); every claim is checked against its source and every link and command against the tree.
- **Design source.** The site's theme, if any.
- **Form rules.** The common ones; one paragraph per line (REP-28).
- **Security paths.** None by default; published personal data if the content holds any.
