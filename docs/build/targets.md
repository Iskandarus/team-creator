# The targets of a team

What a team is and how it is written for one client are two parts of the render, so a second client is a second target beside `claude-code`, not a change of the first.

**The model** is what a team is. `modelOf` of `build/render/targets/model.mjs` works it out once from the spec and the kit: the project, the roles, the testers, the rules and the checks as `contextOf` of `build/render/context.mjs` gives them to the templates, the rights of every agent (`rights`), the kit's configuration as read (`config`) and as written (`rawConfig`), and whether the project keeps its own rules (`aside`). For a project with a UI it also has `uiTasks`, null for any other. Every target is handed the same object, so a target only reads it. The tools of a member still have the names Claude Code gives them.

**The strength of a member** is neutral: every role and tester has its kinds of work (`work`) and the tier it starts on (`tier`, `main` when the spec names no strength, with `tierGiven` for one the spec names). A member of an older spec has its `model` instead, a name of Claude Code nothing maps back, and no tier. `work` changes no file of a Claude Code team, and neither field gives an agent a tool or a right. What a tier is called at a provider only a target knows: `modelFor` of the first target that has one names the model, for the kit's configuration and the workflow document, which all targets share, and Claude Code asks its own for the front matter of its agents. With no such target the configuration names no model but one the spec gives, and the document names the tier.

**The UI tasks** are neutral too. `uiTasks` of the model, from `build/render/ux/tasks.mjs`, holds under `agents` the agents that take part, by name: the test designer, each author the folders of the UI lie with, the reviewer and every tester, each with the file of the kit's UX rules (`skill`), its own part of them (`part`), both paths of the project or null, and whether it writes the UX report (`reports`), and under `platforms` each platform of the project by its `name` with the kit's file on how to check it (`kitWay`), null when the kit declares none. How a client loads such a file only its target knows: Claude Code writes `skills:` into the front matter with the name of the skill, and only when the file lands at `.claude/skills/<name>/SKILL.md`; on any other path the agent has the line in its text alone.

**A target** is one object, `build/render/targets/claude-code.mjs` the first:

| Field | What it is |
| --- | --- |
| `name` | The name of the target |
| `modelFor(member)` | Optional: the name of the model a role or a tester starts on, from its `model` or its `tier` |
| `files(model)` | Its files as two maps from a path to a text: `agents`, the members of the team and their settings, and `rules`, the rules of the work |
| `owns(path)` | Whether a team built for it keeps a file there, whatever the spec; an edit reads the team on `main` by it |
| `newCommits`, `editCommits` | Its commits in the proposal of a build and of an edit, each `{ paths, message }`, where a path that ends with `/` stands for the folder |
| `phrases` | How the first paragraph of the pull request names its files |
| `rights` | What it holds of the rights of an agent, below: `answers(agent)`, `must` and `section({ agents, kept })`, each of them and the field itself optional |
| `sections({ spec, build, kit })` | Its own sections of that description, each `{ title, lines }`, none for most teams |

`files` gives two maps because the roadmap server of `.mcp.json`, a shared file, stands between them: the answer of a build and the files the pull request lists as kept follow that order.

## The rights of an agent

`rightsOf` of `build/render/rights/model.mjs` works the rights out from the fields a spec has, for every agent of the team as `{ name, tools, rights }`; testers are left out on a kit that has none. The proposal has the owner's answers and the render the spec `validSpec` read, and both give the same rights.

| Right | Value |
| --- | --- |
| `write` | The folders, each `{ folder, except }` with the folders of other roles inside it; for the `fixer` those of all roles; none for an agent that changes nothing |
| `change` | Whether its tools hold Edit or Write |
| `run` | The commands of the spec it is given, or `any` for a tester, whose build steps are prose: for an author the checks of its folders, `checks.always` and the `dependencies` of its files, for the reviewer and the `fixer` all of them, for the test designer and an agent without Bash none |
| `reach` | `any`, since no field of the spec names a network address |
| `merge`, `push-main`, `force-push` | `never` |
| `read-secret` | `never` with the `secretFiles`; there is no such right when the spec names none |

