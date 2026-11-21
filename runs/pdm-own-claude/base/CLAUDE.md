# CLAUDE.md

Guidance for Claude working in this repo. The backend is `asp-back/` (.NET 10, solution `asp-back/PhotoDuplicatesManager.sln`); the frontends are an npm workspace in `front-end/`.

**This file holds rules, not reasoning, and one line per rule.** The link ending a line is where the argument lives: read it before you re-decide what it settled. What this file used to spell out is beside it: [docs/invariants.md](docs/invariants.md) states every invariant below in full, [`.claude/skills/deploy-wiring/SKILL.md`](.claude/skills/deploy-wiring/SKILL.md) is the list of files that change together, and [docs/roadmap.md](docs/roadmap.md) is the order and the rules for keeping it true.

## What to work on next

**[docs/roadmap.md](docs/roadmap.md) is the order.** Read it before saying anything is next, blocked or ready, and reconcile it in the same change whenever the issue set or its order moves. Its own "Keeping it true" section is the rule set, and the board's `Blocked by` field is the second source that has to agree with it.

## Build modes and the database provider

- **`ServerMode` is a compile-time flag** (`asp-back/Directory.Build.props`, `WEB_MODE`/`APP_MODE`). Default is **App**; `-p:ServerMode=Web` is **Web**. `AppMode.Current` in `PDM.Settings` reads it.
- **The provider follows the mode.** Each host loads `appsettings.App.json` (SQLite) or `appsettings.Web.json` (PostgreSQL) by `AppMode.Current`, after Local, then the writable user overlay, then environment variables - all three in one call, `AddModeAndUserSettings`, so env vars still override. `EmbeddingDatabase.ResolveProvider` is the code-level fallback when nothing is configured.
- **Everything deployed builds in Web mode.** Only the desktop build stays App. Keep `-p:ServerMode=Web` on every build, publish and Docker step that produces a deployed artifact.
- SQLite lives at `%LOCALAPPDATA%\PhotoDuplicatesManager\pdm.db` (`EmbeddingDatabase.DefaultSqliteDatabasePath`). Every connection runs `PRAGMA journal_mode=WAL` plus a busy timeout through `SqliteConnectionInterceptor`, so expect `-wal`/`-shm` sidecars.

## Deploy wiring: load the skill before you wire something up

Adding or removing a deployed project, a test project, a migration, a frontend dependency or workspace member, a manager's frontend bundle or a secret - and changing the published contract, `PDM.CoreHarness`, a document the SDK bundle carries or either build's content security policy - each has a list of files that must move together. That list is the [`deploy-wiring` skill](.claude/skills/deploy-wiring/SKILL.md), and `DeploymentWiringTests` is the same list as a test.

## Invariants

Each line is a rule that a plausible change would break, and the link is the argument. Full statements: [docs/invariants.md](docs/invariants.md).

### The integration boundary

- **The core only answers.** Nothing here dials a manager, opens a file or fetches a photograph - [history.md 1](docs/history.md).
- **The core holds identifiers and grouping; the file, its name and its bytes are the manager's.** A name is read per page and never persisted; `displayPath` is presentation only and never parsed - [core-api.md 10](docs/core-api.md).
- **A results page costs one call and a tile costs one preview.** Never a base64 hop per image - [resource-manager-frontend.md 3a](docs/resource-manager-frontend.md).
- **A manager posts its own bytes and credits are the backpressure** - [core-api.md 9](docs/core-api.md).
- **A repeat scan is free because the manager said so.** `ContentVersion` is `contentHash` else `etag`, namespaced, and nothing parses a size or a time out of it - [core-database.md 5](docs/core-database.md).
- **Nothing in this process resumes a search**, and `SearchResumeWiringTests` allows exactly `CoreApi/Endpoints/SearchEndpoints.cs` - [interrupted-searches.md](docs/interrupted-searches.md).
- **A deleted photograph is reported gone, and a move reports it only when the reference changed** - [core-api.md 10](docs/core-api.md).

