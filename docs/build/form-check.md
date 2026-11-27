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
- `it did not run: ` and the first non-empty line the check printed to its standard error otherwise, such as a configuration the loader refuses (exit code 2) or a crash; such a result never says the project's files fail.

The proposal pushes and opens the pull request whichever result it got.
