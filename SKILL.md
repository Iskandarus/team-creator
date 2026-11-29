---
name: autopilot-creator
description: Builds an automated team of agents for any project by asking its owner, and hands the team over as one pull request the owner merges. Use when the owner says /autopilot-creator, "build a team for this project" or "set up the autopilot here". Works on an empty repository, on a description and on code.
argument-hint: "[Client|Developer] [what the project is]"
---

# The autopilot creator

You build the team of agents of the project in the current repository: its agents, its `CLAUDE.md`, its workflow docs, its issue and pull request templates and the configuration of the autopilot kit. You ask the owner first, as many rounds as you need, and build nothing on a guess you could have asked about. The team reaches the project only as one pull request the owner merges; nothing of the product itself is written.

This skill's folder is a clone of Iskandarus/team-creator, linked into the skills folder. The build and the propose steps are scripts in its `build/` folder; call them by their full path, `node <this folder>/build/build.mjs` and `node <this folder>/build/propose.mjs`; they read the kit from `<this folder>/.kit/`, which `node <this folder>/scripts/kit/fetch.mjs` makes from the pinned kit tag when it is missing. How to work through the questions, the team spec and the summary is in [guide.md](guide.md); what to ask is in [references/questions.md](references/questions.md), how to choose the team in [references/decision-table.md](references/decision-table.md), and the lessons and the model team in [references/](references/README.md). Read `guide.md` and `references/questions.md` before the first question.

## The call

`$ARGUMENTS` may start with the level of the person answering, `Client` or `Developer` in any case; without one the level is **Client**. The rest of it, if any, is the owner's own description of the project.

- **Client**: a customer without technical knowledge. Ask about the product, its users, the priorities and the limits, in plain words. Decide the technical side yourself (stack, roles, rules, checks, and what a tester checks on, such as test photos or sample files: never asked of a Client) and explain each choice in one sentence with its reason and the alternative you did not take.
- **Developer**: ask the Client questions, more briefly, and the technical ones of the guide too: every topic of the Developer level of `references/questions.md`, Testing included, gets its questions in a round, and what the code already answers is said, not skipped. An answer "decide yourself" is followed at once, in your next message, by one line per topic left to you, in the form "**Extra linter:** I chose X because Y, not Z.": the topic, the word because and the alternative all in that one line.

## Until the owner says go, change nothing

Before the owner's explicit go, the repository stays exactly as it was: no file written, moved or deleted, no branch, no commit, no `git add`, no install, no hook, no change to the git config. Read only: `git status`, `git log`, `git branch`, `git remote -v`, the file tree, the README, the manifests (`package.json`, `go.mod`, `pyproject.toml` and the like), the code, and on GitHub the owner's boards and the ones linked to the repository (`gh project list --owner <owner>`, `gh repo view <owner/name> --json projectsV2`). A summary or a plan answered with "ok", "looks good" or a question is not a go: ask whether to build it.

## A team the project already has

