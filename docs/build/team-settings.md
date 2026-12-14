# The settings of a built team

`.claude/settings.json` of a team holds what its agents run without asking (`permissions.allow`) and what they may never run from Bash, the PowerShell tool or a GitHub MCP server (`permissions.deny`). `build/render/settings.mjs` writes it; the deny list is `build/render/permissions/denied.mjs`, and the entry of a check comes from `build/render/permissions/check-entry.mjs` with the names in `programs.mjs`. What the commands of another kit may add is in [the kit contract](../../references/kit-contract.md#what-the-settings-may-allow), which is stricter and shares nothing with the rule here.

## How a rule matches

From [the documentation of the permissions](https://code.claude.com/docs/en/permissions), read on 2026-12-14. `test/build/permissions/matcher.mjs` follows it, so the tests hold the list against command lines without running one.

- A rule is matched on the whole text of a command. A `*` stands for any text, spaces included, anywhere in the rule; a rule with no `*` is one exact command.
- `Bash(x *)` whose only `*` is that last one also matches the bare `x`. With another `*` before it the space must be there, so a list needs both `* main` and `* main *`. `Bash(x*)` has no word boundary.
- A `:*` at the very end is the old way to write ` *`, so no entry ends that way. Elsewhere the colon is a plain character.
- `&&`, `||`, `;`, `|`, `|&`, `&` and a new line split a command. An allow needs every part allowed; a deny needs one part, also one inside a subshell, `$(...)` or a loop.
- Wrappers such as `timeout`, `time`, `nice`, `nohup`, `stdbuf`, `command` and `builtin` are taken off before the match, and for a deny rule every leading `NAME=value` too. Runners such as `npx` and `docker exec` are not.
- Deny goes before ask, and ask before allow.

### The PowerShell tool

From the same page, read on 2026-12-15. `test/build/permissions/other-tools/matcher.mjs` follows this and the next section, except that it reads an alias as it is typed, so the list holds whichever aliases Claude Code knows.

- `PowerShell(...)` has the shape of a Bash rule: `*`, ` *` at the end and an exact line mean the same. Matching ignores case.
- "Common aliases are canonicalized before matching": a rule written for the cmdlet also matches its aliases. The page names `gci`, `ls` and `dir` for `Get-ChildItem` and none for `Remove-Item`, so the list writes those of `Remove-Item` out.
- Each command of a compound one is checked on its own: `|`, `;` and, on PowerShell 7 and later, `&&` and `||` split. The page names no wrapper that is taken off.
- Not documented: whether a new line splits a command, and whether a `PowerShell(...)` rule gives the "matches no tool" row at the start where the tool is off, as it is on Linux and macOS until someone turns it on.
- **A rule for the tool also keeps the tool on.** By [the tools reference](https://code.claude.com/docs/en/tools-reference#bash-deny-rules-also-turn-off-the-powershell-tool), on Windows with Git Bash installed a `Bash(...)` deny rule alone turns the PowerShell tool off for the session, and a `PowerShell(...)` rule in a settings file, a deny rule too, leaves it on. So in a built team the tool is on there, and what the last section names for it is open.

### The tools of an MCP server

- A rule is the tool's full name, `mcp__<server>__<tool>`. Other characters of a server's name become `_`, a plugin's server is `plugin_<plugin>_<server>`, and a connector of claude.ai is `claude_ai_<server>`.
- A deny or ask rule also takes a `*` in the name and must match the whole name, from Claude Code 2.1.166 on by its changelog. An allow rule needs the server spelled out.
- A name with `_` or `*` gives no "matches no known tool" warning at the start.

## What the deny list stops

The list is the same for every kit and every project. It stops `git reset --hard`, `git clean`, `git stash`, `git branch -D` and `rm -rf` only as they are written here, and these in the spellings an agent types:

- a force push: `--force`, `-f` and `-uf` anywhere on the line, a `+` before the ref, `--mirror`;
- a push to `main`: by its name, as `<ref>:main`, as `refs/heads/main`, and with `--all` or `--branches`, which push `main` too;
- both after an option of git itself (`git -C <folder>`, `git -c key=value`, `git --git-dir=...`);
- a merge: `gh pr merge`, also with an option before either word, the REST path `pulls/<n>/merge` whatever the method, and the GraphQL mutations that merge, turn on the auto-merge or join the merge queue.

The patterns stand once in `denied.mjs`, and each gives a `Bash(...)` and a `PowerShell(...)` entry. Two more parts follow them:

- **A forced removal of a folder in PowerShell**: `Remove-Item` or one of its aliases `rm`, `ri`, `del`, `erase`, `rd` and `rmdir` with `-Recurse` and `-Force` in either order, also shortened down to `-r` and `-fo`. `rm -rf` is no spelling of PowerShell on Windows; its entry is for `pwsh` on Linux and macOS, where `rm` is the system's own program. `-Recurse` without `-Force` stays free, as `rm -r` does in Bash.
- **The merge tool of a GitHub MCP server**: `mcp__github__merge_pull_request`, and `mcp__*__merge_pull_request` for a server of any other name. The first stands beside the second because the page shows no pattern with the star in the middle of a name.

No `PowerShell(...)` entry is allowed: no agent of a built team has that tool, so the deny entries guard the main chat and agents without a tools list. A check written for PowerShell runs from Bash, as `pwsh -File scripts/check.ps1`.

A push of a task's branch stays free, `--force-with-lease` after a rebase included. `git -* push *` whole is not denied, since it would stop `git -C <worktree> push -u origin <branch>`.

Side effects that are accepted:

- The read `gh api repos/<owner>/<repo>/pulls/5/merge`, which asks whether it is merged, is denied; `gh pr view 5 --json state,mergedAt` answers the same.
- A `gh api .../pulls/5/files` whose filter holds `/merge` is denied.
- A `git -C <folder>` command with " push" and one of these endings anywhere in its text, such as in a commit message, is denied; the agents change into the worktree first.
- A branch whose name ends in `heads/main` cannot be pushed.
- A `gh pr` command with an option before its own word and " merge" later in its text is denied, such as `gh pr -R <owner>/<repo> view 5 --json mergeable` or a `gh pr -R <owner>/<repo> create` whose title holds " merge"; with the option at the end both are free.
- A review reply through `gh api .../pulls/5/comments/<id>/replies` whose text holds `/merge`, such as the path `src/merge.mjs` or `docs/merge/rules.md`, is denied.
- PowerShell ignores case, so there `git branch -D *` also stops the safe `git branch -d <branch>`. Bash still takes it.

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

None is no refusal of the spec: Claude Code asks the owner each time an agent runs that check, so code on a check's line is better kept in a script file. The exact line of such code is not given either: the entry would depend on the quotes the agent types, a `&&` in the code splits the rule, a `*` in it opens the rule to any code, and an exact `Bash(bash)` or `Bash(node -)` runs whatever a pipe brings.

A program is known by the last part of its path, in lower case and without `.exe`, `.cmd`, `.bat` and a version, so `C:/tools/node.exe`, `python3.12` and `node@20` behind `npx` are read as `node` and `python`. The words of a runner's line are read for such names up to the first script file, since what follows a file goes to the script. A word that only happens to be such a name, as in `npx tsc --types node`, can so cost a check its entry, and so can a path whose last part is one, as in `go run ./cmd` or `npx eslint packages/node`. This errs on the side of asking.

## What a static list cannot stop

The list reads the text an agent types and nothing else.

- **A push that does not name `main`**: a bare `git push`, `git push origin HEAD` or `git push origin :` while on `main`, and a refspec with a wildcard, `refs/heads/*:refs/heads/*`.
- **Another spelling of the text**: quotes round a ref (`"HEAD:main"`, `'+<branch>'`), variables, git aliases, and other clusters of short flags (`-qf`).
- **Another spelling of `git reset --hard`, `git clean`, `git stash`, `git branch -D` and `rm -rf`**: after an option of git (`git -C <folder> reset --hard`), or with the flags in another order or form (`rm -fr`, `git branch --delete --force`).
- **Another name of the program**: `git.exe`, `/usr/bin/git`, `bash -c "git push --force"`, and whatever a script starts.
- **A write to `main` through the API with no pull request**: `git/refs/heads/main`, `merges`, `contents/`, `updateRef`, `mergeBranch`, `createCommitOnBranch`; a query read from a file; `curl`.
- **What an allowed tool runs by itself**: `npm run *`, `docker compose *`, `go test * -exec`, `go vet * -vettool`, `flutter pub * run`, `node --test --import data:...`, `git fetch * --upload-pack`, and an interpreter or a runner that `programs.mjs` does not name.
- **A removal in PowerShell in another form**: `Remove-Item -Recurse` without `-Force`, `Get-ChildItem -Recurse | Remove-Item -Force`, `[IO.Directory]::Delete(...)`, `cmd /c rd /s /q`.
- **Another way to start a program in PowerShell**: `git.exe`, `& "git" ...`, `Start-Process git`, `Invoke-Expression "..."`, a backtick inside a word, splatted arguments (`@args`), a variable, a script.
- **A write to `main` through a GitHub MCP server with no pull request**: its tools `push_files`, `create_or_update_file` and `delete_file` stay open.

Behind the list stand the kit's `pre-push` hook, which refuses a write to `main`, a deletion and a mirror whatever started it but not a force push, and branch protection on the host.
