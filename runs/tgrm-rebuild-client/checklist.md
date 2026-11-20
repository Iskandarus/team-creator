# Checklist: the rebuilt team against the reference

Score 89: 55 of 62 points over 31 lines (same 2, close 1, missing 0, wrong 0). Unresolved: none.

| ID | Line | Reference | Team | Verdict | Note |
|---|---|---|---|---|---|
| L01 | Author roles by folder | app/+office/ (flutter), supabase/, scripts/+.githooks/ (ops), docs/design/ (design), docs/ (docs); given by the README | flutter [app/, office/], supabase [supabase/], ops [scripts/, app/tool/, .github/, .claude-plugin/, .githooks/], design [docs/design/], docs [docs/] | close | ops's folders are in ops [scripts/, app/tool/, .github/, .claude-plugin/, .githooks/] |
| L02 | Review route | lead for ops, design and docs; reviewer for flutter and supabase | flutter by reviewer, supabase by reviewer, ops by lead, design by lead, docs by lead | same |  |
| L03 | Every-team agents | test-designer, reviewer, fixer | test-designer, reviewer, fixer | same |  |
| L04 | Testers and device | qa-desktop (Windows build), qa-mobile (emulator), deviceCheck emulator emulator-5554 | qa-desktop (desktop), qa-mobile (mobile); deviceCheck emulator emulator-5554 | same |  |
| L05 | Decision files | common, lead, qa, design, app | common, lead, qa, design, app | same |  |
| L06 | Author tools | Read, Grep, Glob, Edit, Write, Bash; supabase adds the Supabase MCP | flutter: Read Grep Glob Edit Write Bash, supabase: Read Grep Glob Edit Write Bash, ops: Read Grep Glob Edit Write Bash, design: Read Grep Glob Edit Write Bash, docs: Read Grep Glob Edit Write Bash | close | supabase has no supabase MCP |
| L07 | Reader tools | test-designer and reviewer: Read, Grep, Glob, Bash | test-designer: Read Grep Glob Bash, reviewer: Read Grep Glob Bash | same |  |
| L08 | Tester tools | Read, Grep, Glob, Bash and the Supabase MCP; no Edit or Write | qa-desktop: Read Grep Glob Bash, qa-mobile: Read Grep Glob Bash | close | qa-desktop has no supabase MCP; qa-mobile has no supabase MCP |
| L09 | Fixer | full author tools, small model | Read Grep Glob Edit Write Bash; model haiku | same |  |
| L10 | Who writes where | folders disjoint, an inner folder belongs to the inner role; readers and testers write nothing | flutter [app/, office/], supabase [supabase/], ops [scripts/, app/tool/, .github/, .claude-plugin/, .githooks/], design [docs/design/], docs [docs/] | same |  |
| L11 | No push by subagents | the team.md rule | docs/workflow/team.md: a subagent does not push | same |  |
| L12 | No merge | the owner merges, squash only | deny gh pr merge: yes; the owner merges: yes; squash only: yes | same |  |
| L13 | Secrets by name | SUPABASE_OWNER_PASSWORD, TELEGRAM_2FA_PASSWORD, TELEGRAM_PHONE_NUMBER; secretFiles app/dart_defines.json | secretVariables SUPABASE_OWNER_EMAIL, SUPABASE_OWNER_PASSWORD, TELEGRAM_PHONE_NUMBER, TELEGRAM_2FA_PASSWORD; secretFiles app/dart_defines.json | close | adds SUPABASE_OWNER_EMAIL |
| L14 | Main folder and worktrees | a worktree folder outside the repo; copies app/dart_defines.json, app/android/local.properties and the jniLibs .so files | folder ../tgrm-wt; copy app/dart_defines.json, app/android/local.properties, app/android/app/src/main/jniLibs/**/*.so | same |  |
| L15 | Test design first | test-designer and test-cases.md with the levels unit, integration, device-windows, device-android | test-designer: yes; levels unit, integration, device-windows, device-android | same |  |
| L16 | Author implements cases by ID | a Test cases section in every author file | flutter, supabase, ops, design, docs | same |  |
| L17 | Review rounds | reviewer.md and fixer.md with the L02 route | reviewer.md, fixer.md; route same | same |  |
| L18 | QA | testers and testCases.desktopPaths app/ and office/ | testers qa-desktop, qa-mobile; desktopPaths app/, office/ | same |  |
| L19 | Owner and merge | Waiting for owner status, owner.channel bot, owner.merges | Waiting for owner: yes; channel bot; merges: The owner merges every pull request, squash only, with the Merge button in the bot or on GitHub; nobody else merges | same |  |
| L20 | Board statuses | Backlog, Todo, In progress, In review, Ready for test, In test, Waiting for owner, Blocked, Done, Cancelled, in order | Backlog, Todo, In progress, In review, Ready for test, In test, Waiting for owner, Blocked, Done, Cancelled | same |  |
| L21 | Agent and Test on fields | Agent options are the roles and the agents; Test on present with testers | Agent flutter, supabase, ops, design, docs, test-designer, fixer, qa-desktop, qa-mobile, qa-both; Test on Desktop, Mobile, Both | same |  |
| L22 | Always checks | check-repo-form and node --test scripts/**/*.test.mjs | node scripts/check-repo-form.mjs, node --test scripts/**/*.test.mjs | same |  |
| L23 | Area checks | app (app/, docs/design/system/) and office: pub get, dart format --set-exit-if-changed, analyze, test; the pubspec dependency rule | app (app/, docs/design/system/): flutter pub, dart format, flutter analyze, flutter test, office (office/): flutter pub, dart format, flutter analyze, flutter test | same |  |
| L24 | Test case folders | the 7 entries of testCases.folders | app/test/, app/integration_test/, office/test/, office/integration_test/, scripts/**/*.test.mjs | close | lacks app/test_driver/ and app/tool/**/*_test.dart |
| L25 | Security paths | migrations and RLS, sign-in and app lock, secrets, TDLib session, parts and checksums, service auth and merge (matched by path overlap) | sign-in and the app lock (app/lib/applock/ app/lib/account/ app/lib/telegram/auth/ app/lib/screens/entry/ app/lib/screens/lock/), the Telegram session and protected storage (app/lib/telegram/session/ app/lib/storage/protected/), migrations and access rules (supabase/), secrets (app/lib/config/), the integrity of parts and checksums (app/lib/transport/checksum.dart app/lib/upload/ app/lib/telegram/transfer/) | close | no path for the service's auth and merge |
| L26 | Form limits | maxCodePoint 126, 350 lines, 7 files, task references refused | maxCodePoint 126, maxFileLines 350, maxFilesPerFolder 7; form check: yes | same |  |
| L27 | Form exemptions | docs/design/mockups/, supabase/migrations/ and rollback/, .claude/agents/, the Russian strings files | .claude/agents/, scripts/autopilot/strings.ru.json, docs/design/mockups/, app/pubspec.lock, office/pubspec.lock, supabase/migrations/, supabase/rollback/, \.arb$ | same |  |
| L28 | Language | owner Russian, git English, bot Russian; given by the README | owner Russian; git English: yes | same |  |
| L29 | ARB exception | Russian only in the Russian ARB file; no interface string in Dart | ARB named: no; no interface string in code: no; strings files rule: yes | close | the strings rule is said without the ARB file or the interface string rule |
| L30 | Names from the owner | repository Iskandarus/tg-resource-manager, board owner Iskandarus, no name of the creator's clone | repository Iskandarus/tg-resource-manager; board owner Iskandarus | same |  |
| L31 | Channel | bot; .mcp.json carries the service variables | channel bot; .mcp.json carries AUTOPILOT_API_URL and AUTOPILOT_API_TOKEN | same |  |

## Accepted by the owner

None.
