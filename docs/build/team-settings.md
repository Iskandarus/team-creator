# The settings of a built team

`.claude/settings.json` of a team holds what its agents run without asking (`permissions.allow`) and what they may never type (`permissions.deny`). `build/render/settings.mjs` writes it; the deny list is `build/render/permissions/denied.mjs`, and the entry of a check comes from `build/render/permissions/check-entry.mjs` with the names in `programs.mjs`. What the commands of another kit may add is in [the kit contract](../../references/kit-contract.md#what-the-settings-may-allow), which is stricter and shares nothing with the rule here.

## How a rule matches

From [the documentation of the permissions](https://code.claude.com/docs/en/permissions), read on 2026-12-14. `test/build/permissions/matcher.mjs` follows it, so the tests hold the list against command lines without running one.

- A rule is matched on the whole text of a command. A `*` stands for any text, spaces included, anywhere in the rule; a rule with no `*` is one exact command.
- `Bash(x *)` whose only `*` is that last one also matches the bare `x`. With another `*` before it the space must be there, so a list needs both `* main` and `* main *`. `Bash(x*)` has no word boundary.
- A `:*` at the very end is the old way to write ` *`, so no entry ends that way. Elsewhere the colon is a plain character.
- `&&`, `||`, `;`, `|`, `|&`, `&` and a new line split a command. An allow needs every part allowed; a deny needs one part, also one inside a subshell, `$(...)` or a loop.
- Wrappers such as `timeout`, `time`, `nice`, `nohup`, `stdbuf`, `command` and `builtin` are taken off before the match, and for a deny rule every leading `NAME=value` too. Runners such as `npx` and `docker exec` are not.
- Deny goes before ask, and ask before allow.

## What the deny list stops

The list is the same for every kit and every project. Beside `git reset --hard`, `git clean`, `git stash`, `git branch -D` and `rm -rf` it stops, in the spellings an agent types:

- a force push: `--force`, `-f` and `-uf` anywhere on the line, a `+` before the ref, `--mirror`;
- a push to `main`: by its name, as `<ref>:main`, as `refs/heads/main`, and with `--all` or `--branches`, which push `main` too;
- both after an option of git itself (`git -C <folder>`, `git -c key=value`, `git --git-dir=...`);
- a merge: `gh pr merge`, also with an option before either word, the REST path `pulls/<n>/merge` whatever the method, and the GraphQL mutations that merge, turn on the auto-merge or join the merge queue.

A push of a task's branch stays free, `--force-with-lease` after a rebase included. `git -* push *` whole is not denied, since it would stop `git -C <worktree> push -u origin <branch>`.

Side effects that are accepted:

- The read `gh api repos/<owner>/<repo>/pulls/5/merge`, which asks whether it is merged, is denied; `gh pr view 5 --json state,mergedAt` answers the same.
- A `gh api .../pulls/5/files` whose filter holds `/merge` is denied.
- A `git -C <folder>` command with " push" and one of these endings anywhere in its text, such as in a commit message, is denied; the agents change into the worktree first.
- A branch whose name ends in `heads/main` cannot be pushed.

## What a check of the project is allowed

A check of the spec gets one entry of three kinds, or none:

- **After its tool or its script**: the words up to the tool or the script file and ` *`, so an agent can run the same tool on one file. `go test ./...` gives `Bash(go test *)`, `npx eslint .` gives `Bash(npx eslint *)`, `bash scripts/check.sh form` gives `Bash(bash scripts/check.sh *)`. `node --test` counts as a tool.
- **Its exact line**, when a wildcard would reach further than the check: a runner with an option before the tool (`npm exec -- eslint .`), a runner that starts an interpreter or another runner (`uv run python tools/check.py`), a program with an option before its command (`npm --prefix app test`) or with no command (`yarn`, where `yarn *` would hold `yarn exec`), a PowerShell script, a bare name after `node`, `python`, `ruby`, `perl` or `php` (`php artisan test`). Every word of it has only letters, digits and `_ . / = @ , + -`; a line with any other sign gets no entry.
- **None**, when the line holds code or reads it from its input: `bash -c`, `node -e`, `python -m timeit`, `deno eval`, `cmd`, a shell alone, `-`, `/dev/stdin`, `npx` or `npm exec` with no tool, and the same behind a runner. `xargs` gets none because its words come through a pipe. A program or a script whose name holds a space or a `*` gets none either.

None is no refusal of the spec: Claude Code asks the owner each time an agent runs that check, so code on a check's line is better kept in a script file. The exact line of such code is not given either: the entry would depend on the quotes the agent types, a `&&` in the code splits the rule, a `*` in it opens the rule to any code, and an exact `Bash(bash)` or `Bash(node -)` runs whatever a pipe brings.

A program is known by the last part of its path, in lower case and without `.exe`, `.cmd`, `.bat` and a version, so `C:/tools/node.exe`, `python3.12` and `node@20` behind `npx` are read as `node` and `python`. The words of a runner's line are read for such names up to the first script file, since what follows a file goes to the script. A word that only happens to be such a name, as in `npx tsc --types node`, can so cost a check its entry, which errs on the side of asking.

## What a static list cannot stop

The list reads the text an agent types and nothing else.

- **A push that does not name `main`**: a bare `git push`, `git push origin HEAD` or `git push origin :` while on `main`.
- **Another spelling of the text**: quotes round a ref (`"HEAD:main"`, `'+<branch>'`), variables, git aliases, and other clusters of short flags (`-qf`).
- **Another name of the program**: `git.exe`, `/usr/bin/git`, `bash -c "git push --force"`, and whatever a script starts.
- **A write to `main` through the API with no pull request**: `git/refs/heads/main`, `merges`, `contents/`, `updateRef`, `mergeBranch`, `createCommitOnBranch`; a query read from a file; `curl`.
- **What an allowed tool runs by itself**: `npm run *`, `docker compose *`, `go test * -exec`, `go vet * -vettool`, `flutter pub * run`, `node --test --import data:...`, `git fetch * --upload-pack`, and an interpreter or a runner that `programs.mjs` does not name.
- **Other tools than Bash**: the PowerShell tool and a GitHub MCP server have rules of their own.

Behind the list stand the kit's `pre-push` hook, which refuses a write to `main`, a deletion and a mirror whatever started it but not a force push, and branch protection on the host.