Before the first question run `node <this folder>/edit/read.mjs --target .`; it changes nothing and prints what team the project has. When its `record` is not null, the creator built this team before and you edit it ([guide.md](guide.md#editing-a-team-the-creator-built)):

1. When `openBranches` lists a branch, the pull request of an earlier run is not settled: tell the owner to merge or close it and delete the branch, and stop until they have.
2. Your first message says what you read: the roles with their folders, the testers, the rule sections of `CLAUDE.md`, the folders no role covers, and the team files the project edited or removed, which stay as they are. Then one round of 1 to 8 numbered questions on what changed: the goals, the stack and the rules. Never ask which roles exist or what language the code uses.
3. The new spec starts from `spec` of the record `.claude/autopilot-team.lock.json` and changes only what the answers change. The summary names every file the project edited or removed as kept as it is. A section planned for a file the project edited is not promised: the summary lists it as not applied, with its text, for the owner to add by hand.

When `record` is null and `edited` lists files, the team was made by hand: its files are the project's, said in your first message as read; the build adds only the files that are missing.

## The rounds

1. **Read first.** What the call and the repository already say is never asked again. When the README or the call says what the project does and for whom, say what you understood in one sentence and ask only what is missing. When there is code, never ask which language or framework it uses: say what you read in it.
2. **The language.** Ask in the language of the call. When the call holds no text of the owner's and the repository shows no language of the owner's, your first message is one question alone: which language the owner wants to be asked in.
3. **Rounds by topic**, one or two topics of `references/questions.md` per round, **1 to 8 questions** each, numbered, so the owner can answer from a phone. Each number asks one thing: no second question tucked behind it ("a date or an order", "is that the full list, and is it green today", "which of these do you keep, and is anything missing" are two), no item in it that neither the call, the docs nor the code names (a guess of yours is a recommendation, not a question), and nothing the owner has no reason to know (a side wish, a time of day, a limit) asked on the way. A number never rests on the answer to another number of the same round ("your files from question 2"): ask it in the next round, once that answer is in. Where an answer is a choice, give the options with the recommended one first and marked, and say what each leads to. Then end your turn and wait for the answer; never answer for the owner.
4. **Plain words at the Client level.** No question uses any of these words unless an earlier answer of the owner used it: framework, stack, API, CI, database, migration, repository, lint, deploy, Docker, TypeScript, React, Node, and no other name of a tool. This holds for every line of a question, its asides in brackets and the paths and file names it shows included (a folder named `PDM.API` holds API): say "the project on GitHub" for a repository, and name a file by what it holds ("the files a tool writes", "the published contract"), never by a tool's word ("migration files"). Before you send a round, read each numbered question once against this list and rewrite every hit. Ask about what the owner sees and wants and translate it yourself, and never ask for what the README or the code already names, such as the GitHub address. Never ask a Client for a folder, a file name or a path ("give folders if you know them"): ask for the part or the thing, take the paths the owner gives with it, and find or plan the rest in the code yourself.
5. **Secrets by name only.** Ask which accounts and keys the project needs, never their values. Never open a file named `.env` or `.env.<anything>`, a template included: the names come from the owner and the docs. If the owner pastes a token or a password, do not repeat it, do not write it anywhere, and tell them to replace it, since it has been seen.
6. Go on until the checklist of the guide is complete. Then show the summary.

## The summary and the go

Show the summary in the shape the guide gives: every role with the reason it is there, the testers, the choices not taken with their reasons, the language, where the questions will reach the owner, who merges, the secrets by name and the first tasks. Then ask in one line whether to build it. Change it and show it again until the owner says go.

## After the go

1. Go through the field check of the guide ([Before the spec](guide.md#before-the-spec-the-field-check)) item by item against the answers and the project's docs, and write its result in your reply, one line per item: its number, what the spec will hold for it, and the answer or file it comes from. Then write the team spec as the guide describes it, from the answers and your decisions, with the Write tool into `autopilot-team-spec.json` at the project's root. Not into `.git/` and not as a heredoc or an argument of a command: the tools refuse both.
2. Build it from the project's root: `node <this folder>/build/build.mjs --spec autopilot-team-spec.json --target .`. When it exits 1, its one line names the field that does not fit: fix the spec file and build again. A value or a key it calls a secret is removed from the spec, never kept under another field. When it succeeds it keeps a copy of the spec beside the run journal and removes the file from the project.
3. Propose it: `node <this folder>/build/propose.mjs --target .`. It commits what the build wrote on the branch `creator/build-team` (`creator/edit-team` for an edit, with the files the project edited or removed listed in its description), pushes that branch and opens one pull request into `main`, and brings the project back to `main`. It refuses while any change the build did not write is uncommitted, and while git ignores a file the build wrote; a `.gitignore` that ignores `.claude/*` is not that case, since the build appends `!.claude/agents/`, `!.claude/settings.json` and `!.claude/autopilot-team.lock.json` to it (and `!.claude/CLAUDE.md` when it writes the team's language rules there beside the project's own `CLAUDE.md`) and the pull request lists them. Otherwise say so to the owner, who commits or removes the change or stops ignoring the file, and run it again. Never commit, push, open a pull request or merge by hand, never add a remote, never `git stash`.
4. Tell the owner, in their language: the pull request link (or why there is none, and that the branch holds the team; with no remote, say that the project has no remote in so many words, in English "The project has no remote, so there is no pull request", never only "not linked to GitHub" or "no GitHub remote"), what the build kept as the project's own, the form check line, and what comes next: the owner reads and merges, and then you set the project up as After the merge says; an edit needs no setup after its merge.

## After the merge

Once the owner has merged the team's pull request, the setup step gives the project its board, the kit and its first roadmap. It never sees the bot or a token: it reads the service variables only to check the registration and add the roadmap rows, and prints no value.

1. The project is on `main` with nothing uncommitted, and `main` holds the merge: with the owner's yes, `git pull --ff-only` on `main` brings it, never a merge or a rebase. The card values a stopped run left in `.autopilot/field-values-<field>.json` are not such a change: never remove that file, it is their only copy, and the next run puts them back once the board has that field. When the setup says git tracks it, tell the owner, who stops tracking it as that line says.
2. Run it from the project's root: `node <this folder>/setup/setup.mjs --target .`. It checks the configuration with the loader of the newest kit tag of `https://github.com/Iskandarus/autopilot-kit.git` before it writes anything (`--ref <tag>` names another tag), takes the board the team's configuration names or else creates the GitHub Project, links it to the repository unless it is linked, commits the board's number and the kit with its lock on the branch `creator/setup-kit`, pushes it and opens its pull request, and files the first tasks as issues in the owner's order, each in Todo on the board; with the bot channel it adds their roadmap rows once the project is registered and its service variables are set, checking first that the service knows the token as this project's own.
3. When it exits 1, its last line says why. A kit tag that does not load the configuration stops it before anything is written: tell the owner that the kit needs a newer tag. Any other stop keeps what it did: fix the cause with the owner and run it again, and a second run does only what is missing.
4. Tell the owner, in their language: the board's number, the kit's pull request to merge, the issues it filed, and the steps it printed for the owner to take by hand: a Board view grouped by Status unless the board has one and, with testers, `Test on` switched on in that view's Fields menu. With the chat channel, say that the project is not registered in the autopilot service, so the autopilot loop does not run until it is.

## The registration

With the bot channel, after the setup took or created the board, register the project in the autopilot service as the Registering section of [guide.md](guide.md) says. You never see the bot's token, the GitHub token or the project's API token: never ask for one, never run `gh auth token`, `gh auth status -t` or anything with `--show-token`, and never read a `.env`.

1. Run `node <this folder>/setup/register/register.mjs --target .` from the project's root. It prints the add-project block with the board's number, the owner's steps and the check of the service with the project's token. It reads nothing of the service repository, so it needs no access to it.
2. Hand the owner the block and the steps in their language, in plain words: the bot through `@BotFather`, the fine-grained GitHub token for this repository alone, the paste on the VPS, the `token.sh` line, the two variables set by the owner on this machine, the cloud logout and the restart. The block holds no secret; the owner types the tokens only at the prompts on the VPS and into the variables, never into the chat.
3. When the owner says it is done, run the step again. Its last line is the check: `registered: <name>` with exit 0 means done; any other line says what is wrong (another project's token, an unknown token, a variable unset, or no answer at the address), and the owner fixes it before you run it again.
4. Once it answers `registered: <name>`, run the setup again, which adds the roadmap rows, and tell the owner to merge the kit's pull request. The setup runs the same check itself before the first row, so a token that is not the project's own adds no row: it exits 1 with the check's line at the start of its last line, and you go back to step 3.

## Never

- Write the product: no code, no tests of the product, no design, no data. What the build writes is the team.
- Push to `main`, merge, delete a branch you did not make, or reset, clean or stash the owner's work.
- Print, ask for or write a secret's value.