**The answers.** For each right that limits the agent, `answers(agent)` of a target gives `enforced`, `partly`, `stated` (only the instructions hold it) or `none`. `any` and `change: true` limit nothing and get no answer, and neither does the `write` of an agent that changes nothing, which `change` covers: a target that must hold every agent to its folders names both. A right a target says nothing of, and a word that is no answer, count as `none`.

**The rights a target must enforce** are its list `must`. `teamFiles` refuses before any target gives a file when one of them is not `enforced` for some agent, with `The target <name> does not enforce rights it must: <right> (<weakest answer>), ... Nothing was written.`; a target without the list is never refused. A name in `must` that is none of the rights above, a misspelt one say, is refused too, with `The target <name> must enforce rights that do not exist: <name of the right>, ... Nothing was written.`, while a known right that limits no agent of the team, such as `read-secret` without `secretFiles`, refuses nothing.

**The section of the pull request.** `section` gives the title and the lines of a target for what it does not fully enforce, from the agents with their `answers` and the files the project keeps. Only the description of a new team has it, right after the checks the settings leave out. What Claude Code answers is in [the settings of a built team](team-settings.md#which-rights-the-target-holds).

Whoever writes a target that answers less than `enforced` for a right must give it a `section`: without one the pull request says nothing of that right.

## What a spec says of the targets

`build/render/targets/known.mjs` holds the privacy levels, the names of the known targets and what each declares: `privacy` (it holds the lowest level of a project), `raised` (a higher level for a role or a security path), `budget`, `providerLevel`, the fixed level of its provider or `null` when the owner states it in `providerPrivacy`, and `sendsCodeTo`, the company the code goes to, left out when it stays on the computer. It imports nothing, so the reader of the spec takes no target with it. `claude-code` holds nothing, has no fixed level and sends the code to Anthropic, so it is never stated as `localOnly`, and a spec with `privacy` or `budget` is refused until a second target exists. `build/spec/project/targets.mjs` checks the fields, and every doubt is a refusal: an unknown level is never read as `open`. A test hands the reader targets made up beside the known ones, as the second argument of `validSpec`; no spec and no command can.

A level is kept out of the kit's configuration and of every other rendered file. The creator's record holds the whole spec, the levels with it.

Known limit: the provider of a chosen target is checked against the level of the project only, not against a raised level of a role or a security path. Nothing enforces a raised level yet: a Lead on Claude Code can read a path raised above the level of its provider. The change that adds a target which holds raised levels has to refuse such a spec or enforce the level.

## A target for an orchestrator

No such target exists yet. These are the rules it is built by:

- **Several targets at once.** A team may be built for Claude Code and an orchestrator at once, and a spec without the new fields builds byte for byte as before.
- **Rights.** For the orchestrator a right on secrets or merging that it does not enforce refuses the build.
- **A spent budget** stops the task and asks the owner.
- **Privacy.** The owner names the lowest privacy level, and the creator proposes a stricter one for security paths.
- **Its files.** The creator may rework the orchestrator's files after the kit, in a pull request that names each file the owner had edited.

## The files and the commits

**Shared files** belong to no target: `docs/`, `.github/`, `README.md`, `.mcp.json` and the kit's configuration. `build/render/files.mjs` writes them after those of the targets, `build/render/kit/commits.mjs` holds their commits. The commits stand in the order `.gitignore`, the targets', the shared ones.

`teamFiles`, `isTeamPath`, `teamCommits`, `editCommits`, `proposalBody`, `propose` and `proposeEdit` take the list as `targets`; `build/render/targets/default.mjs` holds the one used when none is named. The `targets` of a spec are checked but not yet handed to the render or the proposal, since there is one target to choose.

**A file of no commit stops the proposal.** `proposeOnBranch` of `build/branch.mjs`, which a build and an edit share, refuses before it makes the branch when a file of the team is in none of the commits, and names it; without that the file would be left out of the pull request without a word. A file an edit removed is never such a file: `editCommits` puts one no other commit holds under the commit that removes the kit's configuration.

Known limit: the lines of `.gitignore`, the places a kit may not take, the paths of `edit/build.mjs` and `compare/` and the place of the creator's record name the paths of Claude Code themselves.
