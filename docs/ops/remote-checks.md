# Checks in the cloud

The unit suite of this repository runs in a one-off container on AWS Fargate Spot, so `baseline`, `checks N` and `ready` do not wait for the processor of the owner's computer. How the modes, the `remote` section and the names of the account work is the kit's reference, `.claude/skills/autopilot/references/remote-checks.md`; this page says what that means here. `checks.runOn` is `hybrid`, and `remote` holds only the entry `main` of the machine's `cloud-accounts.json`, the image, the cpu and the memory. No name of the account is written in this repository, and a test fails when one gets in.

## Which check runs where

| Check | Mark | Where | Why |
| --- | --- | --- | --- |
| `check-repo-form` | none | this computer | the form check is always local, takes seconds and reads the files git knows |
| `unit suite (this computer only)` | `local`, `shared` | this computer, only for the changes below | it runs the eleven test files below, which cannot pass in the container or prove their point only on Windows |
| `paths outside the check of this computer` | `cheap` | this computer | it does nothing; see When the check of this computer runs |
| `unit suite` | none | cloud | the whole suite, `node scripts/test.mjs`, which needs only the committed files and fetches the kit itself |

The container unpacks the archive of one commit on Linux: no `.git` of this repository, no `.kit/` and nothing git ignores. A test that needs one of those either holds in both places or stands in the local check. The suite in the cloud runs these eleven files too, where they skip or hold, so every change runs every test that can run there.

## When the check of this computer runs

The form check and the suite in the cloud are in `checks.always` or are the form check, so they run for every change. The check of this computer is the one check of an area of `checks.areas`, whose `folder` is the root, and `ready` and `checks N` choose it only when a changed path matches the area's `paths`:

- anything under `setup/` or `edit/`, and `autopilot.config.json`;
- the eleven test files themselves;
- their helpers under `test/edit/` and `test/setup/`: every `*support.mjs` there, `test/setup/fake-gh.mjs`, `test/setup/kit-check/named-kit.mjs`, `test/setup/kit-check/tree.mjs` and `test/setup/named-kit/hooks/`.

A file added to the check's `run` is added to the area's `paths` too, and so is a helper it imports that none of these lines match. `baseline` on `main` runs the checks of every area, this one among them.

The second area, `paths outside the check of this computer`, names every other folder and file of the repository and holds a `cheap` check that does nothing. The kit lets the gate of `ready` stand for `baseline` only when every changed path belongs to an area, so without it each merge of another change would be followed by a `baseline` that runs the check of this computer. A new folder or file at the root is added to one of the two areas; until then a change of it is followed by a full `baseline`.

Known limit: a Windows fault that comes from `build/`, also from `build/git.mjs` and `build/branch.mjs`, which setup and edit use, is not seen by this check; nor is one from any other path the lines above do not match, `scripts/`, `test/support.mjs` and the helpers under `test/build/` among them. These folders are the owner's choice, so that other changes do not wait for this computer.

The check takes a shared place of the machine's queue: it starts beside the shared and short runs of other sessions and still waits for an exclusive one. Its `timeoutMinutes` is 60, since on a loaded computer runs have been ended after 37 to 38 minutes with no red test.

| Test file | Why it stays here |
| --- | --- |
| `test/edit/record.test.mjs` | asserts the commit of the creator's own clone, and the archive has no `.git` |
| `test/edit/faults/git-calls-first.test.mjs` | the same |
| `test/setup/named-kit/undo.test.mjs` | two tests need Windows: the short name of a file and a file system that ignores case |
| `test/setup/register/health.test.mjs` | needs the add-project scripts of the service, which only `fetch.mjs --add-project` brings |
| `test/setup/command-kit/instructions/flags-many.test.mjs` | the undo puts back the index flags of 2003 files, whose paths pass the 32,767 characters Windows allows on one command line; it holds on Linux too, but fails only on Windows when the paths go on the command line |
| `test/setup/command-kit/modes/many-files.test.mjs` | the setup gives 2002 files the mode of a file that runs and 2000 the mode of one that does not, whose paths pass the 32,767 characters of one Windows command line; it holds on Linux too, but fails only on Windows when the paths go on the command line |
| `test/setup/command-kit/modes/switch-back.test.mjs` | only Windows keeps no mode of a file that runs on disk, so that the file the kit commit holds at 100755 reads as changed with `core.fileMode` true and the undo's switch back to main proves its point only here; it skips elsewhere |
| `test/setup/copied-into/on-disk/in-the-way.test.mjs` | only Windows reads a path under a file as absent and fails the copy with a raw EEXIST, so the stop at a file in the way proves its point only here; the hard link of an NTFS file and its kept time of change are checked here too, its kept mode in the cloud on Linux |
| `test/setup/copied-into/on-disk/beside-devices.test.mjs` | git for Windows refuses a device name of Windows with spaces before its extension and the console devices, which git on Linux takes, so that a name which only starts with or holds one (`con x.txt`, `conin$x`, `clock$`) still lands in the kit commit proves its point only here |
| `test/setup/copied-into/on-disk/case-clash.test.mjs` | only on Windows is a project path that differs in case from the kit's the kit's own path, so that the case line comes before the other-bytes, file-in-the-way and link lines and before the silent overwrite of the project's file proves its point only here; the cloud on Linux proves the stop itself, where the kit's file would be written beside the project's, and runs the one example that needs both names on disk |
| `test/setup/flagged/names.test.mjs` | only on Windows does a flagged file whose name differs in case from the kit's count as the kit's own path, on disk and deleted from it, and does an undo have to put back a tracked file that a path the install wrote names in another case; the cloud on Linux proves that there the two are two files |

The tests gated by a variable (`test/rebuild/facts.test.mjs`, `test/runs/facts.test.mjs` and the files under `live/`) skip in both places and are not part of either check.

## The image

The checks start from the shared image `autopilot/autopilot-kit:2`. It is the image the kit ships for a Node project with no dependency (Node 22, git, the entrypoint, the user `node`), kept in the registry of the owner's account by the kit's own project, so this repository builds, pushes and creates nothing. The tag is `2`.

A project needs an image of its own only when its checks need something the shared one lacks, a tool or a library. Then the project builds one from the kit's recipe, names it `autopilot/team-creator:<tag>` in `remote.image` and says so on this page; until then the shared one is used, and a change of its tag by the kit's project is a change of `remote.image` here.

## Size

The container has 8 vCPU and 16 GB (`cpu` 8192, `memory` 16384). The unit suite has `timeoutMinutes` 60, since on a loaded computer it ran out of the default 30 with no red test.

## When the cloud gives no verdict

A `refused` answer is no verdict: the machine's names file is missing or wrong, AWS refused a call, or no task started in time. In `hybrid` the gate then runs the suite on this computer, and the answer names the check and its reason in `remote.fellBack`. A reason that begins with `cloud-accounts.json:` is for the owner to put right on this computer.

## Turning the cloud off

Set `checks.runOn` to `"local"` and keep the `remote` section: every heavy check then runs here, each in a cpu place of its own. Set it back to `"hybrid"` to return; the records of `checks N` and the green commits stay. The steps read their settings from the main folder, not from the worktree they run for, so before a branch is merged a plain `checks` or `ready` of its task still runs here, and the first gate in the cloud is `baseline` on `main` after the merge.

## Reading a log

A run hides the names of the account in its answers and logs, but a log is read for them before it is copied into a pull request, an issue or a comment. The output of `resources.mjs list` names the account and is never copied.
