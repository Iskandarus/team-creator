# Lessons: tests and proof

Test cases, regression tests, tampering, offline tests, gates and evidence. Scope words and source kinds are in [the README](../README.md).

## Test cases

| ID | Scope | Lesson | Why | Source |
| --- | --- | --- | --- | --- |
| TST-01 | all | Test cases are written into the issue before the work; in a team someone other than the author proposes them and the Lead writes them in. | An author tests what it built rather than what was asked, and cases written after the code fit the code. | CLAUDE.md rule |
| TST-02 | all | A case is a row: an ID `TC-<slug>-<nn>`, a kind (happy, edge, error), a level, Given / When / Then with concrete values (codes, texts, counts), and the acceptance criteria it covers. | "Works" cannot be checked; a value can, by a script and by a reviewer. | workflow doc |
| TST-03 | all | 2 to 5 cases per task, at most 6; one case per behaviour, inputs that behave alike as one case with an Examples list. | Needing more means the task is too big and is split. | workflow doc |
| TST-04 | all | Every criterion is covered by a case; every task with cases has a happy case and an edge or error case, and an edge or error case has a reason (a plausible bug, or a criterion names it). | A category filled for its own sake adds tests nobody needed. | workflow doc |
| TST-05 | all | A case describes behaviour, not implementation: no private names, nothing a reasonable refactoring would break. | A case tied to structure blocks the refactoring it should survive. | workflow doc |
| TST-06 | all | The level of a case follows what it needs: `unit` runs offline in the normal suite, `integration` needs a real dependency and runs by name, and each device or tester level names the device that checks it. | The level tells the gate which cases need a test and tells the Lead which tester to start. | workflow doc |
| TST-07 | all | A task with no behaviour to test (docs, design, configuration) says `None (<reason>)` and gives each criterion a `Verify:` line: a command, a file that must exist or a manual step. | It keeps the rule "every criterion has evidence" without inventing tests. | workflow doc |
| TST-08 | all | An agreed case changes only by the owner's decision, recorded on the issue; a removed case is struck through and keeps its ID, IDs are never reused, and a new case for a bug inside the criteria takes the next number with its test written first. | Cases are the contract with the owner; an author, reviewer or tester who loosens one changes the contract alone. | workflow doc |
| TST-09 | all | An author who thinks a case is wrong implements it as far as it can and reports it under Deviations. | The Lead takes it to the owner; a silent change would hide the question. | workflow doc |
| TST-10 | all | Tasks that touch one contract (a table, a failure kind, a route) expect the same behaviour; a later task that changes it on purpose updates the earlier case with the owner's word. | Two tasks with different expectations of one contract both pass and the product breaks. | workflow doc |

## Tests that prove something

| ID | Scope | Lesson | Why | Source |
| --- | --- | --- | --- | --- |
| TST-11 | all | A test's name starts with its case ID, so a gate refuses a unit or integration case with no test, and a reviewer finds each case by its ID. | The link between the contract and the code is checked by a script, not by trust. | workflow doc |
| TST-12 | all | The ID starts the string literal of the test name; an ID added in the middle of a name was not found by the gate. | The gate reads the start of the literal, as any simple matcher would. | Lead review |
| TST-13 | autopilot | The configuration lists every folder that holds tests, a second app's integration folder included. | A case's test was not found because its folder was missing from the list. | Lead review |
| TST-14 | all | A regression test is checked against the old code: undo the fix, watch the test fail, put the fix back. | Review rounds kept finding new tests that held on the old code too, which promise nothing. | CLAUDE.md rule |
| TST-15 | all | When the cases pass on the old code too, the cause of a reported bug is not proven: add timestamped log lines at each step and say in the pull request that the cause stays open until the check reads them. | A fix argued from a guess passed every test while the owner's report was never reproduced. | Lead review |
| TST-16 | all | A fake behaves like the real thing up to the point under test. | A fake that never reported progress kept a stall test from ever reaching the phase it named. | Lead review |
| TST-17 | all | Measure before diagnosing: a probe proves a state is reachable (an odd window size, a banner shown) before a fix is argued; probes live in the test folder for the run and are deleted. | A probe at a short window found an overflow nobody had thought of; a threshold measured without the banners was wrong. | Lead review |
| TST-18 | all | Wait on the condition, never on a fixed delay; a threshold that depends on machine speed is set low enough to pass under a parallel suite and still fail the old code. | Fixed waits and speed thresholds flaked under load. | Lead review |

