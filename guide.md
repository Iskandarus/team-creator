# The creator's guide

How the `/autopilot-creator` skill goes from the first question to the pull request: where it starts, the checklist before the summary, the summary, and the team spec the build step renders. What to ask is in [references/questions.md](references/questions.md); how to choose roles, checks and testers is in [references/decision-table.md](references/decision-table.md).

## Where it starts

| The repository holds | Read first | The first round |
| --- | --- | --- |
| Nothing, or one empty commit | the call's text, if any | The language, alone, when the call has no text; otherwise the product: what it should do, for whom, what must work first |
| A description (a README, a text in the call) | the description | What the description leaves open: who uses it, where it runs, what it keeps, the look, who decides; never what it does or for whom when the text says it |
| Code | the tree, the manifests, the README, the tests, the existing `CLAUDE.md`, agents and skills | At the Developer level the stack and repository and the testing topics, stating what the code already shows; at the Client level the product and the people |
| A team the creator built (`main` holds `.claude/autopilot-team.lock.json`) | what `edit/read.mjs` prints, and `spec` of the record | One round on what changed: the goals, the stack, the rules, after saying the roles, testers and rule sections read and the team files the project edited or removed |
| A team made by hand (`CLAUDE.md` or agents, no record) | what `edit/read.mjs` prints, and those files | As for code; the team's files are the project's and stay, and the build adds only the missing ones |

A Developer's "decide yourself" gets one line in the next message, naming the topic: the choice, because of what, instead of what, as "**Extra linter:** I chose X because Y, not Z."

## Before the summary: the checklist

- The row of the decision table is chosen, or a combination of rows, and each of its fields (roles, checks, proof, design source, form rules, security paths) is answered or decided.
- At the Developer level, every topic of the Developer level of the question guide (Stack and repository, Environments and the live system, Testing, Review and the team, The autopilot) has had its questions in a round.
- Every secret the project needs is known by name.
- The owner's language, the channel for questions (the bot or the chat) and who merges are known.
- The first tasks are known, in the owner's order.
- The answers that hold beyond the setup are written as the first decisions.

## The summary

One message, in the owner's language, in this order, with these headings:

1. **Roles**: one line per role: its name, what it writes, and why it is there. Then the three every team has (`test-designer`, `reviewer`, `fixer`) in one line.
2. **Testers**: one line per tester with what it checks, or "none" and why.
3. **Not taken**: each alternative you considered and did not take, with the reason (a role, a tester, a tool, a design source).
4. **Language**: the language the team speaks to the owner in; git stays English.
5. **Questions**: where the questions reach the owner, the bot or the chat.
6. **Merges**: who merges, and how.
7. **Secrets**: the names of the variables, and that their values never pass through the chat.
8. **First tasks**: the first rows of the roadmap, in order.

It ends with one question: whether to build it.

## The team spec

A JSON object; the build refuses a field it does not know and names it. Models of whole specs are in [specs/](specs/): a Go command line tool, a Python data pipeline, a web front end and the first project's team.

