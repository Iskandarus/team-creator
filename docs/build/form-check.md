# The form check of a proposal

The propose step and the edit proposal run the kit's `scripts/check-repo-form.mjs` on the branch they made, after its commits, and write its result into the pull request as "The kit's form check on this branch: ...". The code is `build/form/check.mjs`.

## A team whose board is still to come

A new team names no board: the model specs leave `project.number` out, since a number there makes the setup take that board, and the setup writes the real number later. The kit's check loads the whole configuration with its loader, which needs `project.number`, so on such a branch it would stop with exit code 2 before it read a file.

So when the configuration on disk parses and names no number, the check runs with the stand-in number `BOARD_TO_COME` of `build/render/config.mjs`, the one the build itself checks the configuration with:

- The stand-in text is written to a temp folder outside the project, and the check runs with `--import build/form/board-to-come.mjs`, a hook that answers the check's reads of the project's `autopilot.config.json` with that text. The project's tree, its index, the branch and the push hold the configuration as the build wrote it; the temp folder is removed when the check ends.
- The stand-in is the committed text with a second `project` key, holding the board with the stand-in number, added before the closing brace on the last line. JSON keeps the last of two keys, so the loader sees the number, and every line of the file keeps its number and its text for the check's own scan of that file.
- A copy of the branch's tree for the check was not taken: a new team is often built on a large project, and a copy of every tracked file on every proposal costs more than one file read through a hook. Running the check against the project's git with a copied work tree would also leave git commands of a later kit able to write the project's index.
- The hook depends on the check reading the configuration through `readFileSync` of `node:fs`. A kit that reads it another way makes the check stop on the missing number again, and the propose tests of a team with no board fail on the new pin.

A configuration that names a board, one that is not JSON, and a missing one go to the check as they are.

## The result line

- `clean` when the check exits with 0.
- The check's `FAILED: repo form, <n> finding(s).` line, followed by "in files the project already had; the first task fixes them or names their exemptions", when its output holds one.
- `it did not run: ` and the reason the check printed to its standard error otherwise, such as a configuration the loader refuses (exit code 2) or a crash; such a result never says the project's files fail.

The proposal pushes and opens the pull request whichever result it got.

## The reason of a check that did not run

The reason goes into the body of a pull request in the owner's project, so it names the error and holds no path of the machine, which would publish the user's name and the layout of the disk. The code is `build/form/reason.mjs`.

- **The line.** The lines of the standard error are trimmed, and the reason is the first that reads as an error message, matching `/^\w*Error\b/` or `/^[A-Z]\w+: /`, and the first non-empty one only when none does. A loader refusal is one line of its own, such as `autopilot.config.json: form is missing.`, and comes out as it is. A crash prints its stack location first (`node:fs:735`, `file:///C:/Users/<name>/...:44`), the source line and a caret, and then the error, such as `Error: EISDIR: illegal operation on a directory, read`; trimming keeps an indented stack line from matching.
- **The home folder first.** Before any path pattern runs, the home folder itself is replaced with `~` wherever it stands and whatever character follows it, so `open [<home>] x` reads `open [~] x` and `<home>;` reads `~;`: its last segment is the user name, and no pattern of where a path ends can know every character a message puts after one. The home is matched as written and as its real path, in either separator form, with each character also in its percent-encoded form, so a file URL under the home, encoded or not, loses the user name too, and case-blind on Windows. It is matched only up to a name boundary: not where a letter, a digit, `_` or `-` follows, or a `.` with one of those after it, so a folder beside the home whose name starts with the home's name (`/home/user-data` beside `/home/user`, `C:\Users\John Smith.old`) is no home and keeps its own cut, while `<home>.` at the end of a sentence still reads `~.`. It is left in place only where a root inside it follows, since the root's own pattern cuts that path to the path inside the root; a root equal to the home is no root inside it, so `open <home>` then reads `~`, not `.`, which is the safe side. A home that is empty or a filesystem root (`/`, `C:\`) is never replaced, since it would put `~` between the characters of the text.
- **The paths.** Then every `file://` URL in that line, with or without a host, and every absolute path, a drive path in either separator form, a UNC path with either separator, a rooted one or one under `~`, is cut: to the path inside the project, else inside the kit's `.kit/kit/`, else inside the creator's own folder, with forward slashes; any other path to its file name, so a path under the home reads as its file name. A line number after a path stays, so a location in a test of the creator reads `test/form-check/crash-hook.mjs:<line>`, and the project root itself reads `.`. A `.` or `,` that ends a sentence after a path stays and is no part of it, so `open <root>.` reads `open ..`; a comma ends a path wherever it stands.
- **Matching.** The drive letter is matched case-blind, and on Windows the whole path, since its file system is. Each root is matched both as given and as its real path, since git names the root by its real path, and as written in a file URL before any other pattern, so a root with spaces is cut whole, in a URL as well. Elsewhere a folder name may hold spaces only when a separator follows it, so a file name ends at the first space or quote. A rooted path counts after the start of the line, a space, a quote, a bracket, `=`, `,`, `:` or `<`; a forward-slash UNC path not after `:`, so a web URL stays, while a protocol-relative URL (`//cdn.example.com/lib.js`) is cut like a UNC path, to `lib.js`, which is the safe side.
- **What stays.** A path relative to nothing (`notes/plan.md`), a module name such as `node:fs` and a web URL are no paths of the machine and stay as they are.

A test makes the check crash with a hook that `NODE_OPTIONS=--import` loads into the check's process. When a value that is not an Error is thrown while a module is evaluated, Node reports it at a line of its own, `node:internal/modules/run_main:107`, not at the throw; so the case of a thrown string, which needs the location of the throw, has the hook throw it again from a later turn of the event loop, where Node reports the hook's own line. The real check of a project gets that `node:internal` line as its reason in such a crash: no path of the machine, and no message either.