## Tampering and code that exists only for tests

| ID | Scope | Lesson | Why | Source |
| --- | --- | --- | --- | --- |
| TST-19 | team | The reviewer scans the diff itself, not the author's report, for tests bent to pass: new skips, an exact match turned into `contains`, a wider tolerance, a longer timeout, changed fixtures of other tasks, new lint ignores, changes to CI. Every hit is at least medium. | Rounds found a tolerance widened past the board limit and an exact text turned into a partial match. | Lead review |
| TST-20 | all | Product code that exists only for tests (a default, a compatibility shim, a method only test seeds call) is removed, and the tests move to the real entry points. | It came up in two review rounds of a service task and again in the app; it keeps dead paths alive and tests a path users never take. | Lead review |
| TST-21 | all | Removing code never removes the only test of a state the source still draws or requires; the test is redone from the new source. | A redraw deleted the geometry tests of states the new boards still showed. | Lead review |

## Offline tests, temp files and checks

| ID | Scope | Lesson | Why | Source |
| --- | --- | --- | --- | --- |
| TST-22 | all | The normal suite stays offline and machine-independent: no network, no real account, no live backend, faked time; anything live goes to a named integration folder whose header says what it needs and what it proves. | A suite that needs the network fails for reasons that are not bugs and cannot run in a gate. | CLAUDE.md rule |
| TST-23 | all | A test leaves the temp folder as it found it, passed or failed, and the gate fails on a leftover. | Killed runs left folders that agents were then not allowed to delete, and the owner cleaned them by hand. | run journal |
| TST-24 | all | The form check reads only the files git knows, so it runs after the commit; a clean result from before a commit is no evidence. | Two authors reported the check clean while it failed for the reviewer on the same branch. | Lead's memory |
| TST-25 | autopilot | Before handing out tasks the main branch is checked green once per commit; a red main stops the run and tells the owner. | A task built on a red main cannot tell its own failures from the old ones. | workflow doc |
| TST-26 | autopilot | The gate before the owner refuses in a fixed order: the pull request not open or in conflict, a head without the current main, an unticked item in the description, a case with no test, failing checks. | The cheapest refusals first, and the same answer every time. | workflow doc |
| TST-27 | all | After a rebase a conflict or a new failure is classified before anything changes: a bug of this task, a bug of code merged earlier, a brittle test (fixed keeping every expectation), or a contradiction between requirements (asked). | Fixing a failure before knowing whose it is changes the wrong code. | workflow doc |
| TST-28 | all | Tests that wait on loading can flake when the machine is busy; keep full runs few while a gate runs, and rerun a refused gate when the machine is quiet. | A gate failed on a timing test while three suites ran at once. | run journal |
| TST-29 | autopilot | Tests of the automation run offline against a fake service on a local port, stand-ins for the git host CLI and device tools, and a temporary home folder. | Nothing in a test may reach the tracker, the bot or the live service. | workflow doc |

## Evidence from testers

| ID | Scope | Lesson | Why | Source |
| --- | --- | --- | --- | --- |
| TST-30 | devices | A change that writes data passes only when every place it writes agrees (the screen, the external store, the backend rows); "not checked directly" is never a pass. | A screen that says Finished proves nothing about the rows behind it. | workflow doc |
| TST-31 | devices | The cheapest evidence first: text and state from a UI dump or the log, screenshots saved as files and opened as images only to judge a look. | Images cost far more tokens than text and say less about state. | workflow doc |
| TST-32 | devices | A tester's report is short (about 40 lines): a table of case, verdict and evidence path, the bugs found outside the cases, and what was put back on the device. | The Lead triages many reports; long output stays in files. | workflow doc |
| TST-33 | devices | A device integration test that uninstalls the app at its end removes the signed-in session with it; run one only with the owner's word, and always name the device, since a tool with none named picks the only device connected. | A run on the Lead's brief lost the owner's session on the emulator, and a build test meant for the desktop went to the emulator. | owner's correction |