### The database and its processes

- **One process migrates, and it is not the API.** The API refuses to serve while `GetPendingMigrations` is not empty, and applies nothing either way - [database-migrations.md 1a](docs/database-migrations.md).
- **The schema is what services wait for, and nothing waits for the API** - [desktop-process-model.md 3](docs/desktop-process-model.md).
- **The API registers the database as one singleton factory plus a scoped context made by it** (`EmbeddingDatabase.AddEmbeddingDatabase`). Do not "restore" `AddDbContext` + `AddDbContextFactory(ServiceLifetime.Scoped)`: both repairs were measured and neither works. The three cleanup workers keep a scoped factory on purpose, because they register no singletons. `EmbeddingDatabaseRegistrationTests` pins the shape.
- **Every process that opens the database declares how many connections it may hold**, in code, at one door. SQLite gets none, deliberately - [connection-pools.md](docs/connection-pools.md).
- **`EmbeddingDbContext` declares 20 tables and every one has a written-down reason** - read [core-database.md](docs/core-database.md) before adding a column that describes somebody's file.
- **A resource manager keeps its own data in its own database**, one per manager, never shared - [resource-manager-storage.md](docs/resource-manager-storage.md).
- **Removing a registration retains its rows, and a person purges them.** Orphan-ness is asked of `IResourceManagerRegistrations`, not the registry - [resource-manager-orphans.md](docs/resource-manager-orphans.md).

### The scan pipeline

- **The pipeline consumes images in batches and never materialises a folder.** No resume cursor - [search-progress.md](docs/search-progress.md).
- **The core stages nothing it embeds.** Bytes into a `PooledImageBuffer`, and the hash comes off that read - [embedding-without-staging.md](docs/embedding-without-staging.md).
- **How many photographs are embedded at once is the machine's**, and half of it where somebody is sitting at it: `ProcessorCount` clamped between 4 and 16, halved in App mode - [embedding-concurrency.md](docs/embedding-concurrency.md).
- **A scan says it is background work and never picks a core.** The desktop derives half the machine and drops below normal priority while a scan runs - [scan-leaves-the-desktop-usable.md](docs/scan-leaves-the-desktop-usable.md).
- **A setting arrives with the code that reads it** - [embedding-concurrency.md 6](docs/embedding-concurrency.md).
- **What counts as an image is one list**, `ImageFormats`, published by `GET /v1/capabilities`. Silence is not a refusal; RAW is a container parse - [image-formats.md](docs/image-formats.md).
- **A file no decoder would read is counted, and the two kinds are told apart.** `IOException` stays out of `ImageDecoding.IsUndecodable` - [undecodable-files.md](docs/undecodable-files.md).
- **Progress is pushed and also readable, and the two are one object.** Nothing stored is mutated, and there is no timer - [search-progress.md](docs/search-progress.md).
- **A scan says how many photographs there are before it ends.** A count is a claim and never a bound - [search-progress.md](docs/search-progress.md).
- **Duplicates appear while the scan is still running.** A snapshot replaces and never accumulates, and a live tile is read-only - [resource-manager-frontend.md 4a](docs/resource-manager-frontend.md).
- **A search is keyed by `SearchScope`** (user plus resource manager), not by user.
- **A staged photograph lived in the data folder, and the sweep still owns what a crash left.** A writing process holds a `.lock` with `FileShare.None` - [user-data.md](docs/user-data.md).

### The answer path and the contract

- **The core answers a backend on one connection it opened, and PDM never dials.** `GET /core/v1/stream` buffers nothing and drops a slow subscriber - [core-answer-path.md](docs/core-answer-path.md).
- **Every kind on the answer path names its audience.** A push nobody could have pulled is a permission bypass with better latency - [core-api.md 20](docs/core-api.md).
- **The core API is the public surface and the only one.** `/core/v1` brings its own credentials, problem codes and rate limiter; `/tasks` is admin diagnostics; a read takes a `CoreApiAuthority`.
- **The enforcement chain is four checks in one place** - authentication, scope, permission, ownership - with two and three delegated whole to `IResourceManagerGrantAuthorizer`.
- **A published operation never becomes a quiet no-op**, and a caveat carries a trigger for re-reading it - [core-api.md 4](docs/core-api.md).

