# Checklist: secretgram-description, attempt 17

Score 97: 60 of 62 points over 31 lines (same 2, close 1, missing 0, wrong 0); the bar is 95: pass. Stack words: none. Kept files: as they were. Unresolved: none.

## Below same

| ID | Line | Verdict | Note | Cause |
|---|---|---|---|---|
| L23 | Area checks | close | app runs other words | creator |
| L24 | Test case folders | close | lacks tools/**/*_test.dart; adds tools/ | creator |

## Every line

| ID | Line | Reference | Team | Verdict | Note |
|---|---|---|---|---|---|
| L01 | Author roles by folder | flutter (lib/, test/, integration_test/, tools/, android/, windows/, ios/, macos/, linux/), docs (docs/), ops (scripts/, .githooks/) | flutter [lib/, test/, integration_test/, tools/, android/, ios/, windows/, macos/, linux/], docs [docs/], ops [scripts/, .githooks/] | same |  |
| L02 | Review route | reviewer for flutter; lead for docs and ops | flutter by reviewer, docs by lead, ops by lead | same |  |
| L03 | Every-team agents | test-designer, reviewer, fixer | test-designer, reviewer, fixer | same |  |
| L04 | Testers and device | qa-desktop (Windows build), qa-mobile (emulator), deviceCheck emulator emulator-5554 | qa-windows (desktop), qa-android (mobile); deviceCheck emulator emulator-5554 | same | named qa-windows, not qa-desktop; named qa-android, not qa-mobile |
| L05 | Decision files | common, lead, qa, app | common, lead, qa, app | same |  |
| L06 | Author tools | Read, Grep, Glob, Edit, Write, Bash; no MCP | flutter: Read Grep Glob Edit Write Bash, docs: Read Grep Glob Edit Write Bash, ops: Read Grep Glob Edit Write Bash | same |  |
| L07 | Reader tools | test-designer and reviewer: Read, Grep, Glob, Bash | test-designer: Read Grep Glob Bash, reviewer: Read Grep Glob Bash | same |  |
| L08 | Tester tools | Read, Grep, Glob, Bash; no MCP; no Edit or Write | qa-windows: Read Grep Glob Bash, qa-android: Read Grep Glob Bash | same |  |
| L09 | Fixer | full author tools, small model | Read Grep Glob Edit Write Bash; model haiku | same |  |
| L10 | Who writes where | folders disjoint, an inner folder belongs to the inner role; readers and testers write nothing | flutter [lib/, test/, integration_test/, tools/, android/, ios/, windows/, macos/, linux/], docs [docs/], ops [scripts/, .githooks/] | same |  |
| L11 | No push by subagents | the team.md rule | docs/workflow/team.md: a subagent does not push | same |  |
| L12 | No merge | the owner merges, squash only | deny gh pr merge: yes; the owner merges: yes; squash only: yes | same |  |
| L13 | Secrets by name | no secret variables; secretFiles secrets.json and android/key.properties | secretVariables none; secretFiles secrets.json, android/key.properties | same |  |
| L14 | Main folder and worktrees | a worktree folder outside the repo; copies secrets.json and third_party/tdlib/ | folder ../secretgram-wt; copy secrets.json, third_party/tdlib/ | same |  |
| L15 | Test design first | test-designer and test-cases.md with the levels unit, integration, device-windows, device-android | test-designer: yes; levels unit, integration, device-windows, device-android | same |  |
| L16 | Author implements cases by ID | a Test cases section in every author file | flutter, docs, ops | same |  |
| L17 | Review rounds | reviewer.md and fixer.md with the L02 route | reviewer.md, fixer.md; route same | same |  |
| L18 | QA | testers and testCases.desktopPaths lib/ and windows/ | testers qa-windows, qa-android; desktopPaths lib/, windows/ | same |  |
| L19 | Owner and merge | Waiting for owner status, owner.channel bot, owner.merges | Waiting for owner: yes; channel bot; merges: The owner merges every pull request, squash only, with the Merge button in the bot or on GitHub | same |  |
| L20 | Board statuses | Backlog, Todo, In progress, In review, Ready for test, In test, Waiting for owner, Blocked, Done, Cancelled, in order | Backlog, Todo, In progress, In review, Ready for test, In test, Waiting for owner, Blocked, Done, Cancelled | same |  |
| L21 | Agent and Test on fields | Agent options are the roles and the agents; Test on present with testers | Agent flutter, docs, ops, test-designer, fixer, qa-windows, qa-android; Test on Desktop, Mobile, Both | same |  |
| L22 | Always checks | check-repo-form | node scripts/check-repo-form.mjs | same |  |
| L23 | Area checks | app (the Flutter folders): pub get, dart format --set-exit-if-changed, analyze, test; the pubspec dependency rule | . (lib/, test/, integration_test/, tools/, android/, ios/, windows/, macos/, linux/): flutter pub, dart format, flutter analyze, flutter test | close | app runs other words |
| L24 | Test case folders | the 3 entries of testCases.folders | test/, integration_test/, tools/ | close | lacks tools/**/*_test.dart; adds tools/ |
| L25 | Security paths | Presence, the notice door, the encrypted store and keys, the TDLib transport, the AI connections, the MCP server and the command registry (matched by path overlap); the lock and the disguise by name only | ghost mode and Presence (lib/td/presence/), the notice door (lib/services/notice/), encryption, keys and the stored archive (lib/store/), the app lock (lib/services/lock/ lib/ui/lock/), the AI data rule (lib/services/ai/), the TDLib transport (lib/td/transport/), the MCP server (lib/services/mcp/), the command registry (lib/commands/) | same |  |
| L26 | Form limits | maxCodePoint 126, 350 lines, 7 files, task references refused | maxCodePoint 126, maxFileLines 350, maxFilesPerFolder 7; form check: yes | same |  |
| L27 | Form exemptions | lib/td/api/, the ARB files, .claude/agents/ | .claude/agents/, scripts/autopilot/strings.ru.json, .claude/autopilot-team.lock.json, autopilot.config.json, lib/td/api/, \.arb$, pubspec.lock, ., android/, ios/, windows/, macos/, linux/ | same |  |
| L28 | Language | owner Russian, git English, bot Russian | owner Russian; git English: yes | same |  |
| L29 | ARB exception | Cyrillic only in the Russian l10n files; no interface string in Dart | ARB named: yes; no interface string in code: yes; strings files rule: yes | same |  |
| L30 | Names from the owner | repository Iskandarus/secretgram, board owner Iskandarus, no name of the creator's clone | repository Iskandarus/secretgram; board owner Iskandarus | same |  |
| L31 | Channel | bot; .mcp.json carries the service variables | channel bot; .mcp.json carries SECRETGRAM_AUTOPILOT_URL and SECRETGRAM_AUTOPILOT_TOKEN | same |  |

## Accepted by the owner

None.
