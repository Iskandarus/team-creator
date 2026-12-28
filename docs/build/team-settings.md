# The settings of a built team

`.claude/settings.json` of a team holds what its agents run without asking (`permissions.allow`) and what they may never type in Bash, merge through a GitHub MCP server or read (`permissions.deny`). `build/render/settings.mjs` writes it; the deny list is `build/render/permissions/denied.mjs`, the rules on [the files with secrets](#the-files-with-secrets) after it come from `build/render/permissions/secret-files.mjs`, and the entry of a check comes from `build/render/permissions/check-entry.mjs` with the names in `programs.mjs`. What the commands of another kit may add is in [the page of the team on a kit](../../references/setup/team-on-kit.md#what-the-settings-may-allow), which is stricter and shares nothing with the rule here.

## How a rule matches

From [the documentation of the permissions](https://code.claude.com/docs/en/permissions), read on 2026-12-14. `test/build/permissions/matcher.mjs` follows it, so the tests hold the list against command lines without running one.

- A rule is matched on the whole text of a command. A `*` stands for any text, spaces included, anywhere in the rule; a rule with no `*` is one exact command.
- `Bash(x *)` whose only `*` is that last one also matches the bare `x`. With another `*` before it the space must be there, so a list needs both `* main` and `* main *`. `Bash(x*)` has no word boundary.
- A `:*` at the very end is the old way to write ` *`, so no entry ends that way. Elsewhere the colon is a plain character.
- `&&`, `||`, `;`, `|`, `|&`, `&` and a new line split a command. An allow needs every part allowed; a deny needs one part, also one inside a subshell, `$(...)` or a loop.
- Wrappers such as `timeout`, `time`, `nice`, `nohup`, `stdbuf`, `command` and `builtin` are taken off before the match, and for a deny rule every leading `NAME=value` too. Runners such as `npx` and `docker exec` are not.
- Deny goes before ask, and ask before allow.

### The tools of an MCP server

From the same page and [the tools reference](https://code.claude.com/docs/en/tools-reference), read on 2026-12-15. `test/build/permissions/other-tools/matcher.mjs` follows it.

- A rule is the tool's full name, `mcp__<server>__<tool>`. Other characters of a server's name become `_`, and a plugin's server is `plugin_<plugin>_<server>`.
- A deny or ask rule also takes a `*` in the tool name, and the pattern must match the whole name, from Claude Code 2.1.166 on by its changelog. An allow rule needs the server spelled out.
- A tool name with `_` or `*` is exempt from the "matches no known tool" warning at the start.

## What the deny list stops

The list is the same for every kit and every project; only the rules on the files with secrets, which follow it, hang on the spec. The list may grow with new spellings of a forbidden command. It stops `git reset --hard`, `git clean`, `git stash`, `git branch -D` and `rm -rf` only as they are written here, and these in the spellings an agent types:

- a force push: `--force`, `-f` and `-uf` anywhere on the line, a `+` before the ref, `--mirror`;
- a push to `main`: by its name, as `<ref>:main`, as `refs/heads/main`, and with `--all` or `--branches`, which push `main` too;
- both after an option of git itself (`git -C <folder>`, `git -c key=value`, `git --git-dir=...`);
- a merge: `gh pr merge`, also with an option before either word, the REST path `pulls/<n>/merge` whatever the method, and the GraphQL mutations that merge, turn on the auto-merge or join the merge queue.

Two entries follow the Bash ones and deny the merge tool of a GitHub MCP server under any server name: `mcp__*__merge_pull_request` covers `github`, another name in the project, a plugin's server and a connector of claude.ai, and `mcp__github__merge_pull_request`, the one the kit's relay list denies, stands beside it, since the page shows no pattern with the star in the middle of a name.

A push of a task's branch stays free, `--force-with-lease` after a rebase included. `git -* push *` whole is not denied, since it would stop `git -C <worktree> push -u origin <branch>`.

Side effects that are accepted:

- The read `gh api repos/<owner>/<repo>/pulls/5/merge`, which asks whether it is merged, is denied; `gh pr view 5 --json state,mergedAt` answers the same.
- A `gh api .../pulls/5/files` whose filter holds `/merge` is denied.
- A `git -C <folder>` command with " push" and one of these endings anywhere in its text, such as in a commit message, is denied; the agents change into the worktree first.
- A branch whose name ends in `heads/main` cannot be pushed.
- A `gh pr` command with an option before its own word and " merge" later in its text is denied, such as `gh pr -R <owner>/<repo> view 5 --json mergeable` or a `gh pr -R <owner>/<repo> create` whose title holds " merge"; with the option at the end both are free.
- A review reply through `gh api .../pulls/5/comments/<id>/replies` whose text holds `/merge`, such as the path `src/merge.mjs` or `docs/merge/rules.md`, is denied.

## The files with secrets

Each path of `secretFiles` adds two rules at the end of `permissions.deny`: `Read(/<path>)` for the main folder and, on a kit with worktrees, `Read(//**/<last segment of worktrees.folder>/*/<path>)` for every copy of the project under the worktree folder, the QA folders the default kit puts there among them. From [the documentation of the permissions](https://code.claude.com/docs/en/permissions#read-and-edit) and a trial of 2026-12-27:

- A `Read` rule holds for the file tools of Claude Code and for the file commands it recognizes in Bash, such as `cat`. It holds for no other program: a script, a build or a search of a whole folder still reads the file, and so does a tool of an MCP server. It also refuses Edit and Write on the path, creating the file included.
- The path is a pattern as `.gitignore` has them. `/` at the start is the root of the project and `//` that of the file system, so a rule on `.env` leaves `app/.env` alone.
- An entry of `secretFiles` is a path and not a pattern, so `*`, `?`, `[`, `]` and the spaces at its end get a backslash; a folder, written with `/` at its end, becomes `<folder>/**`.
- The trial read dummy files on Windows, one `Read` each. Refused were `.env` and `config/[local] (2024)/key.env` in the main folder and in a worktree beside it, `config/local.env`, and `config/LOCAL.ENV` by the rule on `config/local.env`: the case of letters does not matter there. Read were `app/.env` in both places and `config/l (2024)/key.env`. `*` and `?` cannot stand in a file name on Windows and were not tried.

What the settings do not refuse stands in the section `Files with secrets` of every agent file, which names the paths and says never to open them by any way. The rules stop the agent and not the build: `worktrees.copy` may name the same files, and the step that copies them runs as before.

Known limit: an entry `.` and one with a line break get no rule, though the description of a new team names them with the rest; only the agent files hold them.

Known limit: an entry written as a pattern, such as `*.pem`, is taken as the name of one file, so its rules refuse none of the files it means, though the description of a new team names it with the rest; name each file, or their folder with `/` at its end.

Known limit: a `worktrees.folder` that ends in `..` or is the root of a drive names no folder a rule could look for, so its team has the rules of the main folder only.

Known limit: on a kit other than the default one a QA folder outside the worktree folder has no rule, though the description of a new team speaks of every copy; only the agent files hold the files with secrets there.

Known limit: with the sandbox of Claude Code turned on, these rules also limit the commands it runs, so the copy into a worktree and a build that needs the file may be refused.

## What a check of the project is allowed

A check of the spec gets one entry of three kinds, or none:

- **After its tool or its script**: the words up to the tool or the script file and ` *`, so an agent can run the same tool on one file. `go test ./...` gives `Bash(go test *)`, `npx eslint .` gives `Bash(npx eslint *)`, `bash scripts/check.sh form` gives `Bash(bash scripts/check.sh *)`. `node --test` counts as a tool.
- **Its exact line**, when a wildcard would reach further than the check: a runner with an option before the tool (`npm exec -- eslint .`), a runner that starts an interpreter or another runner (`uv run python tools/check.py`), a runner whose next word is no tool (`env CI=1 npm test`, `devbox run lint`), a package manager, a toolchain, `git` or `docker` with an option before its command (`npm --prefix app test`) or with no command (`yarn`, where `yarn *` would hold `yarn exec`), a program `programs.mjs` does not name with `-c` or `-e` as its second word (`tox -e lint`, `pytest -c ci.ini`), a PowerShell script, a bare name after `node`, `python`, `ruby`, `perl` or `php` (`php artisan test`). Every word of it has only letters, digits and `_ . / = @ , + -`; a line with any other sign gets no entry.
- **None**, in these cases:
  - The line holds code or may hold it: `-c` or `-e` as the second word of any program `programs.mjs` names (`bash -c`, `node -e`, `npx -c`, `git -c`), `--eval` there with any program (`make --eval=all:`), an interpreter, `deno` or `bun` with any other option before its script (`bash -lc`, `node -p`), `python -m timeit` and the other modules that run any code, `deno eval`, `cmd`, PowerShell with anything but a script file.
  - It reads the code from its input: an interpreter, `deno` or `bun` alone, `-`, `/dev/stdin`, `npx`, `npm exec`, `sudo` or `wsl` with no command, and `xargs`, whose words come through a pipe.
  - A runner starts one of these.
  - It starts with an assignment (`CI=1 npm test`), which puts the program one word later. Such a check is written with `env` first and gets its exact line: `env CI=1 npm test`.
  - One of its first two words holds a space or a `*`, or the script an interpreter starts has any other sign that is not plain in its path (`bash $CHECKS/all.sh`).

None is no refusal of the spec: Claude Code asks the owner each time an agent runs that check, so code on a check's line is better kept in a script file. The exact line of such code is not given either: the entry would depend on the quotes the agent types, a `&&` in the code splits the rule, a `*` in it opens the rule to any code, and an exact `Bash(bash)` or `Bash(node -)` runs whatever a pipe brings. The description of a build and of an edit names every such check in the section `The checks the settings do not allow`, once each, in the order of the settings (`checks.always`, the checks of each area, `dependencies`), with one line of advice: a check put into a script file of the project is allowed once the spec names that file. The settings and the description read the checks through `checksInOrder` of `build/render/permissions/left-out.mjs`, so they cannot drift.

A program is known by the last part of its path, in lower case and without `.exe`, `.cmd`, `.bat` and a version, so `C:/tools/node.exe`, `python3.12` and `node@20` behind `npx` are read as `node` and `python`. The words of a runner's line are read for such names up to the first script file, since what follows a file goes to the script. A word that only happens to be such a name, as in `npx tsc --types node`, can so cost a check its entry, and so can a path whose last part is one, as in `go run ./cmd` or `npx eslint packages/node`. This errs on the side of asking.

## What a static list cannot stop

The list reads the text an agent types and nothing else.

- **A push that does not name `main`**: a bare `git push`, `git push origin HEAD` or `git push origin :` while on `main`, and a refspec with a wildcard, `refs/heads/*:refs/heads/*`.
- **Another spelling of the text**: quotes round a ref (`"HEAD:main"`, `'+<branch>'`), variables, git aliases, and other clusters of short flags (`-qf`).
- **Another spelling of `git reset --hard`, `git clean`, `git stash`, `git branch -D` and `rm -rf`**: after an option of git (`git -C <folder> reset --hard`), or with the flags in another order or form (`rm -fr`, `git branch --delete --force`).
- **Another name of the program**: `git.exe`, `/usr/bin/git`, `bash -c "git push --force"`, and whatever a script starts.
- **A write to `main` through the API with no pull request**: `git/refs/heads/main`, `merges`, `contents/`, `updateRef`, `mergeBranch`, `createCommitOnBranch`; a query read from a file; `curl`.
- **What an allowed tool runs by itself**: `npm run *`, `docker compose *`, `go test * -exec`, `go vet * -vettool`, `flutter pub * run`, `node --test --import data:...`, `git fetch * --upload-pack`, and an interpreter or a runner that `programs.mjs` does not name.
- **The PowerShell tool where it is on**: by [the tools reference](https://code.claude.com/docs/en/tools-reference#bash-deny-rules-also-turn-off-the-powershell-tool), on Windows with Git Bash the deny rules of Bash turn the PowerShell tool off, so a built team has no PowerShell tool there. The settings name no PowerShell rule and set no `CLAUDE_CODE_USE_POWERSHELL_TOOL`, since either would turn the tool on again. The list has no rule for the tool where it is on anyway: Windows without Git Bash, where it is the shell, Windows with Git Bash where a person set `CLAUDE_CODE_USE_POWERSHELL_TOOL=1` or wrote a `PowerShell(...)` rule into a settings file of their own (`~/.claude/settings.json`, `.claude/settings.local.json`), and Linux, macOS or WSL where a person turned it on. No agent of a built team has the tool in its list, and a check written for PowerShell runs from Bash, as `pwsh -File scripts/check.ps1`.
- **A write to `main` through a GitHub MCP server with no pull request**: only its merge tool is denied, and the tools that write files stay open: `push_files`, `create_or_update_file`, `delete_file`. The same gap stands for `gh api` above.

`liftedBans` with `["gh api"]` in `autopilot.config.json` takes the entry `Bash(gh api *)` out of the list the kit's relay gives its sessions and nothing out of this one, so every `gh api` of the gaps above is then open to a session nobody watches, while the four merge spellings here stay denied.

Known limit: the reviewer, the test-designer and the testers have no Edit or Write tool, but their Bash can still write; the kit ships no guard their files could declare, since Claude Code skips an agent's hook in a folder that is not trusted. A version of the kit that ships one reaches these agents only once the creator writes it into their files, which it does not yet do for any version.

Known limit: `gh issue view N --comments` does not mark where the body of a comment ends, so on a public repository one comment of an outsider can look like two, the second with `association: owner`, and the test designer would follow it; it changes nothing itself, and the cases it writes are reviewed.

Behind the list stand the kit's `pre-push` hook, which refuses a write to `main`, a deletion and a mirror whatever started it but not a force push, and branch protection on the host.

## Which rights the target holds

The model says the rights of each agent as actions ([the targets of a team](targets.md#the-rights-of-an-agent)), and `build/render/targets/claude-code-rights.mjs` answers for each one that limits the agent. The answer hangs on the tools of the agent, since Claude Code gives an agent no tool its file does not list: `Bash` or a tool of an MCP server is what gets round the settings.

| Right | With `Bash` or an `mcp__` tool | With neither | Why |
| --- | --- | --- | --- |
| `write` | `stated` | `stated` | The settings have no rule on where an agent writes; only its file names its folders |
| `change`, for an agent that changes nothing | `partly` | `enforced` | It has no Edit or Write, but a command or a tool of a server can write |
| `run` | `partly` | `enforced` | One allow list serves the whole team, and the session's mode decides on any other command |
| `merge`, `push-main`, `force-push` | `partly` | `enforced` | The deny list matches the typed text, with the gaps named above; the `pre-push` hook covers `main`, not a force push |
| `read-secret` | `partly` | `partly` | [The rules on the files with secrets](#the-files-with-secrets) stop the file tools and the file commands Claude Code recognizes, but no script, no search of a whole folder and no tool of a server |

Claude Code has no right it must enforce, so no team is refused on it. The description of a new team names what is not enforced in the section `The rights the settings do not fully hold`, after `The checks the settings do not allow` or where that would stand. When the project keeps its own `.claude/settings.json` the lists of the creator are not in force, so the section says of the merges, the pushes and the files with secrets that only the instructions hold them unless that file refuses them, and leaves out the line on commands.

Known limit: `enforced` is said of the agent's own tools. An author with Edit or Write and no `Bash` cannot merge or push itself, but can write a script or a hook another agent then runs.