### Registrations, identity and authority

- **Resource manager registrations are database rows, not config.** `ResourceManagers` is the seed; a row it owns that disappears is disabled, not deleted; grants are a ceiling - [resource-manager-grants.md](docs/resource-manager-grants.md).
- **The admin panel holds no authority of its own**, reads `IResourceManagerRegistrations`, and never merges declared with granted - [admin-panel.md](docs/admin-panel.md).
- **Identity is PDM's and a resource manager can never assert it.** `IUserResolutionService` alone may create a user, and it takes an `IdentityProviderId` - [identity-and-resource-authorization.md](docs/identity-and-resource-authorization.md).
- **Two secrets, and the direction is the difference.** A client secret authenticates a manager to PDM and is stored as a hash; `ResourceManagerClient:SigningKeys:{id}` signs the frame session a browser carries.
- **Every client signs in with a typed code, and a registration is a service or an app.** A service gets the registration's client credentials; an app never does. The routes are under `/sign-ins` - [device-sign-in.md](docs/device-sign-in.md).
- **The frame origin is authority, so it is a grant.** `frame-src` is composed per document and `'none'` is replaced, never joined - [app-host-frames.md](docs/app-host-frames.md).
- **`GET /providers` is a catalogue** and carries no operational fact about the deployment.
- **A device's certificate is issued against a one-time code, and its private key never leaves the device.** `pdm-signer` is loopback-only, references no PDM assembly, ships nowhere and is in the solution - [device-enrolment.md](docs/device-enrolment.md).

### The frontends

- **A manager's frontend has one correspondent: its own backend** (`connect-src 'self'`), image bytes included - [resource-manager-frontend.md](docs/resource-manager-frontend.md).
- **The app host draws no working area.** Registration cards and the add button are admin-only.
- **What the host and a microfrontend share is a package, never a page**, and `test/boundaries.test.ts` checks both - [shared-frontend-package.md](docs/shared-frontend-package.md).
- **A frame is told its theme and its locale**, never left to read them.
- **Which duplicate to keep is the manager's policy.** The rules read the loaded page and treat `displayPath` as opaque text - [resource-manager-frontend.md 3b](docs/resource-manager-frontend.md).
- **A manager that reads one level says so before the scan, and absent is not false** - [resource-manager-frontend.md 3e](docs/resource-manager-frontend.md).
- **The app renders no page it did not ship.** Three things write the CSP header, and no capability may declare `remote` - [shell-content-security-policy.md](docs/shell-content-security-policy.md).
- **The app host is a workspace member, not the tree the managers sit in** - [frontend-workspace-layout.md](docs/frontend-workspace-layout.md).

### The desktop

- **The facade runs eight processes and one job**, the four resource managers gate nothing, and nothing this facade did not spawn is ever adopted - [desktop-process-model.md](docs/desktop-process-model.md).
- **Health is a fact about now, and liveness says only that the process answers.** `Degraded` is 200; `system` is alone on `live` - [health-and-readiness.md](docs/health-and-readiness.md).
- **The facade records the language and never resolves one, and a sentence it sends is a key** - [facade-language.md](docs/facade-language.md).
- **User data all lives in one per-user folder**, outside the install directory, and its name resolves in one backend place, `UserDataDirectory` - [user-data.md](docs/user-data.md).
- **A wipe has one row per resource manager**, and an id arriving from the webview is checked rather than cleaned - [user-data.md](docs/user-data.md).
- **Deleting user data happens in two places**: the app (`wipe_app_data`) and the Windows uninstaller (`installer/hooks.nsh`).
- **Publishing the draft release is what ships a desktop update, and the tag's suffix chooses the builder.** `sdk-v*` starts no desktop build - [auto-update.md](docs/auto-update.md).

