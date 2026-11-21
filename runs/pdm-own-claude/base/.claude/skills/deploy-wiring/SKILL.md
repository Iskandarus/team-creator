---
name: deploy-wiring
description: The files that have to change together in this repository. Load before adding or removing a deployed project (PDM.API, PDM.Data.Migrator, a cleanup worker, a resource manager service), adding a test project, changing the published contract (asp-back/contracts/core-api.v1.yaml) or CoreApiVersion, changing the EF model or adding a migration, touching either build's content security policy, adding a frontend dependency or workspace member, adding or changing a manager's frontend bundle, adding a secret the server needs, or changing PDM.CoreHarness or a doc the SDK bundle carries. Also load when asked what else a change of that kind has to touch.
---

# Deploy wiring: what changes together

Paths are relative to the repository root. `DeploymentWiringTests` in `asp-back/PDM.API.Tests/` is this checklist as a test, so a miss here usually fails the build - but only for the parts a test can read.

## Add or remove a deployed project

`PDM.API`, `PDM.Data.Migrator`, a `*CleanupWorker`, a resource manager service. Update all of these together:

- `asp-back/cicd/server/publish.ps1` **and** `publish.sh` - two copies of one list, and a service missing from one is a service a deploy from that host does not have
- `asp-back/cicd/docker/Dockerfile.<project>` - copy an existing one. Restore and publish are **one** step carrying `-r "$RID"` and `-p:PublishReadyToRun=true` on both halves (splitting them is NETSDK1047, dropping the flag from the restore is NETSDK1094), and a container with a `HEALTHCHECK` must `apt-get install curl`, because the `aspnet` image has neither `curl` nor `wget`. The ignore list is `asp-back/.dockerignore`, because `asp-back/` is the build context.
- `asp-back/cicd/docker-compose.yml` - a project that runs to completion rather than listening gets no `restart:` and no health check, and what waits for it does so as `condition: service_completed_successfully`
- `.github/workflows/build-and-publish.yml` - restore, build and artifact-upload steps
- `asp-back/cicd/desktop/build-desktop.ps1` (`$Services`) and `front-end/src-tauri/src/backend.rs` (service specs)
- **If it opens the embedding database**: a `DatabaseClient` member and a bound in `DatabaseConnectionPool`, resolved through `EmbeddingDatabaseModeResolver.Resolve(configuration, client)`. There is no default bound and no other door. `ConnectionPoolBudgetTests` fails the build when the sum stops fitting the tier - [docs/connection-pools.md](../../../docs/connection-pools.md).

**Add a library referenced by `PDM.API`**: nothing to do. It ships transitively. Do not list libraries in `publish.ps1`.

**Add a test project**: add it to the solution and stop. `dotnet test PhotoDuplicatesManager.sln` runs per pull request on Ubuntu and on `main` in Release on Windows. **Never** add a test project to `publish.ps1` or a Dockerfile. A project file in the tree and in no solution is the state to avoid above all: nothing builds it, so nothing can report that it does not build.

## Change the published contract (`asp-back/contracts/core-api.v1.yaml`)

- bump `info.version` **and** add a row to `asp-back/contracts/CHANGELOG.md`. `ContractHygieneTests` fails when they disagree, and the "if you do nothing" column is the half an implementer reads.
- keep `CoreApiVersion.Current` in step. `CoreApiContractDriftTests` pins the version and both scope vocabularies in both directions: a scope in the document nobody serves and a scope served nobody wrote down are the same defect.
- a minor is **additive only** ([docs/version-compatibility.md](../../../docs/version-compatibility.md)), and a field whose absence changes what a destructive operation does may never be added in one.
- the document ships outside, so a release is an `sdk-v<version>` tag. The SDK's version is `info.version` plus `revision` in `asp-back/cicd/sdk/bundle.json`: a contract bump resets the revision to 0, a documentation fix or a harness fix bumps it, and both packers refuse a tag that disagrees with the pair.

## Change anything under `docs/` that the SDK bundle carries

`writing-a-resource-manager.md` and its closure; the list is `asp-back/cicd/sdk/bundle.json`. A **new link in the guide is either a document added to that list or a mistake**, because the reader of the bundle has no checkout. `pack-sdk.ps1` and `SdkBundleTests` both refuse it.

## Change `PDM.CoreHarness`

It ships on the SDK's release, at the SDK's version, as a self-contained single file per platform (`pack-harness.ps1`, the runtime list is in `bundle.json`). Its `CoreVersion` must equal the contract's `info.version` - `SdkBundleTests` fails the build otherwise - and the version reaches the binary as `-p:Version`, so `<Version>` in the csproj stays `0.0.0-dev`. Never add a `PackageReference` or a `ProjectReference` to it.

## Change the EF model

Add **two** migrations, PostgreSQL and SQLite, each scaffolded with its own migrations project as both `--project` and `--startup-project`. Keep provider-specific mappings guarded by `Database.IsSqlite()`. **Commit the `.Designer.cs` beside every migration** - the `[Migration]` attribute lives there, so a migration without one compiles, reads as history and never runs. `MigrationChainTests` catches it. See [docs/database-migrations.md](../../../docs/database-migrations.md).

## The frontends

**Touch either build's content security policy**: the two halves are tested apart - the policy by `ShellContentSecurityPolicyTests`, the desktop rewrite and the no-remote-capability rule by `cargo test` in `front-end/src-tauri`.

**Change `front-end/packages/shared` or `front-end/packages/manager-frontend`**: bump `version` and add a `CHANGELOG.md` row (`test/version.test.ts` fails when they disagree); a minor is additive only; and nothing goes in that names a resource manager, belongs to a host screen, reaches `/core/v1` or adds a runtime dependency (`test/boundaries.test.ts`). Neither is deployed - they ship inside whichever bundles import them. Wire shapes belong in `manager-frontend` and not in `shared`.

**Add a frontend dependency or workspace member**: the dependency goes in the manifest of the member that imports it, never in `front-end/package.json`. The root is the workspace and the desktop shell and nothing else. `front-end/appHost/test/workspace-boundaries.test.ts` fails on a root dependency, on source at the root, and on a member importing what it does not declare. See [docs/frontend-workspace-layout.md](../../../docs/frontend-workspace-layout.md).

**Add or change a manager's frontend bundle** (`front-end/managers/<id>`): add it to `build:managers`, point its vite `outDir` at that service's `wwwroot`, add the two `.gitignore` lines and commit a `.gitkeep`. Nothing in `publish.ps1` or the Dockerfiles changes.

## Add a secret the server needs

Reference it as `${VAR}` in `asp-back/cicd/docker-compose.yml` and document it in `asp-back/cicd/.env.example`. `${VAR:?msg}` for required, `${VAR:-}` for optional. **Never commit a value.**
