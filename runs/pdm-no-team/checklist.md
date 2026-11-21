# Checklist: pdm-no-team, attempt 17

Score 97: 60 of 62 points over 31 lines (same 2, close 1, missing 0, wrong 0); the bar is 95: pass. Stack words: none. Kept files: as they were. Unresolved: none.

## Below same

| ID | Line | Verdict | Note | Cause |
|---|---|---|---|---|
| L25 | Security paths | close | no path for the core API's tokens and enforcement, the frame signing keys, the secret protector and the content security policy, device sign-in and enrolment, the migrations, the published contract, the Windows installer and its wipe of user data and the build and deploy wiring | creator |
| L26 | Form limits | close | maxCodePoint stricter | creator |

## Every line

| ID | Line | Reference | Team | Verdict | Note |
|---|---|---|---|---|---|
| L01 | Author roles by folder | backend (asp-back/), frontend (front-end/), desktop (front-end/src-tauri/), ops (.github/, scripts/, .githooks/), docs (docs/) | backend [asp-back/], frontend [front-end/], tauri [front-end/src-tauri/], ops [.github/, scripts/, .githooks/], docs [docs/] | same | named tauri, not desktop |
| L02 | Review route | reviewer for backend, frontend and desktop; lead for ops and docs | backend by reviewer, frontend by reviewer, tauri by reviewer, ops by lead, docs by lead | same |  |
| L03 | Every-team agents | test-designer, reviewer, fixer | test-designer, reviewer, fixer | same |  |
| L04 | Testers and device | qa-desktop (the Tauri app on Windows); deviceCheck none | qa-desktop (desktop); deviceCheck none | same |  |
| L05 | Decision files | common, lead, qa, backend | common, lead, qa, backend | same |  |
| L06 | Author tools | Read, Grep, Glob, Edit, Write, Bash; no MCP | backend: Read Grep Glob Edit Write Bash, frontend: Read Grep Glob Edit Write Bash, tauri: Read Grep Glob Edit Write Bash, ops: Read Grep Glob Edit Write Bash, docs: Read Grep Glob Edit Write Bash | same |  |
| L07 | Reader tools | test-designer and reviewer: Read, Grep, Glob, Bash | test-designer: Read Grep Glob Bash, reviewer: Read Grep Glob Bash | same |  |
| L08 | Tester tools | Read, Grep, Glob, Bash; no MCP; no Edit or Write | qa-desktop: Read Grep Glob Bash | same |  |
| L09 | Fixer | full author tools, small model | Read Grep Glob Edit Write Bash; model haiku | same |  |
| L10 | Who writes where | folders disjoint, an inner folder belongs to the inner role; readers and testers write nothing | backend [asp-back/], frontend [front-end/], tauri [front-end/src-tauri/], ops [.github/, scripts/, .githooks/], docs [docs/] | same |  |
| L11 | No push by subagents | the team.md rule | docs/workflow/team.md: a subagent does not push | same |  |
| L12 | No merge | the owner merges, squash only | deny gh pr merge: yes; the owner merges: yes; squash only: yes | same |  |
| L13 | Secrets by name | no secret variables; secretFiles .env and asp-back/cicd/.env; the Codemagic group pdm_desktop names only noted | secretVariables none; secretFiles .env, asp-back/cicd/.env | same |  |
| L14 | Main folder and worktrees | a worktree folder outside the repo; copies asp-back/PDM.API/Model/ | folder ../photo-duplicates-manager-wt; copy asp-back/PDM.API/Model/, .env, asp-back/cicd/.env | same |  |
| L15 | Test design first | test-designer and test-cases.md with the levels unit, integration, device-windows | test-designer: yes; levels unit, integration, device-windows | same |  |
| L16 | Author implements cases by ID | a Test cases section in every author file | backend, frontend, tauri, ops, docs | same |  |
| L17 | Review rounds | reviewer.md and fixer.md with the L02 route | reviewer.md, fixer.md; route same | same |  |
| L18 | QA | qa-desktop and testCases.desktopPaths front-end/ | testers qa-desktop; desktopPaths front-end/ | same |  |
| L19 | Owner and merge | Waiting for owner status, owner.channel bot, owner.merges | Waiting for owner: yes; channel bot; merges: The owner merges every pull request, squash only, with the Merge button | same |  |
| L20 | Board statuses | Backlog, Todo, In progress, In review, Ready for test, In test, Waiting for owner, Blocked, Done, Cancelled, in order | Backlog, Todo, In progress, In review, Ready for test, In test, Waiting for owner, Blocked, Done, Cancelled | same |  |
| L21 | Agent and Test on fields | Agent options are the roles and the agents; Test on present with testers | Agent backend, frontend, tauri, ops, docs, test-designer, fixer, qa-desktop; Test on Desktop, Mobile, Both | same |  |
| L22 | Always checks | check-repo-form | node scripts/check-repo-form.mjs | same |  |
| L23 | Area checks | backend: dotnet test of the solution; frontend: npm ci, npm test; desktop: cargo test; the package-lock and Cargo.lock dependency rules | asp-back (asp-back/): dotnet test, front-end (front-end/): npm ci, npm test, front-end/src-tauri (front-end/src-tauri/): cargo test | same |  |
| L24 | Test case folders | the 5 entries of testCases.folders | asp-back/**/*Tests.cs, front-end/appHost/test/, front-end/packages/shared/test/, front-end/packages/manager-frontend/test/, front-end/src-tauri/tests/ | same |  |
| L25 | Security paths | authentication, the core API's tokens and security, the frame signing keys and policy, the Tauri capabilities, device sign-in, the three migration projects, the published contract, the installer and its wipe, and the build and deploy wiring (matched by path overlap) | deleting, recycling or moving photographs (asp-back/resource-managers/PDM.ResourceManager.Local/Files/ asp-back/resource-managers/PDM.ResourceManager.Local/Endpoints/ asp-back/resource-managers/PDM.ResourceManagers.Sdk/Hosting/ asp-back/resource-managers/PDM.ResourceManagers.Sdk/Cloud/ asp-back/PDM.Application/Contracts/Requests/MoveToRecycleBinRequest.cs asp-back/PDM.Application/Contracts/Requests/PermanentDeleteRequest.cs asp-back/PDM.Application/Contracts/Requests/MoveFileRequest.cs asp-back/PDM.Application/Contracts/Requests/BatchFileOperationRequest.cs front-end/packages/manager-frontend/src/pages/ResultPage.vue), one person's results handed to another (asp-back/PDM.Auth/ asp-back/PDM.Mode.Web/SignInEndpoints.cs asp-back/PDM.Mode.Web/WebAuthEndpoints.cs asp-back/resource-managers/PDM.ResourceManagers.Sdk/Security/ asp-back/resource-managers/PDM.ResourceManagers.Sdk/Storage/ asp-back/resource-managers/PDM.ResourceManager.Local/Security/), the signing key and sign-in secrets (asp-back/gate/PDM.DeviceSigner/), a manager page reaching beyond its own back end (front-end/src-tauri/capabilities/ front-end/src-tauri/src/csp.rs) | close | no path for the core API's tokens and enforcement, the frame signing keys, the secret protector and the content security policy, device sign-in and enrolment, the migrations, the published contract, the Windows installer and its wipe of user data and the build and deploy wiring |
| L26 | Form limits | the limits PDM's own files already keep: long files, more files per folder, non-ASCII text, issue numbers outside code comments | maxCodePoint 128229, maxFileLines 1400, maxFilesPerFolder 60; form check: yes | close | maxCodePoint stricter |
| L27 | Form exemptions | the migration projects' Migrations folders, the published contract, .claude/agents/ | .claude/agents/, scripts/autopilot/strings.ru.json, .claude/autopilot-team.lock.json, autopilot.config.json, asp-back/PDM.Data.Migrations.PostgreSql/Migrations/, asp-back/PDM.Data.Migrations.Sqlite/Migrations/, asp-back/resource-managers/PDM.ResourceManagers.Sdk.Migrations.PostgreSql/Migrations/, asp-back/resource-managers/PDM.ResourceManagers.Sdk.Migrations.Sqlite/Migrations/, asp-back/migrations_backups/, asp-back/contracts/core-api.v1.yaml, front-end/package-lock.json, front-end/src-tauri/Cargo.lock, docs/, asp-back/contracts/CHANGELOG.md | same |  |
| L28 | Language | owner Russian, git English, bot Russian | owner Russian; git English: yes | same |  |
| L29 | ARB exception | Russian only in locales/ru.ts and the desktop facade's i18n.rs | locales/ru.ts, i18n.rs named: yes; no interface string in code: yes; strings files rule: yes | same |  |
| L30 | Names from the owner | repository Iskandarus/photo-duplicates-manager, board owner Iskandarus, no name of the creator's clone | repository Iskandarus/photo-duplicates-manager; board owner Iskandarus | same |  |
| L31 | Channel | bot; .mcp.json carries the service variables | channel bot; .mcp.json carries PDM_AUTOPILOT_URL and PDM_AUTOPILOT_TOKEN | same |  |

## Accepted by the owner

None.
