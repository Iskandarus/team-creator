# Lessons: the owner's machine, devices and external services

What the team learned about running on the owner's own machine (Windows here), driving devices and depending on hosted services. Scope words and source kinds are in [the README](../README.md).

## Files, processes and permissions

| ID | Scope | Lesson | Why | Source |
| --- | --- | --- | --- | --- |
| HOST-01 | all | Temporary files go only into the session's scratchpad or the worktree's ignored `.scratch/`, and whoever made them removes them in the same run. | The permission check refuses a deletion an agent cannot show the owner's word for, so leftovers outside those places fell to the owner, session after session. | run journal |
| HOST-02 | all | A test or tool process that outlives its run is a bug to report with its command line, and an agent stops what it started (a test runner, a build daemon, a browser with its profile, a container engine, a terminal). | Hung test runs held worktree folders for days, and stopping them was refused to the Lead. | run journal |
| HOST-03 | windows | A worktree cannot be removed while any process holds a file in it, the Lead's own shell standing in it included; move the shell out before the merge and stop the task's processes. | About thirty dead worktree folders piled up after merges whose cleanup failed with "Permission denied". | run journal |
| HOST-04 | windows | Long paths: set `core.longpaths`, keep the worktree folder short, and remove folders git no longer knows with `rm -rf`, which handles long paths. | Build trees inside nested worktrees passed the Windows path limit and `git worktree remove` gave up. | Lead's memory |
| HOST-05 | windows | A file that differs only in CRLF line ends counts as unchanged in any check that compares files. | Git on Windows rewrites line ends, and a kit update refused files nobody had edited. | owner's decision |
| HOST-06 | windows | Pass text with spaces to a command on stdin or through a file: the steps run commands through the Windows shell, which splits such an argument; in Git Bash set `MSYS_NO_PATHCONV=1` before a command that takes a device path. | A pull request body passed as an argument arrived in pieces, and a device path was rewritten into a Windows one. | workflow doc |
| HOST-07 | windows | A process that must outlive or end with another is started detached and recorded, and left-over trees are swept by record at the next start. | Windows does not end the children of a killed process, so a killed relay left its session running in a window. | measured |
| HOST-08 | all | Undocumented behaviour of a tool that the scripts rely on gets a live check, run again after every update of that tool. | The ceiling that kills background agents is an undocumented variable and can change with any release. | workflow doc |

## Sharing the machine with the owner

| ID | Scope | Lesson | Why | Source |
| --- | --- | --- | --- | --- |
| HOST-09 | all | The machine is the owner's too: keep full test runs few and their parallelism modest, run one emulator, and let a reviewer run only the tests the change touches. | The owner complained of the CPU load of parallel full suites and of a second emulator. | run journal |
| HOST-10 | all | Keep the system drive free: large payloads and temporary parts of big-file checks go to another drive (the temp variables pointed there for that run), and the emulator image lives there too. | Big-file checks write gigabytes of parts, and the system drive ran low during them. | owner's decision |
| HOST-11 | windows | When the owner's build and the build under test share an executable name, stop the test build by its process id, never by image name. | Killing by name would close the owner's running app. | run journal |
| HOST-12 | windows | Avoid elevated consoles in checks: they need the owner's UAC answer, and an elevated console can take a tester's simulated keystrokes. | A console once took a title and a path typed for the app, with Enter. | run journal |
| HOST-13 | all | Simulate offline only for the build under test, never with a machine-wide rule that also cuts the owner's apps. | An outbound firewall rule for a test cut the owner's release app from its backend for that time. | run journal |
| HOST-14 | devices | Debug and release builds keep separate local data, so testers work beside the owner's release app; a tester never closes, restarts or pauses the owner's app while it works. | One shared data folder meant every test run could break the owner's real data and session. | owner's decision |

## Devices

| ID | Scope | Lesson | Why | Source |
| --- | --- | --- | --- | --- |
| HOST-15 | devices | Every device has one owner role: the testers' emulator and an author's emulator have their own serials, and every command names its serial. | A command with no serial went to whichever device was connected. | workflow doc |
| HOST-16 | devices | No restart of the testers' emulator and no change of its configuration without the owner's go, since a restart can sign the app out and only the owner can sign in again. | A restart signed the debug app out of its library and stopped every device check until the owner was back. | owner's decision |
| HOST-17 | devices | Start the emulator with an explicit DNS server for long transfers. | Its default resolver dropped during a long upload while the machine's network was fine. | owner's decision |
| HOST-18 | devices | A desktop tester may change the display scale for a check and puts it back right after. | Scale bugs show only at 150%, and the owner works at 100%. | owner's decision |

## Hosted services

| ID | Scope | Lesson | Why | Source |
| --- | --- | --- | --- | --- |
| HOST-19 | all | Hosted CI is not relied on: a task is checked by local runs, and a CI result is never a condition of done. | The account's CI minutes run out often. | owner's decision |
| HOST-20 | team | The git host's GraphQL limit can run out in a busy session: steps read the limit, name the reset, and the team waits for it with a background wait; the reset can come minutes after the named time. | A run stopped twice in a day on the limit, and the named reset freed it about ten minutes late. | run journal |
| HOST-21 | team | When the board cannot be read, steps that move one card run in their fixed order only; a step out of order can skip its record. | During a spent limit one step answered ok without the board and the round it should have recorded was lost. | run journal |
| HOST-22 | all | A gate that fails on a network timeout to the git host is run again, not diagnosed. | Fetches timed out while the host was briefly unreachable. | run journal |
| HOST-23 | all | Keep the source of anything important (the design, the roadmap, the decisions) in files or a service the owner controls, not in a free plan of a third-party tool. | A design tool's free days ran out mid-project, and its boards could no longer be drawn or exported. | owner's decision |
| HOST-24 | backend | An agent asked to work on a live server says what it will run before any hard-to-reverse step (deleting data, a restart while a run is live, a redeploy), even where the owner allows commands there. | The owner allows the work's commands but not surprises on the live system. | Lead's memory |
