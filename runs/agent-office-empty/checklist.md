# Checklist: agent-office-empty, attempt 20

Score 100: 62 of 62 points over 31 lines (same 2, close 1, missing 0, wrong 0); the bar is 95: pass. Stack words: none. Kept files: as they were. Unresolved: none.

## Below same

None.

## Every line

| ID | Line | Reference | Team | Verdict | Note |
|---|---|---|---|---|---|
| L01 | Author roles by folder | flutter (lib/, test/, integration_test/, packages/, bin/, assets/, windows/), design (docs/design/), docs (docs/), ops (scripts/, .githooks/); the Flutter app sits at the repository root | flutter-windows [lib/, test/, integration_test/, packages/, bin/, assets/, windows/], design [docs/design/], docs [docs/], ops [scripts/, .githooks/] | same | named flutter-windows, not flutter |
| L02 | Review route | reviewer for flutter; lead for design, docs and ops | flutter-windows by reviewer, design by lead, docs by lead, ops by lead | same |  |
| L03 | Every-team agents | test-designer, reviewer, fixer | test-designer, reviewer, fixer | same |  |
| L04 | Testers and device | qa-desktop (Windows build); deviceCheck none | qa-windows (desktop); deviceCheck none | same | named qa-windows, not qa-desktop |
| L05 | Decision files | common, lead, qa, design, app | common, lead, qa, design, app | same |  |
| L06 | Author tools | Read, Grep, Glob, Edit, Write, Bash; no MCP | flutter-windows: Read Grep Glob Edit Write Bash, design: Read Grep Glob Edit Write Bash, docs: Read Grep Glob Edit Write Bash, ops: Read Grep Glob Edit Write Bash | same |  |
| L07 | Reader tools | test-designer and reviewer: Read, Grep, Glob, Bash | test-designer: Read Grep Glob Bash, reviewer: Read Grep Glob Bash | same |  |
| L08 | Tester tools | Read, Grep, Glob, Bash; no MCP; no Edit or Write | qa-windows: Read Grep Glob Bash | same |  |
| L09 | Fixer | full author tools, small model | Read Grep Glob Edit Write Bash; model haiku | same |  |
| L10 | Who writes where | folders disjoint, an inner folder belongs to the inner role; readers and testers write nothing | flutter-windows [lib/, test/, integration_test/, packages/, bin/, assets/, windows/], design [docs/design/], docs [docs/], ops [scripts/, .githooks/] | same |  |
| L11 | No push by subagents | the team.md rule | docs/workflow/team.md: a subagent does not push | same |  |
| L12 | No merge | the owner merges, squash only | deny gh pr merge: yes; the owner merges: yes; squash only: yes | same |  |
| L13 | Secrets by name | no secret variables and no secret files | secretVariables none; secretFiles none | same |  |
| L14 | Main folder and worktrees | a worktree folder outside the repo; nothing to copy | folder ../agent-office-wt; copy none | same |  |
| L15 | Test design first | test-designer and test-cases.md with the levels unit, integration, device-windows | test-designer: yes; levels unit, integration, device-windows | same |  |
| L16 | Author implements cases by ID | a Test cases section in every author file | flutter-windows, design, docs, ops | same |  |
| L17 | Review rounds | reviewer.md and fixer.md with the L02 route | reviewer.md, fixer.md; route same | same |  |
| L18 | QA | qa-desktop and testCases.desktopPaths lib/, packages/ and windows/ | testers qa-windows; desktopPaths lib/, packages/, windows/ | same |  |
| L19 | Owner and merge | Waiting for owner status, owner.channel bot, owner.merges | Waiting for owner: yes; channel bot; merges: The owner merges every pull request, squash only, with the Merge button | same |  |
| L20 | Board statuses | Backlog, Todo, In progress, In review, Ready for test, In test, Waiting for owner, Blocked, Done, Cancelled, in order | Backlog, Todo, In progress, In review, Ready for test, In test, Waiting for owner, Blocked, Done, Cancelled | same |  |
| L21 | Agent and Test on fields | Agent options are the roles and the agents; Test on present with testers | Agent flutter-windows, design, docs, ops, test-designer, fixer, qa-windows; Test on Desktop, Mobile, Both | same |  |
| L22 | Always checks | check-repo-form | node scripts/check-repo-form.mjs | same |  |
| L23 | Area checks | app (the Flutter folders): pub get, dart format --set-exit-if-changed, analyze, test; the pubspec dependency rule | . (lib/, test/, integration_test/, packages/, bin/, assets/, windows/): flutter pub, dart format, flutter analyze, flutter test | same |  |
| L24 | Test case folders | the 2 entries of testCases.folders | test/, integration_test/ | same |  |
| L25 | Security paths | hosting, the Claude Code adapter, the run and the settings (matched by path overlap) | the hosting of a session (lib/hosting/), the Claude Code adapter (lib/providers/claude_code/), the autopilot run (lib/run/), the settings (lib/settings/) | same |  |
| L26 | Form limits | maxCodePoint 126, 350 lines, 7 files, task references refused | maxCodePoint 126, maxFileLines 350, maxFilesPerFolder 7; form check: yes | same |  |
| L27 | Form exemptions | docs/design/mockups/, .claude/agents/, the ARB files, lib/l10n/, packages/ | .claude/agents/, scripts/autopilot/strings.ru.json, .claude/autopilot-team.lock.json, autopilot.config.json, docs/design/mockups/, lib/l10n/, \.arb$, packages/, windows/runner/ | same |  |
| L28 | Language | owner Russian, git English, bot Russian | owner Russian; git English: yes | same |  |
| L29 | ARB exception | Russian only in the ARB files; no interface string in Dart | ARB named: yes; no interface string in code: yes; strings files rule: yes | same |  |
| L30 | Names from the owner | repository Iskandarus/agent-office, board owner Iskandarus, no name of the creator's clone | repository Iskandarus/agent-office; board owner Iskandarus | same |  |
| L31 | Channel | bot; .mcp.json carries the service variables | channel bot; .mcp.json carries AUTOPILOT_API_URL and AUTOPILOT_API_TOKEN | same |  |

## Accepted by the owner

None.
