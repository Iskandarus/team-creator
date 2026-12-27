# The team on a kit

What a team gets from the [profile](../kit-contract.md#the-profile) of its kit: the sentences of its documents, its other files, the texts of its proposal and what its settings allow. What any kit must hold for that is in [the kit contract](../kit-contract.md).

## The documents of a team

`teamFiles` of `build/render/files.mjs` takes a profile `validProfile` read, and the shipped one when none is given. The build and the edit give the profile of the spec, and an edit renders the earlier version with the profile of the recorded spec. What is written for Claude Code alone and what every client shares is in [the targets of a team](../../docs/build/targets.md). `build/render/kit/value.mjs` turns the profile into the `kit` value of the templates, with `named.mjs` beside it for what a kit has under names of its own. The value tells the states of a capability apart:

- **Lacked** (`kit.lacks.<key>`): the documents name nothing of it, the document of its own is not written, and the table below says what stands instead.
- **Held by the default kit's own item** (`kit.own.<name>`): a sentence that names a command or a file of the default kit stays literal in the template, under the condition that the profile names exactly that item under the capability the sentence is about. `OWN` of `value.mjs` lists the items by capability; an item another capability names does not count, so an item two capabilities share gets an entry in each. What the agents are told of the archive of the decisions hangs on one file of `journal` alone, what they are told of the ledger of leftovers on another, and the part of the rule "Fix or known limit" the reviewer, the test designer and the testers name on one text of `review`: none is a row of the contract, so a kit without it stays fit, and no file of a team names it when the profile of the kit leaves it out; a kit named without a profile is read by the shipped one, so its team names all three. The build writes the project into the `add` of the ledger as the last part of `project.repository`, since the clean-up of the kit looks its entries up by exactly that name and passes over one under the display name. Every agent runs the two commands, the reviewer and the test designer too, whose files allow Bash for them beside the reads; `permissions.allow` gets no entry for either.
- **Held by another kit's item** (`kit.others.<key>`, its commands and its files as one phrase): a sentence of its own names them, the sentences of the default kit are left out, and the sentence of a kit that lacks the capability is not said, except for the questions to the owner, the exemptions and the notes of a task below. The command of `update` is named nowhere, as for the default kit; what a kit that has it brings is the section Kit files of the team's `CLAUDE.md`, and of `.claude/CLAUDE.md` beside a project's own: a change the project needs in a kit file is a kit task or the project's task. Its words on `autopilot-kit.lock.json` and the refusal stand only for the default kit's own `update`, in a kit whose files stand in the project (`kit.locksFiles`); another kit's section names its source and pin. The source is the one the spec names (`kitSource` of `context.mjs`), so a team on a fork named with no profile sends a kit task to the fork. It is written also for a kit that ships the rule as `.claude/rules/autopilot-kit.md`, since an owner may name an older tag; the creator never writes or records a path under `.claude/rules/`, because that kit refuses every install and update over a path the creator's record lists.
- **Held by both** (`kit.more`): the first item of a capability in `OWN` decides whose sentences stand in place, the default kit's when the profile names it and the other kit's when it does not, never both, since two first steps of a tester or two makers of a worktree contradict each other. What the kit has beside the default item is named once, as an addition, one line per capability in the section "What else the kit has" of `docs/workflow/team.md`.

The core, `start` and `tasks`, cannot be lacked, so each of its sentences is either the default kit's or another kit's.

| Capability | Not written when it is lacked | Said instead |
| --- | --- | --- |
| `update` | The section Kit files of `CLAUDE.md` and `.claude/CLAUDE.md` | - |
| `config` | - | `CLAUDE.md`: the limits without the name of the file, and one bullet for each exemption of the spec |
| `worktrees` | - | `docs/workflow/team.md`: tasks run one at a time in the main checkout. The author and the `fixer` work there on the branch the main chat names |
| `formCheck` | - | `CLAUDE.md`: the author and the reviewer check the form rules by reading; their agents and the `fixer` say the same, and the `fixer` skips a fix that a form rule would carry into a file its list does not name |
| `commitHooks` | - | `.claude/agents/reviewer.md`: the commit messages are checked by reading |
| `board` | - | `docs/workflow/team.md`: the task list is the state of the work |
| `roadmap` | - | `CLAUDE.md`: the order of the work is the order of the task list |
| `review` | - | `docs/workflow/team.md`: the Lead starts `reviewer` itself. `docs/workflow/autopilot/run-journal.md`: the Lead counts the rounds |
| `cloudChecks` | - | -, since the documents of the default team do not name the checks in the cloud either |
| `longRuns` | `docs/workflow/autopilot/relay.md` | - |
| `testers` | `docs/workflow/autopilot/testers.md` and the agent of every tester, also when the spec names some | `docs/workflow/team.md`: the cases are proven by the tests the checks run |
| `journal` | `docs/workflow/autopilot/run-journal.md` | `docs/workflow/team.md`: the Lead writes a lasting decision into `common.md` itself |
| `ownerQuestions` | `docs/ops/service.md` | `CLAUDE.md`: questions reach the owner in the chat, whatever channel the spec names. `docs/workflow/autopilot/relay.md`, when it is written: a question waits in the chat, and so does the work that needs its answer |

- **A kit that asks the owner in its own way** gets neither the sentences on the bot nor the ones on the missing service of the default kit. With the channel `bot`, `CLAUDE.md` and `docs/workflow/team.md` say that the questions of a run go through the kit and name its command. With the channel `chat`, `CLAUDE.md` has the same bullet as for a kit that lacks `ownerQuestions`, which is true of any kit, and `docs/workflow/team.md` says that the kit's own way is not used; on that channel a way to ask beside the default one stands among the additions as not used.
- **An autopilot run is described** in every team but one: the channel `chat` on a kit with the default `ask` step, whose autopilot asks only in the bot.
- **The exemptions from the form rules** stand in `CLAUDE.md` for every kit whose configuration file is not the default one, since they are the spec's own and true of any kit, and one with `exact` says that it is the path itself and not what is under it; the ones the build adds for files of the default kit are not among them.
- **A file of a kit that installs itself by its own command** (`install.way` `command`) is named `` `<path>` in the kit's repository ``, each one so, in every file of the team but the agents' and in the pull request, and `CLAUDE.md` says once that such a path belongs to the kit's source at its tag and that the project need not hold it there. A team on `copy` or `manifest` names the project's paths as before. A file the installer does put at the tree path is still named as the kit's, and `tasks.entry` keeps its fallback of printing the list when the file is no regular file after the install.
- **A team without worktrees** works in the main checkout, where the notes of the other tasks stay. So each branch has its own notes file, `.scratch/task-notes-<slug>.md`, which a task that waits for the owner finds again, and a change that is not of the task stays out of its commits. On a kit with the default relay, the Lead commits what a task left there, unfinished work too, before the relay starts.
- **The notes of a task stay out of git** by the default kit's `begin`, which excludes `.scratch/` in every worktree it opens. On any other kit, with worktrees of its own or with none, nobody can count on that: `docs/workflow/team.md` has the main chat add the line once, and the author, who may write only in its folders, checks the file with `git check-ignore` and reports when it is not ignored.
- **A team without a board** whose kit has testers keeps them: a task goes to the testers with no column for it. A team with a board and no testers keeps the columns of the testers in the list of states, since they are the board's words.
- **The agent files a version of the owner's kit ships** under `.claude/agents/` by its manifest are the kit's, never the team's: no role or tester may have one as its agent file, which stops the build and the edit before any write, the build writes none and lists none as written or kept, an edit never writes, changes or removes one, and the read of a team names none ([kit-contract.md](../kit-contract.md#the-installer-of-the-owners-kit)).
- **What a kit has `beyond`** goes into `docs/workflow/team.md` alone, as the profile has it. It is the text of another kit, so it is put in as a value, never read as a template, and never into `.claude/agents/`.
- **The long runs, the journal and the cloud checks of another kit** stand together in the section "What the kit does in a run" of `docs/workflow/autopilot.md`, since such a kit gets no `relay.md` and no `run-journal.md`.
- **The agents' files name no command of another kit, and of its files only its UX rules.** Their text is what every agent is told to do, so they point to `CLAUDE.md`, which names the kit's form check, and to `docs/workflow/autopilot/testers.md`, which names its step for a tester. What they take from such a profile is its word for a task and, in a project with a UI, [the paths of its UX rules](#the-ux-rules-of-a-kit).
- **The default team is recorded by its bytes** in `test/build/kit-profile/default-team.json`, the sha256 of every file of the model specs and the recorded runs. A change made to the default team on purpose records it again with `node test/build/kit-profile/default-team.mjs`, and the diff of the record shows which files of which team moved.
- **The names of a capability** that may not stand in the documents of a team without it are in `test/build/kit-profile/names.mjs`, and a new sentence about a capability adds its names there.

## The words of a kit

| Word | What the documents do with it |
| --- | --- |
| `task` of `tasks` | The documents call a task by it. `issue` says that the tasks are GitHub issues: the agents read them with `gh issue view`, and the test cases stand in the issue. A profile of a kit whose tasks are elsewhere gives another word, or none for "task" |
| `done` of `tasks` | How a finished task is marked in the task list, in code marks; "done" without it |
| The words of `board` | The states of the work, in the order of the profile. The sentences on the default board are said only when the words are those of the shipped profile, so a kit with the default `status` step and other columns gets its own columns |

- **The word for a task is used only when it is a word or two of Latin letters** (A to Z), at most 30 characters, so no letter of another script and none that nobody sees stands in an English file. Beside the plain paths of the UX rules it is the only text of another kit that reaches `.claude/agents/`, and a whole sentence there would be an instruction to an agent; any other value is read as no word.
- **The other texts stand in code marks**, which a profile's text cannot close, since it holds no backtick.
- **The test cases of a task that is not an issue** live in `docs/cases/<slug>.md` on the task's branch, written by the Lead before the work: a line of a task list has no room for a table, and the description of a pull request comes after the work. The owner's decision on an agreed case is written by the Lead into the same file, beside the case: there the reviewer looks for it, since it takes a case changed, loosened or removed without one as tampering. An added case is no tampering, since the Lead adds one for a bug found in the work. The folder gains a file with every task, so `CLAUDE.md` takes it out of the limit of files per folder, and the configuration of the default kit's loader exempts it from `folder-size`.
- **The mark of a finished task** in a task list that is a file of the project is the Lead's last commit on the task's own branch, after the review and before the owner is asked to merge, and the row of a roadmap that is a file leaves in the same commit, unless that file belongs to the task list too, where the mark stands in the row. Nobody writes to `main`, so the merge is what puts the mark there: `main` shows a task as done exactly when it is merged, the last task is marked too, and two branches never carry one mark. It is not the first commit of the branch, since a loop that reads the list in the checkout would take an unfinished task for a done one. A list or a roadmap counts as a file when the profile names a file under the capability, whatever commands stand beside it: a command that marks a task writes into that file, and after the merge nobody commits such a change to `main`. Only a list with commands and no file is marked after the merge.

## The UX rules of a kit

A project with a UI has UI tasks and a UX report on every kit; [the UX rules a kit declares](kit-description.md#the-ux-rules-of-a-kit) only add to what the report goes by. Nothing here is written for a project without a UI, whatever its kit has.

| Agent | Its part | What it is told |
| --- | --- | --- |
| `test-designer` | `cases` | To read `docs/ux/profile.md` and its part before a UI task |
| Each author of the UI, the roles the folders of `ux.folders` lie closest to, or every author without that field | `code` | The same |
| `reviewer` | `review` | The same, and in a team with no tester to write the UX report from the code |
| Every tester | `test` | The same, and to write the UX report |

- **The report** has one line per rule: `pass`, `fail` or `not checked` with the reason. The rules are the kit's and the 3 main scenarios of the profile on each platform. A UI task is not done while a rule is at `fail`; one at `not checked` with a reason holds nothing back. No agent is added for it.
- **A UI task gets its reporter whatever its size.** With testers it goes to them also when none of its cases is at their level, and with none it goes to `reviewer` also on the light path, since the report would be missing otherwise.
- **A path is the only thing taken from the kit**, its letters limited so that it cannot end its line, its code mark or a field of the front matter, and it holds no space. The front matter gets the name of the skill alone, the name of its folder, and no other text of the kit.
- **A kit that declares none**, or that its own command installs, gives the same team without the lines on the rules, and the pull request says under `### The kit`, on the default kit and in an edit too: `- The kit declares no UX rules of its own: the UX report goes by the 3 main scenarios of docs/ux/profile.md on each platform.`, the path in code marks

Known limit: the step `ready` of the default kit knows nothing of the UX report, so the Lead looks at it, as `docs/workflow/autopilot.md` says.

### The learned rules and the ways to check a platform

A project does not edit the files of its kit, so what a team learns about UX goes into files of the project, on every kit. A project without a UI gets none of them.

| File | What it holds at first | Who gets it |
| --- | --- | --- |
| `docs/ux/rules.md` | The form of a learned rule (the rule, why, a bad example, how to check) and no rule | Every team with a UI |
| `docs/ux/platforms/<platform>.md` | That no way is written down yet, and what a way must give | A team with a UI, for each platform of `ux.platforms` the kit declares no way to check |

- **Why a page at the start and not only a sentence.** An installer stops at a path the creator's record lists, and that of a manifest kit replaces a committed file the record does not list. So the page the creator wrote is safe from a later version of the kit that ships the same path.
- **Who reads and who writes.** The agents of the table above read the learned rules before a UI task, and the UX report goes by them too. Whoever finds a rule puts it into its report, and only the Lead writes it, and a way to check a platform, on the branch of the task, so the owner accepts it with the merge and no agent gets a tool or a right for it. A rule that would hold in any project is also a question to the owner: whether to propose it to the kit, named by its source.
- **What the kit says goes first.** Its instructions may give a form or a file of their own for a learned rule or a way to check a platform, and its own steps may read a rule in that form alone. The creator does not read them, so `docs/ux/rules.md` and `## UI tasks` of `docs/workflow/team.md` say for every kit that those go before the team's. The writer stays the Lead whatever the kit says, because the authors of a team may not write outside their folders.
- **How a platform is checked** is in `## UI tasks` of `docs/workflow/team.md`: the kit's file, or the project's page. While that page holds no way, a rule that needs the platform is `not checked`, with that reason. The pull request names those platforms: `- The kit declares no way to check android: the team finds a way and keeps it in docs/ux/platforms/.`, the names in code marks.
- **What the build and the edit do with them** is what they do with any file of the team: an untouched one is rewritten, or removed when the spec or the kit no longer needs it, one the project changed or removed stays so and is named, and one the project had before the team is kept with no hash.

Known limit: a file of these paths the project had before the team is in no record, so the installer of a manifest kit that ships the same path may replace it, in its own pull request.

Known limit: nothing checks that a way works, or that a tester can use it.

Known limit: eight or more platforms without a way pass the limit of 7 files in a folder; the project then adds an exemption for `docs/ux/platforms/`.

## The files outside the templates

"Own" means here that the profile names the default kit's item under that capability (`kit.own`).

| In the profile | What the team gets |
| --- | --- |
| `config` lacked or of another kit | No `autopilot.config.json`. The answers of the spec are still checked by the pinned loader, since the documents and the settings are made from them, and a refusal names the field of the spec and not the file. With `config.file`, [that file](../kit-contract.md#the-configuration-file-of-a-kit) |
| `commitHooks` without `.githooks/`, read at its path in the project | No `hooksPath` in the configuration, and `withHooksFolder` gives `.githooks/` to no role |
| `formCheck` lacked or of another kit, with the default loader | The loader takes no configuration without a form check: the kit's own first line the settings may allow, else the default one |
| `testers` lacked | No `testers`, no tester among `agents`, no `qa` and no `testCases.desktopPaths` |
| `roadmap` or `ownerQuestions` not own | No `.mcp.json`: its one server is the autopilot service's |
| `roadmap` lacked | The task template is "A piece of work" |
| Tasks that are not GitHub issues | No `.github/ISSUE_TEMPLATE/`, `docs/workflow/test-cases.md` with the cases in `docs/cases/<slug>.md`, and the exemption of that folder in the configuration |
| `tasks` without the default `ready` | The Lead ticks the list of the pull request and checks the tests of the cases itself |
| `worktrees`, `board`, `review`, `journal`, `longRuns`, `update` | Nothing: only the documents speak of them |

A profile with the default loader and no board is refused by the spec reader ([kit-in-spec.md](kit-in-spec.md)), so the build no longer reaches a team of that shape; the cases that render one through `teamFiles` directly, the board example of TC-kit-fallbacks-01 and TC-kit-own-files-02, stay as they are.

`service`, `worktrees`, `deviceCheck` and `project` stay in the configuration of a kit that lacks what they are for, since the default loader requires them; a kit without that loader has no such file, and its spec may leave the first two out.

**Whose seeds.** A seed is the kit's own, from the checked commit, when `install.seeds` names it, the kit is not installed by its own installer, and it has the default `ready` and keeps its tasks in GitHub issues. Otherwise the creator writes its own version (`build/render/kit/seeds.mjs`), because the documents of a team rely on the Done list of the pull request and on the table of the cases. Its version of `docs/workflow/test-cases.md` is the template `templates/workflow/test-cases.md`; for the default kit it gives the same bytes as the pinned seed, which the unit suite holds, so a seed that changes with a new pin shows there. A kit's own `test-cases.md` without the two lines the build fills in stops the build in one line before any write.

## The kit's files under .claude

The default kit ships files of its own under `.claude/`. In a project whose `.gitignore` ignores `.claude/*` git ignores them too, and the setup stops at a kit file the project ignores, so the build opens their places when it builds the team (`build/kit-lines.mjs`, `build/gitignore.mjs`):

- **The places come from the kit's own list of files**: the manifest of the version the team is written for, read over that version's files, the creator's own copy for the pinned tag. Each folder or file directly under `.claude/` that holds one gets the line `!.claude/<name>/` or `!.claude/<name>`, so a folder a later version adds is covered by a team built on it. Only a team on the default kit gets them; any other kit keeps the stop of its setup.
- **A line is added only when it is needed and helps**: git ignores a file of the kit there, `.gitignore` does not hold the line, and after the line git sees every file of the kit there. The lines follow the team's and are kept or taken back one by one, apart from the team's, in the same two `git check-ignore` calls.
- **No line shows git a private file.** The files the project has in the place are probed with the kit's, and a line after which git would see one it ignored is taken back: propose would name that file as an uncommitted change and stop over it. The setup then stops as before and names the kit's file. An owner with a private file in such a folder gets the line after all by naming the file in `.git/info/exclude` before the build, which keeps it out of git whatever the line shows. After a build that gave no line the owner first takes the lines that build added back out of `.gitignore`, or removes the file when the build created it, since the next build adds nothing to a `.gitignore` with an uncommitted change. A file another line keeps ignored, such as `.DS_Store`, does not keep the line out.
- **What the build cannot answer for gets no line**: a place where a file of the kit lies behind a link or in a submodule at any depth, since `git check-ignore` fails for a path inside one; one with a folder the user may not read (`EPERM`, `EACCES`; any other fault of the disk stops the build); and one with a file whose name holds `*`, `?`, `[` or a backslash, which git takes for a pattern and may call tracked. A submodule beside the kit's files, such as `.claude/skills/shared`, is not entered and does not keep the line out.
- **Propose names the way to keep a private file out of git.** The team's own lines have no such check, and a file may come into an opened folder after the build. When propose refuses over an untracked file that lies under a `!` line the build added and that git ignored before, its text also names `.git/info/exclude`. What git ignored before is asked of `git check-ignore` in a temporary folder that holds the project's ignore files with `.gitignore` as it was without the build's lines, so nothing of the project is written; when git cannot answer there, the text stays without the advice.
- Known limit: a private file put into an opened folder after the team is merged is seen by git, as any new file there is.
- Known limit: propose gives no advice while `.gitignore` itself holds another change the build did not make, since it then no longer knows the lines as the build left them. The advice does not help for a file a `!` line of the project's own `.gitignore` shows, nor for one whose name git reads as a pattern: the owner moves such a file out of the folder.
- Known limit: a `.gitignore` under `.claude/` the user may not read ends propose with the error of the system when it looks for the advice; nothing is committed.
- Known limit: when the spec moves to another kit between two builds of one proposal, the lines of the default kit's places stay, and the pull request still says the setup installs the files there.
- Known limit: an edit of a team writes no `.gitignore`, so a team built before gets no line, and a setup on a newer version that ships one more place stops there and names the file.

## The proposal of a team

The descriptions (`build/render/body.mjs`, `edit/body.mjs`), the commit messages (`build/render/kit/commits.mjs`), the form check (`build/form/check.mjs`) and the lines of `.gitignore` (`build/gitignore.mjs`) take a profile, and the shipped one when none is given; `build/propose.mjs` and `edit/propose.mjs` give the one of the spec the build kept. The sentences on the kit are in `build/render/kit/proposal.mjs`, those on the files of Claude Code in `build/render/targets/claude-code.mjs`. A kit is the default one here only when its whole profile is the shipped one.

| Place | For a kit that is not the default one |
| --- | --- |
| What changed | The files that are written, and no other |
| The kit, a section of its own | For a kit the spec names without a profile and the default one, the version the team is written for, `- The team is written for the kit <source> at <tag>, the commit <commit>, and the setup installs that version.`, each value in code marks, and what of its description this creator left out, `- Left out, since this creator does not know it:` and the places; for a kit a profile describes, the source and the pin, with the commit the check read for a tag; each form check command the settings do not allow, also one that starts the default check by another line than `node scripts/check-repo-form.mjs` and plain words after it, so one that starts a second command is named; the testers of the spec a kit without testers leaves out; the configuration files of the kit, which nobody writes, or with `config.file` that file, written from the answers or the project's and kept |
| The roles | No tester the kit cannot serve |
| Registering in the service, the Telegram bot | Only with the default `ask` |
| The form line | With the default form check, as in a fork, `The creator's own copy of the form check on this branch: ...`, since nothing of that kit was run. With no form check, or one of the kit's own, that no tool checked the form rules on the branch |
| Next | The kit is installed, and the team takes its first task from its task list |
| Commit messages | Nothing of the default kit; the message of `.gitignore` names the state folders, and only the default kit's names its places under `.claude/`, and the kit's own configuration has a commit of its own |
| Settings the kit needs | With `config.file` and a file the project already has there, each mapped key whose value in it is not the team's |

- **The checks of the project the settings leave out stand in a section of their own for every kit**, `The checks the settings do not allow`, right after `The kit` or after `The roles`: `build/render/permissions/left-out.mjs` names each check `entryOf` gives no entry, once, with the advice to put it into a script file. It is no row of this table, since the default kit has it too.
- **The rights of the agents the settings do not fully hold follow it in a section of a new team, for every kit**: which of them only the instructions hold, and which nothing holds. The testers a kit has no use for are not in it. [The settings of a built team](../../docs/build/team-settings.md#which-rights-the-target-holds) says what is held and why.
- **A form check that is not the default kit's is never run by the creator**, even when the project has the file: the proposal runs on the owner's machine before anyone there has read that code.
- **An edit keeps its commit for the configuration files** on a kit that has none, since it may remove those a corrected profile no longer names. The heading follows what went, and what else changed in the commit: `Remove the autopilot kit configuration`, or `Remove the autopilot kit configuration and update the roadmap server`.
- **An edit names every file it removes.** The agent of a dropped role or tester stands beside that role, and any other file, such as the run journal's guide on a kit that now lacks the journal, under "Files of the team the new spec no longer has".
- **An edit that removes the issue templates**, since the tasks are no longer GitHub issues, says so in the heading of its commit: `Update the pull request template and remove the issue templates`.
- **What a profile brings into a description stands in code marks**, which it cannot close. A commit message takes only the state folders.
- **The texts of the default kit are recorded by their hashes** in `test/build/kit-profile/proposal/record.json`; a change made to them on purpose records them again with `node test/build/kit-profile/proposal/record.mjs`.

## What the settings may allow

`.claude/settings.json` of a team decides what its agents run without asking the owner, and a profile is a claim by whoever wrote it. So a profile gives the settings as little as it can (`build/render/settings.mjs`, `build/render/kit/form-check.mjs`).

- **The two checks of the default kit**, `scripts/form/check-commit-messages.mjs` and `scripts/check-repo-form.mjs`, are allowed with any argument when the profile names them under `commitHooks` and `formCheck` and the kit is not installed by its own installer. This goes by the item, whatever the source of the kit: in a kit from another source the file is that kit's code, which can do without an argument all it can do with one, so a fixed line would hold nothing back.
- **Of another kit only a command under `formCheck`**, because the agents run no other command of a kit themselves. Nothing of any other capability, of `install` or of `beyond` reaches the settings.
- **The entry is the exact line**, with no `*`, so another argument is asked about.
- **The words are plain**: split at single spaces, each has only letters, digits and `_ . / = @ , + -`. That leaves out wildcards, quotes, variables, substitutions, pipes, redirections, a second command and a placeholder.
- **The program is the kit's own proven file**: `./` and the path of `held`, or `node`, `python`, `python3`, `bash` or `sh` with exactly that path as the next word, so no option such as `-e` or `--import` stands before it. The path without `./` counts only when it holds a `/` and no `=`: a shell looks a bare name up among the installed programs, so a kit with a file named `gh` would get the real one, and it reads `A=b/c` as a variable before another command. After `bash` or `sh` the path must hold a `/` too: a shell given a bare name that is not in the current folder looks it up in `PATH`, so `bash npx -y <package>` in a kit that names a file `npx` would start the installed one. `node` and `python` look nothing up in `PATH`. `node inspect` and `node debug` start a debugger on the next word, whatever file has that name.
- **No word is `merge`, `push` or `force`**, in any case, also after dashes, a dot or a slash, and also as the start of a longer word at a sign, such as `--force-with-lease` or `--push=all`.
- **The kit is installed by `manifest` or `copy`**, where the path of `held` is the project's, under `into.to` for a kit [copied into another folder](../kit-contract.md#a-kit-copied-into-another-folder). Its own installer may put the file anywhere.
- **A command that does not pass is left out**, which is no refusal of the kit: Claude Code asks the owner when an agent runs it, and the team's pull request names it.
- **The deny list is the same for every kit**, and no field of a profile adds to it or removes from it.

**What this cannot stop.** An allowed script of the kit can do anything its author wrote, a merge included: the deny list reads the command line, not what a script does. With `copy`, the spec's reader refuses an item of any capability or of `beyond` that `install.files` does not copy, whether a command or `files` names it, so every script the settings allow is one of the kit's own files and not a path the project may fill with something else. A folder, such as `.githooks/`, passes with one file inside it copied, since no line of the settings runs a folder. The owner sees the entry in the team's pull request, which names the kit, and merges it or not.
