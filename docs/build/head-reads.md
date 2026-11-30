# Reading a file of HEAD

The build and the read step read the creator's record, the configuration and every team file of the commit `HEAD` points at through `headBytes` of `build/git.mjs`. Its answer decides who owns a project's files: no record on `HEAD` makes the build a first build, and a team file missing from `HEAD` counts as one the project removed. So a failure of git must never read as a missing file.

## What git says

`git show HEAD:<path>` exits 128 both for a path the commit does not hold and for a repository git cannot read, so the exit code alone tells nothing. Git 2.51 says, on its last line of stderr:

- `fatal: path '<path>' does not exist in 'HEAD'`, for a path neither the commit nor the disk holds;
- `fatal: path '<path>' exists on disk, but not in 'HEAD'`, for one only the disk holds;
- `fatal: invalid object name 'HEAD'.`, on a repository with no commit yet;
- `fatal: bad object HEAD:<path>`, when the blob itself cannot be read.

These lines are translated under a non-English locale, so `headBytes` runs git with `LC_ALL=C` and without `LANGUAGE`.

## Why ls-tree checks a missing path

Git prints the first two lines whenever it cannot resolve the path, whatever the reason: with the tree of a folder on the way deleted, or the commit's own tree, `git show` says the path exists on disk but not in `HEAD`, which is not true. `git ls-tree -z HEAD -- <path>` reads the same trees and fails there (`error: Could not read <id>`, `fatal: not a tree object`), and answers nothing with exit 0 only when the path really is missing. So a show that names a missing path is followed by that ls-tree; when it fails the build stops with both lines, and when it lists the path the show's line stops it.

A submodule at a folder on the way (`.claude` as a gitlink) holds no files of this repository: show says the path does not exist and ls-tree lists nothing, so it reads as missing.

## What stays as it was

`gitBytes` still reads any failure as null: the comparison of a built branch (`compare/files/`) and the move of a live run (`live/runs/move.mjs`) read other refs with it, where null means absent.
