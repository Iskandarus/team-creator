# Reading a file of HEAD

The build and the read step read the creator's record, the configuration and every team file of the commit `HEAD` points at through `headBytes` of `build/git.mjs`. Its answer decides who owns a project's files: no record on `HEAD` makes the build a first build, and a team file missing from `HEAD` counts as one the project removed. So a failure of git must never read as a missing file.

## What git says

`git show HEAD:<path>` exits 128 both for a path the commit does not hold and for a repository git cannot read, so the exit code alone tells nothing. Git 2.51 says, on its last line of stderr:

- `fatal: path '<path>' does not exist in 'HEAD'`, for a path neither the commit nor the disk holds;
- `fatal: path '<path>' exists on disk, but not in 'HEAD'`, for one only the disk holds;
- `fatal: invalid object name 'HEAD'.`, on a repository with no commit yet, and on a branch ref git cannot read (see below);
- `fatal: bad object HEAD:<path>`, when the blob itself cannot be read.

These lines are translated under a non-English locale, so `headBytes` runs git with `LC_ALL=C` and without `LANGUAGE`.

## Why ls-tree checks a missing path

Git prints the first two lines whenever it cannot resolve the path, whatever the reason: with the tree of a folder on the way deleted, or the commit's own tree, `git show` says the path exists on disk but not in `HEAD`, which is not true. `git ls-tree -z HEAD -- <path>` reads the same trees and fails there (`error: Could not read <id>`, `fatal: not a tree object`), and answers nothing with exit 0 only when the path really is missing. So a show that names a missing path is followed by that ls-tree; when it fails the build stops with both lines, and when it lists the path the show's line stops it.

A submodule at a folder on the way (`.claude` as a gitlink) holds no files of this repository: show says the path does not exist and ls-tree lists nothing, so it reads as missing.

## Telling no commit from a broken branch ref

`fatal: invalid object name 'HEAD'.` is also what git says when the ref of the branch HEAD names is there but cannot be read: a loose ref of garbage or of 0 bytes, a symbolic ref to such a ref or to itself, or a bad line in packed-refs. Read as no commit, it would make the build a first build over a project whose main holds the record, and overwrite that record. So `headBytes` takes the line as no commit only when three answers of git agree:

- `git symbolic-ref -q HEAD` names a ref. It follows a chain of symbolic refs as git does and fails (`fatal: No such ref: HEAD`) on a ref it cannot read and on a loop; any failure, a detached HEAD included, stops.
- `git show-ref --exists <ref>` exits 2, the ref is missing; 0 or any other exit stops.
- `git for-each-ref --format=%(refname)` exits 0, prints nothing on stderr and does not list the ref. A lookup of one ref in a sorted packed-refs passes over a line it cannot parse, so `not-a-hash refs/heads/main`, `<hash> refs/heads/main extra` or a line ending in a carriage return reads as a missing main to the first two checks once packed-refs holds more than that line. The full listing reads every line and fails (`fatal: unexpected line in .git/packed-refs: ...`) or warns (`warning: ignoring ref with broken name ...`).

A zero hash, a hash of a missing object and a detached HEAD at one never get here: `git show` says the path does not exist in `HEAD`, and the ls-tree above stops them.

Every check goes through git, never through the files under `.git/refs`: in a linked worktree `.git` is a file, and a reftable repository has no loose or packed ref files, so a check of files would read a broken ref as missing. A stop says `git show failed: <git's line>; <the check and its last line>`.

The stop is the safe side. A git older than 2.43, which has no `show-ref --exists`, stops even a valid first build on a repository with no commit, and so does a warning of `for-each-ref` about any other ref, trace output a `GIT_TRACE` variable sends to its stderr, a dangling symbolic ref in HEAD's own chain (main naming a missing branch makes `for-each-ref` warn about main), or any warning git prints on every command, such as one about an unreadable global config file. A branch with a commit never runs these checks.

## What stays as it was

`gitBytes` still reads any failure as null: the comparison of a built branch (`compare/files/`) and the move of a live run (`live/runs/move.mjs`) read other refs with it, where null means absent.