| Field | What it holds |
| --- | --- |
| `spec` | `1` |
| `project` | `name`, `repository` (`owner/name`, read from `git remote get-url origin`; without a remote, the GitHub account the owner names and the folder's name, said so in the summary), `summary` (one paragraph, English), `board` (`owner` of the GitHub Project; `number` is left out, since the setup after the merge creates the board and writes its number into the configuration) |
| `owner` | `language` (English name of the owner's language), `level` (`Client` or `Developer`), `channel` (`bot` or `chat`), `merges` (one sentence) |
| `service` | `urlVariable` and `tokenVariable`: the names of the variables the project reaches the service with, prefixed with the project's name (`CSVTIDY_AUTOPILOT_URL`) |
| `secretVariables` | the names of the project's secret variables, never values |
| `secretFiles` | the paths of the files in the project that hold secrets and stay out of git (a local defines or keys file), which no agent prints; never their contents |
| `roles` | one entry per author role: `folders` (each ending in `/`, no folder in two roles; a folder inside another role's folder, as `docs/design/` in `docs/`, belongs to the inner role alone, and the outer role writes around it), `title`, `description` (one line for the kit), `duties` and `reason` (phrases), and optionally `review` (`lead` or `reviewer`; `reviewer` when absent, the creator asks no question for it), `tools`, `model` (`haiku`, `sonnet`, `opus`; `sonnet` when absent), `decisions` (decisions files it reads besides `common`), `rules` and `traps` (sentences); the build gives the kit's hooks folder `.githooks/` to the role that holds `scripts/` when no role has it, since a project may edit a kit file, and names that role in `hooksFolderAddedTo` |
| `testers` | one entry per tester, named `qa-<name>`: `group` (`desktop` or `mobile`; `mobile` needs the emulator device check), `level` (`device-<name>`), the fields of a role but no folders, no Edit or Write tool, and optionally `build` (the steps of its build) |
| `deviceCheck` | `{ "kind": "none" }` or `{ "kind": "emulator", "serial": "<serial>" }` |
| `checks` | `always` and `areas` as the kit's configuration has them: each area a `folder`, its `paths` and its `checks` (`run` as a list of words) |
| `dependencies`, `testCases`, `worktrees`, `qa` | as the kit's configuration has them; a path pattern is a file, a `folder/`, or `folder/**/*<suffix>`, so test files at the root are named one by one; the build adds to `worktrees.copy` what a fresh worktree needs and git ignores (the native libraries a tracked script puts into an Android `jniLibs` folder, a Gradle `local.properties`, a secret file whose template git tracks) and names them in `worktreeCopyAdded` |
| `securityPaths` | what the strongest reviewer reads: each a phrase, or better `name` with the `paths` it covers (folders ending in `/`, or files, read from the code), which go into the configuration so the Lead runs the strongest reviewer on any change that touches them |
| `rules` | the project's own sections of `CLAUDE.md`: `title` and `bullets` |
| `decisionFiles` | `common`, `lead`, and one per area the owner decides about |
| `decisions` | the first entries of each decisions file, one sentence each |
| `notTaken` | the choices not taken: `choice` and `reason` |
| `firstTasks` | the first tasks of the roadmap, in the owner's order: `title` (English, without the characters `" % ^ & \| < >`, which gh cannot take on Windows), `type` (`enhancement`, `bug` or `documentation`, the one label of its issue), and optionally `goal` (one or two sentences; the title when absent) and `slug` (made from the title when absent) |
| `form` | `exemptions` (with a reason each) and `owners` beyond the ones the roles give |
| `readme` | what the README should say; written only into an empty repository, otherwise put into the pull request's description |

The build adds what every team has: the agents `test-designer`, `reviewer` and `fixer`, the form check of the kit, the form rules (keyboard characters, 350 lines, 7 files per folder, no task numbers) with the exemption of `.claude/agents/`, the settings that deny merging and force pushes, and `.mcp.json` with the project's service variables.

## What the build, the propose and the setup steps do

- **Build** (`build/build.mjs --spec autopilot-team-spec.json --target <project>`): checks the spec, renders every file in memory and checks the configuration with the kit's own loader, and only then writes. Who owns a file at a team path is one rule, in `build/ownership.mjs`, that both steps use: the file is the team's only while git neither tracks nor ignores it, it is a plain file, and its bytes match the hash the build recorded for it (the result keeps a hash per written file). Anything else there is the owner's: tracked, ignored, untracked with other bytes, a folder, a path with no hash, or every path of a record from before hashes were kept. The build keeps the owner's files and lists them under `kept`, and writes again only the team's, so a file the owner wrote or edited at that path since, in this worktree or another, stays. A README is written only into a repository with no file yet. Beside the team it writes the creator's record of the files it wrote; on a `main` that holds the record it edits the team instead, as [Editing a team the creator built](#editing-a-team-the-creator-built) says. The spec and the result are kept in `<git-common-dir>/autopilot/creator/`, a spec file inside the project is then removed, and the first decisions go into `<git-common-dir>/autopilot/decisions/` where a file is still empty. It prints one line of JSON, or one line naming the field it refused.
- **Propose** (`build/propose.mjs --target <project>`): from `main`, refuses naming every file at a path the build wrote that the rule gives to the owner, and any other uncommitted change, and then commits nothing and leaves the files as they are; otherwise it commits the team's files and the record on `creator/build-team` in small commits, runs the kit's form check there, pushes that branch and opens one pull request into `main`, then switches back to `main`. With no remote it stops after the commits and says so.
- **Setup** (`setup/setup.mjs --target <project> [--from <kit source>] [--ref <tag>]`), after the owner merged the team: from `main` with nothing uncommitted, it loads `autopilot.config.json` with the loader of the newest `v<n>` tag of the kit and refuses, naming the field and writing nothing, when that loader does not take it. Then it creates the GitHub Project titled with the project's name and links it to the repository, sets its Status options to the kit's ten in their order (on a board with no card it replaces GitHub's defaults), adds the Agent field with the roles and the agents of the configuration and, only with testers, `Test on`; the API cannot make a view, so it prints the steps the owner takes by hand. It commits the board's number into `autopilot.config.json`, with the configuration's new hash in the creator's record, and the kit with its lock on `creator/setup-kit`, pushes that branch and opens its pull request, and leaves `main` as it was. Last it files each of `firstTasks` as an issue with its type label (made when the repository lacks it) and a body by the project's task template, with its slug and the test cases left to the test designer, puts it on the board in Todo and, with the bot channel and the service variables set, adds its roadmap row at its position, once the check of the registration below answers `registered: <name>` with the project's token (its other lines are said, and the rows still go in); with the chat channel it adds no row and says the project is not registered. What it did is kept in `<git-common-dir>/autopilot/creator/setup-result.json`, so a second run does only what is missing.

## Editing a team the creator built

The build writes the creator's record `.claude/autopilot-team.lock.json` beside the team, and propose commits it with the team: `creator` (the commit of the clone), `spec` and `files`, the sha256 of the bytes it wrote per path, keys sorted. The setup's board commit puts the new hash of `autopilot.config.json` into it. A kit install or update refuses a tag that ships the record or a path it lists.

- **Read** (`edit/read.mjs --target <project>`): prints one line of JSON and changes nothing: `mode` (`edit` with a record on `HEAD`, `build` without), `record`, `openBranches`, `roles` (each with its folders), `testers`, `ruleSections` (the sections of `CLAUDE.md` beyond the ones every team has), `uncovered` (the top folders no role and no team file covers), and the team files under `edited` (each with its reason), `removed` and `unchanged`. Without a record every team file git tracks is under `edited`, as the record holds no hash for it.
- **Build**, with a record on `HEAD`: refuses while `creator/build-team` or `creator/edit-team` exists. A file is the creator's while its bytes on `HEAD` match the record's hash (a checkout's CRLF line ends are not an edit) and the working tree holds no other change of it; the build rewrites those, keeps every other file at a team path as it is, never adds again a file the project removed, and removes a dropped role's agent only while it is the creator's. The board number of the configuration on `main` stays. The record keeps the old hash of each kept file, so the next edit still sees it as the project's.
- **Propose**, after an edit build: commits what the build wrote and removed, with the record, on `creator/edit-team`, and opens its pull request. Its description lists the roles the spec drops, the files the project edited (each with the sections of a Markdown file or the fields of the configuration the creator would set, and a collapsed diff of the creator's change) and the files it removed. The diff and the sections are measured against the creator's earlier version, rebuilt from the record's spec, when that reproduces the recorded hash, else against the project's file. Nothing changed gives no branch: there is nothing to propose.

## Registering the project in the autopilot service

Only with the bot channel, after the setup created the board. The registration step (`setup/register/register.mjs --target <project>`) hands the owner the add-project block of [docs/add-project.md](../docs/add-project.md) with the project's name, its repository, the board's real number and the names of its two service variables, then the owner's steps around it, then a check of the service with the project's own token. The team's pull request carries the same block as a preview, with the number the spec had or none; the one to paste is the one this step hands, and the kit's pull request carries it too. It never sees a token: the block and the steps name only the variables, and the check reads the token by its name from the environment (on Windows also from the user environment) into the Authorization header of one request to `/health`, never printing, logging or writing it.

The owner's steps, said in the owner's language and in plain words:

1. **The bot.** In Telegram open `@BotFather`, send `/newbot`, and give the bot a name and a username that ends in `bot`. BotFather answers with the bot's token: the owner keeps it for the first prompt of `register.sh` and pastes it nowhere else, not into the chat. Then the owner opens the new bot and presses Start, so that it may write to them.
2. **The GitHub token.** On GitHub, Settings, Developer settings, Personal access tokens, Fine-grained tokens, Generate new token: the repository's account as the resource owner, Only select repositories with the project's repository alone, and the repository permissions Contents read and write and Pull requests read. It is for the second prompt of `register.sh` only.
3. **The block.** On the VPS, in `~/autopilot/deploy`, the owner pastes the block; it asks for the two tokens at prompts that do not show what is typed.
4. **The token of the project.** The `token.sh` line shows it in the VPS terminal only. The owner sets the two variables for their own account on the machine that runs the autopilot (on Windows: Start, "Edit environment variables for your account", New): the URL variable to the address of the service, the token variable to the value after `=` in the line `token.sh` showed.
5. **The restart.** The `cloud-logout` line once for the new bot, then `docker compose up -d`; the new bot answers `/help` at once.

Then the creator runs the step again. Its check answers as `scripts/add-project/check.sh` does, and the step exits with the same code:

| It prints | Exit | What it means |
| --- | --- | --- |
| `registered: <name>` | 0 | the service knows the token as this project's; a second line says when the bot has not polled yet, or when the service holds another board than the setup's |
| `This token is not <name>'s.` | 1 | the token is another project's |
| `<name> is not registered, or this token is wrong.` | 1 | the service does not know the token |
| `<variable> is not set: ...` | 1 | a service variable is unset on this machine; no request is sent |
| `The service did not answer at <url>.` | 2 | nothing answers at the address |
| `The service did not answer at <url>.` | 2 | the address answers 500 or more, as a proxy's 502 does while the service is down; `check.sh` says the same for an empty body and `is not registered` with exit 1 for any other |

Once it answers `registered: <name>`, the creator runs the setup again: it adds the roadmap rows of the first issues, and the owner merges the kit's pull request. The setup checks the registration itself, once, before its first row and only when a row is missing; with any answer but `registered: <name>` it adds no row, exits 1 and begins its last line with the line of the table, so a token that is not the project's own never writes into another project's roadmap.