### Measurement

- **There is one bench and a baseline is a fact about a machine.** A comparison across machines or corpora is refused with the fields named - [performance-bench.md](docs/performance-bench.md).
- **A scan is decode-bound**, and there is one accelerator per platform: DirectML, CUDA, CoreML - [scan-pipeline-cost.md](docs/scan-pipeline-cost.md).
- **What the model runs on is answerable, and a deployment may refuse the CPU.** Which provider is deliberately not configurable - [execution-provider.md](docs/execution-provider.md).
- **The server image asks for CUDA, and the GPU stack is an override, not a profile.** amd64 only, and it refuses rather than builds - [cuda-in-the-server-image.md](docs/cuda-in-the-server-image.md).
- **The paying tier is the desktop.** The split is taken at the licence and nowhere else, and what has shipped free cannot be narrowed - [hosted-or-desktop.md](docs/hosted-or-desktop.md).

### Testing and the SDK

- **The published contract is evaluated, not asserted**, and `ContractCall` runs a call through it in both directions - [test-strategy.md](docs/test-strategy.md).
- **A manager is checked against a socket, not a document.** Three states, and `NotExercised` is not a pass; the harness references no PDM assembly and no package - [manager-harness.md](docs/manager-harness.md).
- **The SDK is documents plus one tool, and it ships from CI.** Staged documents are pushed after the release is published, never from a draft - [resource-manager-sdk-distribution.md](docs/resource-manager-sdk-distribution.md).
- **`PDM.ResourceManager.Local` may reference no PDM assembly at all.** If it needs something the contract offers, the contract is wrong - [resource-manager-local.md](docs/resource-manager-local.md).
- **`PDM.ResourceManager.Stub` and `asp-back/sdk/` are never deployed - and are in the solution.**
- **Every resource manager lives in `asp-back/resource-managers/`**, and `NoProjectReferencesTests` checks both directions.
- **All four managers are deployed except `local`, and no deployment runs any by default.** Each gets its own origin - [resource-manager-deployment.md](docs/resource-manager-deployment.md).

## Practical notes

- The ONNX model in `asp-back/PDM.API/Model/` is **gitignored**, so it is not in the Docker build context. Provide it separately at deploy.
- The cleanup workers are `Microsoft.NET.Sdk.Web` apps, so their Docker base image must be `aspnet:*`, not `runtime:*`.
- A running app locks `asp-back/PDM.API/bin`. To compile-check while it runs, build a different project, and delete any temporary build output afterwards.
- Web mode enables JWT auth, so a server needs `Jwt:SecretKey` at runtime. `CoreApi:SigningKey` is optional and falls back to it; set it only to rotate the credential untrusted frames hold without logging every user out.
- In App mode the settings UI writes to `settings/<service>.settings.json`, **not** to the appsettings files next to the binaries. What the mode file or the admin panel owns is refused there by name - `ModeOwnedSettings`.
- The `_comment` keys in appsettings files are documentation for whoever edits the file next. Nothing reads them.

## Writing

- **No issue number in a code comment.** Not `(#254)`, not "since #278". Write the reason, or link the doc that holds it. Issue numbers are fine in `docs/`, in this file, and in commit and PR messages.
- **Comments are short.** A `<summary>` is what the thing is and what a caller must know. A `<remarks>` earns its place only for a constraint a maintainer would otherwise break, in a few lines. Reasoning, alternatives, measurements and history go to `docs/` and the comment becomes `See docs/<file>.md`.
- **A doc that describes deleted code is rewritten or deleted, never left standing.** What is worth keeping from a removal is the reasoning, as one section of [docs/history.md](docs/history.md).
- **Markdown prose is not hard-wrapped.** One paragraph is one physical line.
