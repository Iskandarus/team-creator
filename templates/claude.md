# Working on {{project.name}}

{{project.summary}}

- [README.md](README.md) - what the project is and the rules of the product that must not be broken. Read it before the first change.
- `docs/` - the decisions behind the project and the workflow. Read the part you are about to change before changing it.
{{#if kit.others.tasks}}
- The task list ({{kit.others.tasks}}) - the open and the finished work.
{{/if}}
{{#if kit.has.roadmap}}- The roadmap{{#if kit.others.roadmap}} ({{kit.others.roadmap}}){{/if}} - the order of the work, one row per open {{kit.task}}{{#if kit.own.queue}}{{#if owner.bot}}{{#if kit.own.ask}}, kept in the autopilot service ([docs/ops/service.md](docs/ops/service.md)) and read with the `roadmap` MCP server of `.mcp.json`{{/if}}{{/if}}{{/if}}.{{else}}- The order of the work is the order of the task list.{{/if}}{{#if kit.own.status}} The status of every {{kit.task}} is on the GitHub Project board of `{{project.board.owner}}`{{#if kit.own.config}} whose number `project.number` of `autopilot.config.json` holds; the setup after the team's merge takes the board that number names, or creates one and writes its number{{/if}}.{{/if}}{{#if kit.others.board}} The state of every {{kit.task}} is kept by the kit ({{kit.others.board}}).{{/if}}
{{#if kit.namesRepository}}
- The kit is installed by its own installer, which puts its files where it chooses: a path named as in the kit's repository is one of `{{kit.source}}` at `{{kit.pin}}`, and this project need not hold it there.
{{/if}}

This file holds the rules of the work and the traps that are easy to fall into. A new rule is one bullet here; its argument goes to `docs/`.

## Modes

- **A chat works alone by default.** It {{#if kit.own.open}}opens the task with `node scripts/autopilot/skill.mjs begin <{{kit.task}}> <role>/<slug> --here`{{else}}takes the {{kit.task}}, makes its branch `<role>/<slug>` from an up-to-date `main`{{/if}}, works and commits on that branch in the main folder, {{#if kit.lastCommit}}where its last commit {{kit.lastCommit}}, {{/if}}opens the pull request by the template and gives the owner its link. After the merge {{#if kit.own.doneHere}}`node scripts/autopilot/skill.mjs done-here`{{else}}it{{/if}} brings the main folder back to `main`{{#if kit.markedAfter}}, and the {{kit.task}} is {{kit.markedAfter}}{{/if}}.
- **The team works when the owner asks.** The team is the Lead (the main chat) with the subagents of `.claude/agents/`; its rules are in [docs/workflow/team.md](docs/workflow/team.md){{#if autopilotRuns}}, and an autopilot run ({{#if kit.own.skill}}the `autopilot` skill{{else}}{{kit.others.start}}{{/if}}{{#if kit.own.relay}} or the relay{{/if}}{{#if kit.others.longRuns}}, for a long run {{kit.others.longRuns}}{{/if}}) is described in [docs/workflow/autopilot.md](docs/workflow/autopilot.md){{/if}}.
{{#if owner.bot}}
{{#if kit.own.ask}}
- **Questions reach the owner in the Telegram bot** of the autopilot service during a run, with options as buttons; a chat working alone asks in the chat.
{{/if}}
{{#if kit.others.ownerQuestions}}
- **Questions reach the owner through the kit** during a run ({{kit.others.ownerQuestions}}), with the options and a recommendation; a chat working alone asks in the chat.
{{/if}}
{{else}}
{{#if kit.own.ask}}
- **Questions reach the owner in the chat**, with the options and a recommendation; nothing goes to a bot.
{{else}}
- **Questions reach the owner in the chat**, with the options and a recommendation; the work that needs the answer waits for it.
{{/if}}
{{/if}}
- **Merging:** only the owner merges. {{owner.merges}}. Nobody else merges, and nobody writes to `main` directly.

## Language

- **Everything that goes into git is English**: code, identifiers, comments, tests and their names, docs, scripts, commit messages, {{#if kit.inIssues}}branch names, pull requests and issues{{else}}branch names and pull requests{{/if}}.
{{#if owner.english}}
- **The owner reads English**: questions, plans and reports are written in English too.
{{else}}
- **{{owner.language}} is for people, outside git**: the chat with the owner, plans, reports and questions are written in {{owner.language}}. User-visible text of the product in {{owner.language}} lives only in its strings files, never typed into code.
{{/if}}

## Rules of the work

{{#if form.strict}}
- **Only characters that can be typed on a keyboard** in anything the repository carries: no em dashes, curly quotes, ellipsis or arrow glyphs.
- **File length: 200 lines is the target, 300 is fine, 350 is the ceiling.** Past that, split, and name the new file for what it holds.
- **At most 6-7 files per folder.** A folder that grows past that is split into subfolders by meaning. Splitting a folder never means merging files.
{{else}}
- **The form limits are this project's own**{{#if kit.own.config}}, as the form section of `autopilot.config.json` sets them{{/if}}: at most {{form.maxFileLines}} lines a file, {{form.maxFilesPerFolder}} files a folder and characters up to code point {{form.maxCodePoint}}. A new file stays well under them, and a file past them is split by meaning.
{{/if}}
{{#if kit.own.config}}
- **Every exemption from the form rules is listed with its reason** in the form section of `autopilot.config.json`.
{{else}}
{{#each exemptions}}
- **Exempt from the form rules:** {{what}} ({{rules}}): {{reason}}.
{{/each}}
{{/if}}
{{#if kit.others.config}}
- **The kit has settings of its own** ({{kit.others.config}}): the limits and the exemptions of this file are the project's, and they hold whatever the kit is set to.
{{/if}}
- **The code describes itself.** No explanatory comments between statements. A doc comment is one line, and only where the name does not already say it. Reasoning, history and measurements go to `docs/`, never into the code.
- **No task numbers** (`#<n>` or otherwise) in code, comments, tests, `docs/` or any other file in git.
{{#if kit.own.form}}
- **`{{formCheck}}` checks the typed characters, the file length, the files per folder and the task numbers** over the files git knows, so run it after the commit too.
{{/if}}
{{#if kit.others.formCheck}}
- **The kit's form check is {{kit.others.formCheck}}**: it runs before every commit, and the author and the reviewer check by reading what it leaves out.
{{/if}}
{{#if kit.lacks.formCheck}}
- **No tool checks these rules**: the author and the reviewer check them by reading.
{{/if}}
{{#if secrets}}
- **Secrets stay out of the conversation.** The owner keeps {{secretsLine}} in the environment of the machine. An agent uses a secret only as `$NAME` in a command and never prints one.
{{else}}
- **Secrets stay out of the conversation.** A secret lives in the environment of the machine and is used only as `$NAME` in a command; it is never printed, logged or committed.
{{/if}}
- **No AI attribution anywhere**: no `Co-Authored-By` trailers, no "generated by" lines, in commits, pull requests, comments or documents.
- **Commits are small and logical**, one concern each, with an English message in the imperative mood that says what changed and why.
{{#if kit.others.commitHooks}}
- **The kit's commit hooks stay on** ({{kit.others.commitHooks}}): no commit goes around them.
{{/if}}
- **Never revert or reformat changes someone else left unfinished**, and never `git stash`, `git reset --hard` or `git clean` work that is not yours.

{{#if kit.has.update}}
## Kit files

{{#if kit.locksFiles}}
- **A file listed in `autopilot-kit.lock.json` is a kit file**: an update of the kit refuses when it differs from the lock.
- **A change the project needs in a kit file is one of two things**: a kit task, made in `{{kit.source}}`, the same for every project, which reaches the project with a kit tag; or the project's task, which moves the behaviour out of the kit into the project's own files and leaves the kit file as the kit ships it. Editing a kit file in the project is neither.
{{else}}
- **A file the kit installs and its update writes again is a kit file.** The kit is `{{kit.source}}`, at `{{kit.pin}}` when this team was built.
- **A change the project needs in a kit file is one of two things**: a kit task, made in the kit's source, the same for every project, which reaches the project with an update to a version that has it; or the project's task, which moves the behaviour out of the kit into the project's own files and leaves the kit file as the kit ships it. Editing a kit file in the project is neither.
{{/if}}

{{/if}}
{{#each rules}}
## {{title}}

{{#each bullets}}
- {{.}}
{{/each}}

{{/each}}
## Checks

{{#if everyPullRequest}}
- Every pull request: {{everyPullRequest}}.
{{else}}
{{#if areaChecks}}
{{else}}
{{#if kit.lacks.formCheck}}
- The project has no checks of its own yet: the author and the reviewer read a change against the rules of this file.
{{else}}
- The kit's form check is the only check the project has yet: the author and the reviewer read a change against the other rules of this file.
{{/if}}
{{/if}}
{{/if}}
{{#each areaChecks}}
- A change to {{paths}}, {{where}}: {{commands}}, all green before a commit.
{{/each}}

## Testing discipline

- **Test cases are written into {{#if kit.inIssues}}the issue{{else}}`docs/cases/<slug>.md` on the task's branch{{/if}} before the work**, in the format of [docs/workflow/test-cases.md](docs/workflow/test-cases.md){{#if kit.inIssues}}{{else}}, one file per {{kit.task}} whatever the limit of files per folder{{/if}}. A test is named with its case ID, and an agreed case changes only by the owner's decision{{#if kit.inIssues}}{{else}}, which is written beside the case in that file{{/if}}.
- **The normal test run stays offline and machine-independent**: no network, no real account, no live service. Anything that needs one of those is an integration test, run by name, and its header says what it needs and what it proves.
- **Check a new regression test against the code as it was**: undo the fix, watch the test fail, put the fix back.
- **Measure before diagnosing.** Probes are temporary and are deleted afterwards.
- **A test leaves the temp folder as it found it**, whether it passed or failed.
- **Builds and tests write long output to `.scratch/*.log`**, and only the summary and the failures are read.
{{#if regression}}
- {{regression}}
{{/if}}

## Branches and pull requests

- **One task, one branch `<role>/<slug>`**: English, lowercase, hyphens, no task number. {{#if kit.has.worktrees}}In the team each task has its own worktree under `{{worktreesFolder}}`{{#if kit.own.begin}}, made by `begin` from `origin/main` with `--no-track`, so an editor's sync never pushes it to `main`{{/if}}{{#if kit.others.worktrees}}, made by the kit ({{kit.others.worktrees}}){{/if}}.{{else}}In the team the main chat makes it in the main checkout from an up-to-date `main`.{{/if}}
- **One pull request per task** to `main`, by `.github/pull_request_template.md`, saying which {{kit.task}} it closes.
- **Conflicts:** rebase the task branch on `origin/main` and push it with `--force-with-lease`, only to that branch.
- **The live system changes only by the owner's hand**: a hand-back says what needs deploying.
