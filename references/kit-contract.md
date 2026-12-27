# The kit contract

A team the creator builds runs on the autopilot kit its project installs, and the setup installs that kit. This file lists what any kit must hold for that to work, whatever its source: the owner's kit at Iskandarus/autopilot-kit passes it, and a kit from any other source is checked against it before the creator reads or installs anything from it.

`node setup/kit-check/check.mjs --from <source> --ref <tag>` checks a kit at a tag against this list and prints one line of JSON: `{"ok":true,"source":S,"ref":R,"commit":C}` with exit 0, `{"ok":false,"source":S,"ref":R,"missing":[...]}` with exit 1 when items are missing, or `{"ok":false,"source":S,"ref":R,"reason":...}` with exit 1 when the source or the tag cannot be read, a fetch that fails after the source listed the tag included; the two are told apart by the code of the pinned reader's refusal, never by its words. Without both options it prints its usage on stderr and exits 2. The list it checks is `CONTRACT` in `setup/kit-check/contract.mjs`, kept in the order of the table below; the unit suite holds the two together.

## How the check reads a kit

- **Statically.** It reads the tag's tree with the pinned `readTag` (a bare fetch of the tag, `ls-tree` and `cat-file`) into a temp folder that it removes in the same run, pass or fail. It never imports, spawns or otherwise runs a file of the kit: an export, a step or a command is found by reading the module's text with its comments dropped. A kit's code runs only after the check passed, when the setup loads the project's configuration with it.
- **A ref is a tag.** The pinned `readTag` and installer take only `refs/tags/<tag>`, so a branch name or a commit is refused as a tag the source does not have.
- **Only what the manifest installs counts.** A file counts when the pinned installer's own rules (`readManifest`, `classify`) would install it: matched by `files` and not by `exclude` for a kit file, matched by `seeds` for a seed. A file in the tree that would not be installed counts as missing.
- **In the build and the edit.** A `kit` with a profile is checked against that profile ([its page](setup/kit-in-spec.md)). A team spec's `kit` without one that names a source other than the default kit's three spellings is checked the same way (`setup/kit-check/named.mjs`) before the build or an edit reads anything from it; on a pass the seeds come from the bytes the check read, so the team gets the commit that was checked, and a failure stops it before any write with the missing items, one per line.
- **In the setup.** A kit that the team spec or `--from` names by a source other than the default kit's three spellings is checked the same way before `checkTag` and before any write, and a failure stops the setup with the missing items, one per line. `checkTag` refuses a fetched commit other than the checked one before the kit's loader runs, and keeps what it fetched as a local snapshot of that commit at the tag; the pinned installer reads the kit from that snapshot, pointed at it through git's environment alone while the lock names the source as given, so a tag moved after `checkTag` installs the checked commit and none of the new commit's code runs; a second run that installs a recorded kit again, its branch gone with no pull request, calls `checkTag` afresh with the recorded commit and installs from that new snapshot. Once the installer has written the kit, the setup still compares the commit in the installed lock with the checked one before anything is staged or committed. `git ls-remote --get-url` confirms the redirect in the project, while the installer fetches in a temporary repository of its own, so an `includeIf "gitdir:..."` section of the owner's own git configuration whose `insteadOf` matches only that temporary folder could still send the installer's fetch elsewhere; that comparison of the lock stops another commit fetched that way before anything of it is staged or committed. An install that fails is undone with hooks off: only what the pinned installer wrote is removed, never a file that was on disk before it ran (a path whose name is not plain ASCII or that Windows takes for another name, one git listed before in another case, or one under a folder or a submodule it listed whole, is kept when in doubt and named in the stop), and the setup removes its own branch, naming any path it could not remove and saying after every undo whether the branch was removed. A tracked file this clone marks for git to take as unchanged, `skip-worktree` or `assume-unchanged`, is the owner's in every undo, whatever way the kit is installed: its bytes and permission bits are read before the setup makes its branch, what the setup, the kit or git itself wrote there is put back from those bytes, and its flag is set again when a step dropped it; every other tracked file is put back from the index, one the kit's installer flagged included, and a clone that flags every file has none to put back, which is no failed step. The undo switches back with `core.fileMode=false`, since a file the kit commit holds as running reads as changed on Windows when `core.fileMode` is true. Git refuses to switch over a flagged file the kit commit changed whose bytes, size or time of change are not those of its index entry, so just before the switch such a file is freed of `assume-unchanged` and written from the index, and after the switch, whatever it answered, the undo puts every flagged file back from the bytes read, its absence and its permission bits included. Before it writes over or removes a file, its copies of what it puts back and of what it finds there are [on disk](setup/described-kit.md#what-an-undo-keeps-on-disk). A setup that went through switches back the same way and puts back only the files it freed, and one that cannot stops with `The kit is committed on creator/setup-kit, and nothing was pushed; the branch creator/setup-kit is kept, and a second run stops at it until the owner deletes it; the setup could not <step>`. Neither switch goes through a link at or on the way to a path git writes there, which git on Windows takes for a folder: the undo first moves such a link into `creator-found-`, and a setup that went through stops the same way with `switch back to main, which would write through the link <paths>; the owner removes it before switching` as its step.
- **The answer.** `missing` follows the order of the rows. A missing file is named alone, without its steps, exports, commands or lines. With no manifest, or one the installer refuses, only the manifest is listed, in the installer's words (a symlink, a path both a kit file and a seed, an unsafe path).

## The profile

A kit profile describes one kit as data: where it comes from, how it is installed, and what it has and lacks. A profile is a claim, and the check verifies it against the kit. `node setup/kit-check/describe.mjs [--profile <file>]` reads a profile (the shipped `setup/kit-check/profile/autopilot-kit.json` of the default kit when none is given), reads the kit at the profile's source and pin without running it, and prints one line of JSON; `node setup/kit-check/describe.mjs --from <source> --ref <tag>` reads the kit at that tag by [the description it carries](setup/kit-description.md), or by the shipped profile less what it lacks when it carries none, the way the build, the edit and the setup read a version of a kit. `node setup/kit-check/browse.mjs --from <source> (--ref <tag> | --commit <40 hex>) [--file <path>]` lists the regular files of a kit at a tag, or at a commit a branch or a tag of its source holds, and prints one file's text, as one line of JSON, so the creator can read a kit it has no profile for and write one; it skips symlinks and runs nothing of the kit. The files of a team are rendered from a profile ([its documents](setup/team-on-kit.md#the-documents-of-a-team) and [the rest](setup/team-on-kit.md#the-files-outside-the-templates)), and so are the texts of [its proposal](setup/team-on-kit.md#the-proposal-of-a-team). A team spec gives the profile of its kit [inline](setup/kit-in-spec.md); a kit it names without one is checked against [the contract](#the-contract) with `check.mjs`, and the setup installs a described kit by its way ([its own page](setup/described-kit.md)).

| Outcome | Exit | The line |
| --- | --- | --- |
| The kit holds all the profile names | 0 | `{"ok":true,"source":S,"pin":P,"commit":C,"has":[...],"lacks":[...],"beyond":[...]}`, the capability keys in the order of the table below and the names of `beyond` |
| The kit does not hold something the profile names | 1 | `{"ok":false,"source":S,"pin":P,"commit":C,"missing":["<place>: <item>", ...]}`, the place being `install`, a capability key or `beyond[<n>]`; an item is named once per place, and only the file when the file is missing |
| The source or the pin cannot be read | 1 | `{"ok":false,"source":S,"pin":P,"reason":"..."}`; for `install.way` `manifest` also a kit the pinned installer refuses, in its own words |
| The profile does not fit the format | 1 | `{"ok":false,"reason":"kit profile: <field> <problem>."}`, the first problem only, never with a value, and nothing is fetched |

### Its fields

| Field | What it holds |
| --- | --- |
| `source` | A git address by the rules of the spec's `kit.source`: `https`, `ssh`, `git` or `file`, or `user@host:path`, with no password, no https user name and none of the characters a shell or a web address reads as more (a backtick, `$`, `(`, `)`, `;`, `&`, `<`, `>`, `"`, `'`, `\`, `?`, `#` and the pipe); and none of the characters a text may not hold |
| `pin` | Exactly one of `tag` and `commit`, the commit as 40 lowercase hex digits; a tag must give a commit, and one the source lists that gives none or cannot be fetched answers `the tag T cannot be read from S` |
| `install` | `way` is `manifest` (the pinned installer reads `autopilot-kit.json`, which takes a tag), `copy` (the paths in `files` are copied, each to the same path of the project or, with `into`, [into another folder](#a-kit-copied-into-another-folder), so `files` names at least one) or `command` (the kit's own installer, named in `run`, a field of this way alone, which takes a tag and names it as a word, with or without its `v`); `files` and `seeds` are optional lists of items, and `outside` an optional list of texts, the steps outside the project the owner runs by hand |
| `capabilities` | Every key of the table below, each the word `"lacks"` or an object with `commands`, `files` and `words`, at least one command or file among them |
| `capabilities.<key>.commands` | A list of `{"run": ..., "held": ...}`: what the team types or says, and the item that proves it |
| `capabilities.<key>.files` | A list of items |
| `capabilities.<key>.words` | The kit's own words by a plain name, for example `{"done": "Done"}`; not checked against the kit. The documents of a team read `task` and `done` of `tasks` and every word of `board` ([how](setup/team-on-kit.md#the-words-of-a-kit)) |
| `capabilities.tasks.entry` | Optional: the line of a task in the kit's own task list, holding `{title}`, which the setup appends once per first task to the first plain file of `tasks.files` ([how](setup/described-kit.md#the-first-tasks-in-the-kits-own-file)); a text by the rules below, and refused without `{title}`, with no plain file in `tasks.files`, with `words.task` `issue`, and under any other capability |
| `capabilities.config.file` | Optional: [the configuration file of the kit's own](#the-configuration-file-of-a-kit) the team gets, filled from the owner's answers |
| `capabilities.config.roleTier` | Optional: the item that shows the kit's loader reads [the tier of a role](setup/kit-description.md#the-tier-of-a-role), which the configuration then has in place of a model; checked as an item of the place `config` |
| `capabilities.uxRules` | Optional, and no key of the table below: [the UX rules the kit ships as a skill](setup/kit-description.md#the-ux-rules-of-a-kit), `{"skill": ..., "parts": {...}, "platforms": {...}, "settings": {...}}`, which the agents of a team with a UI read, with the files that say how a platform is checked and the fields of the configuration that take the UX answers; checked as items of the place `uxRules`, named last in `has` when the kit declares it and never in `lacks` |
| `beyond` | Optional: what the kit has beyond the capabilities, a list of `name`, `sentence`, `run` and `held` |
| `state` | Optional: [the folders](#the-state-folders-of-a-kit) of the project in which the kit keeps the state of its runs; none when it is absent |
| `marks` | Optional: paths of the project that show the kit is installed there, at least one, each a plain file or a folder with a slash at its end inside the project; not looked for in the kit, and never beside a configuration file that maps `board.number` or the board of the default kit ([a kit the project holds already](setup/installed-kit.md)) |

- **An item** is `<path>`, `<folder>/`, or `<path>: <form> <name>`. The form is `step` (a key of `const steps`), `export`, `command` (a whole string literal) or `text` (words found in the file, comments included); the first three are found with comments dropped. Only a regular file counts as held, so a symlink or a submodule does not.
- **Paths** are the project's for the way `manifest` and the source's own for the other two. With `manifest`, an item of `install.seeds` must be one of the manifest's seeds, and any other item may be a kit file or a seed. A path has printable ASCII only, with no backslash, colon, backtick or `*`, and no part of it starts with `-` or starts or ends with a space; it is not absolute, has no empty, `.` or `..` part, and lies in no `.git` folder. With `command`, the items keep the paths of the kit's tree, since the installer puts its files where it chooses and the check cannot see where; the documents name them as files of the kit's repository ([how](setup/team-on-kit.md#the-documents-of-a-team)), and no field maps a tree folder to an installed one.
- **A copy keeps off the team's places.** Each item of `install.files` of `install.way` `copy`, at its path in the project, lies in none of the places of [the one list](#a-kit-copied-into-another-folder), under no shared file as if that file were a folder, and not at or under the kit's own configuration file `capabilities.config.file.path`; a folder item lies at, in or over none of those places. The shared files themselves, `.claude/CLAUDE.md`, `.mcp.json` and what lies under `.claude/rules/`, are taken. The first item that breaks it is refused before anything is fetched with `kit profile: install.files[<n>] lies where the team keeps its own files.` An item whose path in the project has a part that is not plain, a part ending in a dot or a space, holding `~<digit>` (a short name), a `:` or a backslash, a device name of Windows, or a character outside printable ASCII, is refused there too with `kit profile: install.files[<n>] is not a plain file of a project.`; the places are judged first, so `CLAUDE.md.` keeps the line above, and the setup stops at such a name under a copied folder by the same judgement ([how](setup/described-kit.md)). This is stricter than the stop at a kit's own installer, which may write the places the build writes: the profile is checked before the creator's record is read.
- **Texts** (`run`, `name`, `sentence`, the values of `words`, the name in an item) are one line of at most 200 characters with no control character, no invisible or direction-changing character (Unicode's format characters), no lone surrogate and no backtick.
- **A command proves itself.** When `held` has a form, `run` holds its name as a word of its own, between spaces, quotes, equals signs or the ends of the line.
- **What was not confirmed is written as `lacks`**, and a field the format does not know is refused.

### The state folders of a kit

Git must not hold the state of a kit's runs, so the build adds each folder of `state` the project does not ignore yet to its `.gitignore`, as the line it is in the profile. A line of `.gitignore` can do more than ignore one folder, so only these are taken (`setup/kit-check/profile/state.mjs`):

- **One or two folder names, each with a slash after it** (`.loop/`, `var/kit/`). A name has letters of A to Z, digits, dots, dashes and underscores, starts with none of the marks git reads as something else, such as `!`, `#` or `*`, and is not git's own folder.
- **No folder the team keeps its files in**, nor one inside it, in any case of letters: `.claude/agents/`, `.github/`, `docs/workflow/`, `docs/ops/`, `docs/cases/`, `docs/ux/platforms/` and what holds them, nor one that holds `docs/ux/profile.md` or `docs/ux/rules.md`. Git matches a line of one name at any depth, so `workflow/` hides `docs/workflow/` and is refused too; a line of two names counts from the root alone.
- **No folder that holds a file the profile names** under `tasks.files` or `roadmap.files`, at its path in the project, since git must hold the task list and the roadmap.

The folder is not looked for in the kit: a run creates it.

### A kit copied into another folder

A kit whose files sit in one folder of its repository but work from another folder of the project, such as a skill kept under `skill/<name>/` that Claude Code loads from `.claude/skills/<name>/`, names `install.into`, `{"from": "<kit folder>/", "to": "<project folder>/"}`, a field of `install.way` `copy` alone (`setup/kit-check/profile/project/`):

- **Every item of `install.files` lies in `from`**, and each copied file lands at `to` followed by its path after `from`: `skill/loop/SKILL.md` lands at `.claude/skills/loop/SKILL.md`. `install.seeds` and `capabilities.config.file` keep their own paths.
- **Items keep the kit's paths**: those of `install.files`, `capabilities` and `beyond` are checked in the kit's tree, as any other. A `run` names the path in the project, `bash .claude/skills/loop/check.sh`, and the build reads every item at its path in the project: the lines the settings allow, the files the team's documents name, the state folders and the task file the setup appends the first tasks to. A `run` that names the kit's path is not allowed by the settings.
- **`from` and `to` are plain folders**, with a slash at the end: parts of letters, digits, dots, dashes and underscores, none `.` or `..`, none ending in a dot, none git's own folder or a device name of Windows. `to` lies inside the project and never at, in or over a place the team keeps its files in, by the one list of places of `setup/kit-check/profile/project/places.mjs`, which the stop at a kit's own installer reads too, compared the way Windows folds names (case, the long s U+017F folding to `s` among the Unicode folds, and a trailing dot or space of each part): the team's own, `.claude/agents/`, `CLAUDE.md` and `autopilot.config.json`; the personal files of Claude Code, `.claude/settings.local.json` and `CLAUDE.local.md`; the places the build writes, `.github/`, `docs/workflow/`, `docs/ops/`, `docs/cases/`, `.claude/settings.json`, the creator's record, the kit's lock, `.gitignore`, the files `docs/ux/profile.md` and `docs/ux/rules.md` and the folder `docs/ux/platforms/`, while `docs/ux/` is otherwise the project's own; nor at or under a shared file, `.claude/CLAUDE.md` or `.mcp.json`. `.claude/skills/<name>/`, `.claude/rules/<name>/` and `tools/<name>/` are taken; `.claude/` and `docs/` are not, since they hold places of the team.

| Fault | Line |
| --- | --- |
| `into` on another way | `kit profile: install.into is only for install.way copy.` |
| No `from` or no `to`, or another key | `kit profile: install.into.<key> is missing.`, `kit profile: install.into.<key> is not a field.` |
| `from` no plain folder | `kit profile: install.into.from must be a plain folder inside the kit.` |
| `to` no plain folder, such as `../outside/`, `C:/kit/`, `.claude/skills/loop` or `.git/hooks/` | `kit profile: install.into.to must be a plain folder inside the project.` |
| `to` at, in or over a place of the team | `kit profile: install.into.to lies where the team keeps its own files.` |
| An item of `install.files` outside `from` | `kit profile: install.files[<n>] does not lie in install.into.from.` |

An edit that changes `install.into` stops, as [below](#the-edit-of-a-described-kit) says.

### The configuration file of a kit

A kit with a JSON or a TOML configuration of its own names it under `capabilities.config.file`, and the team gets that file filled from the owner's answers, with the kit's other values as the kit has them (`setup/kit-check/profile/config-file.mjs` reads it, `build/render/kit/config/` writes and reads the file):

```json
"config": {
  "files": ["templates/config.toml"],
  "file": {
    "path": "loop/config.toml",
    "format": "toml",
    "from": "templates/config.toml",
    "values": [ { "key": "limits.lines", "answer": "form.maxFileLines" } ]
  }
}
```

- **`path`** is where the file is in the project: in a folder, and in none another tool or the team reads.
- **`format`** is `json` or `toml`, the two the kits of [kits.md](setup/kits.md) use; YAML and the rest have no reader here, so such a profile leaves `file` out.
- **`from`**, optional, is a plain file of the kit at its pin whose text the build starts from, so the kit's other values stay. The check looks it up as an item of the place `config`: `"missing":["config: <from>"]` when the kit does not hold it.
- **`answer`** is one of `project.name`, `project.repository`, `owner.language`, `board.owner`, `board.number`, `form.maxCodePoint`, `form.maxFileLines`, `form.maxFilesPerFolder`, `worktrees.folder`, `roles` (the names) and `checks` (the command lines of `checks.always`, then of the areas whose `folder` is `.`). An answer the spec does not give, such as a board number before the board exists, leaves its key out, or as `from` has it.
- **`key`** is 1 to 5 dotted parts, each `[A-Za-z][A-Za-z0-9_-]{0,39}`, read with `Object.hasOwn`, so `constructor` reads nothing inherited.

| Fault | Line after `kit profile: ` |
| --- | --- |
| `file` beside the default loader | `capabilities.config.file is not for the loader of the default kit, which reads autopilot.config.json.` |
| Another format | `capabilities.config.file.format must be one of json, toml.` |
| `path` at the root, outside the project, with a folder at any depth named `.claude`, `.github`, `.githooks`, `.husky`, `.vscode`, `.idea`, `.cursor`, `.devcontainer`, `.cargo`, `.config`, `.codex`, `.gemini`, `.gitlab`, `.circleci`, `.zed`, `.kiro`, `.continue`, `.windsurf`, `node_modules` or `docs` in any case of letters, or not ending with the format's extension | `capabilities.config.file.path must be a .json or .toml file in a folder of the kit's own.` |
| A malformed key | `capabilities.config.file.values[0].key is not a dotted name.` |
| Another answer | `capabilities.config.file.values[0].answer is not an answer the creator has.` |
| A key that repeats one before it or lies under it or over it | `capabilities.config.file.values[1].key repeats or lies under another key.` |

How the file is written and read:

- **JSON** is written with two spaces and a final line break; with `from`, its values and their order are kept, and a missing key goes to the end of its object.
- **TOML** without `from` holds the top-level keys, then one table per prefix in the order of the profile. With `from` the text is kept line by line: only the value of a mapped key changes and a comment after it stays, a missing key goes to the end of its table and a missing table to the end of the file. The creator reads tables `[a.b]` and one-line values (a string, a whole number, true or false, a list of strings) under a plain key. A mapped key in any other shape (a list over several lines, an inline table, a dotted key, a quoted name, an array of tables, a value under it or a table over it), and every mapped key of a text with a value whose end the reader cannot find (a list or a string over several lines that does not close), stops the build before any write with `the kit's configuration <from> writes <key> in a way the creator does not read, and nothing was written`, and a JSON `from` that is not valid with `the kit's configuration <from> is not valid JSON, and nothing was written`.
- **Ownership does not change.** A file the project already has is the owner's: it is kept, it stands under "Files the project already had, kept as they are", and the proposal lists under `### Settings the kit needs` each mapped key whose value there is not the team's, `- \`<key>\`: \`<value>\``, the value as JSON. This is how a kit already installed keeps its other values.
- **It has a commit of its own**, `Add the configuration of the kit`, and in an edit `Update the configuration of the kit`; an edit whose corrected profile names another path or none removes the earlier file in that commit, headed `Move the configuration of the kit` or `Remove the configuration of the kit`.
- **The edit treats it as it treats `autopilot.config.json`**: it is rewritten while it is as the creator wrote it, and else kept with the mapped keys whose value the creator would set. The number at the key mapped to `board.number` on `main` is the board of the edit's spec when it is a whole number above 0 and is not the number of the starting text a build whose recorded spec gave no board number left there; a number the project or the setup wrote there wins over the owner's answer.
- **`setValues`** of `build/render/kit/config/values.mjs` sets values in such a text and is the one way to write into it, a board number included.
- **The setup** makes the board of a kit whose file maps `board.number` and writes its number there ([setup/described-kit.md](setup/described-kit.md#the-board-in-the-kits-own-configuration)).

### A described kit in a team spec

The `kit` of a team spec takes a profile inline beside its source, with a tag or with a commit, and the build, the proposal and the edit run on it; what the spec reader refuses and why is on [its own page](setup/kit-in-spec.md).

### The kit in the call

The call names the kit as the last part of `$ARGUMENTS`: `kit: {source: <git address>, ref: <tag>}`, with `commit: <40 hex>` in place of `ref` for a kit with no tag. It is read by rule as the spec's `kit`, apart from the owner's description and its language. A part that is not whole is not read as the kit, and the creator asks for the address and the tag. The form and its stops are on [the page of the spec's kit](setup/kit-in-spec.md#the-kit-in-the-call).

### The setup of a described kit

The setup installs the kit of the spec's profile by its way, `manifest`, `copy` or `command`, and takes only the steps that kit has a use for: [setup/described-kit.md](setup/described-kit.md). A `copy` stops before any write at a file it copies onto a path the creator's record lists, equal bytes included, at a link in the project at any path it writes a file to, the lock's included, or at a folder link on the way to a file it copies, with or without `into`; the shared files it copies are listed at the top of the kit's pull request. A kit whose marks `main` tracks is installed already, and the setup installs nothing of it ([setup/installed-kit.md](setup/installed-kit.md)).

### The edit of a described kit

An edit of a team on a described kit (`edit/`):

- **It does not move the team to another kit**, since the files of the old one would stay in the project with nobody to remove them. When the kit on `main` or the one of the new spec has a profile and their sources differ, it stops with `the team on main runs on the kit <source>, and an edit does not move it to another one; nothing was written`. The three spellings of the default kit are one source. A newer pin or a corrected profile of the same source is taken. A record with no spec names no kit, the default one either, so an edit on a described kit stops there with `a kit whose source its record does not give` in place of `the kit <source>`.
- **It does not copy the kit into another folder.** When `install.into` of the new profile differs from the one of the spec on `main`, it stops with `the kit of the team on main is copied into <to>, and an edit does not copy it into <to>; nothing was written`, with `to its own paths` for a profile without `into`, and `copied from <from> into <to>, and an edit does not copy it from <from>` when only `from` changed, since the files the setup copied would stay where they are while the documents name the new folder. The line ends with what the owner does: `; the owner puts install.into back to <recorded into as compact JSON> in the profile and runs the edit again`, or, for a team recorded at the kit's own paths, `; the owner takes install.into out of the profile and runs the edit again`.
- **The read step** takes the roles and the testers from the spec of the record when the profile does not name the default loader, and whenever that spec gives a profile and the project has no `autopilot.config.json`, also when the profile no longer fits its reader.
- **It writes no `.gitignore`**, so a state folder the project does not ignore stands in the answer as `stateNotIgnored` and in the description, for the owner to add.
- **The board stays** at the number the key mapped to `board.number` holds in the kit's own configuration on `main`, as it does at `project.number` of `autopilot.config.json` for the default kit.

### The capabilities

| Key | Core | What it is |
| --- | --- | --- |
| `start` | yes | The entry that starts the work, with at least one command |
| `tasks` | yes | Reading the next task and marking it |
| `update` | no | Updating the installed kit |
| `config` | no | The kit's configuration file |
| `worktrees` | no | A worktree per task |
| `formCheck` | no | A check of the form rules |
| `commitHooks` | no | Git hooks |
| `board` | no | A board with states |
| `roadmap` | no | An ordered list of the work |
| `ownerQuestions` | no | Questions to the owner outside the chat |
| `testers` | no | Testers of a task |
| `review` | no | A review of a change |
| `journal` | no | The run's journal and statistics |
| `cloudChecks` | no | Checks run in the cloud |
| `longRuns` | no | One session after another without the owner |

The core is what no kit can lack: a pinned source, `start` and `tasks`. The shipped profile names every row of the contract below, `autopilot-kit.json` as its `install.way`, and its pin is the tag of `scripts/kit/kit.json`; the unit suite holds the page, the profile and the pin together. What other kits have and lack is in [kits.md](setup/kits.md).

Known limit: the list of clouds the creator offers is the pages of the kit with the section "What the owner sets up": `.claude/skills/autopilot/references/remote-checks.md` when its title is `# Remote checks on <name>`, and every page of `.claude/skills/autopilot/references/clouds/`, named by its title, whose file name holds only Latin letters, digits, `.`, `_` and `-`. A kit that keeps its clouds elsewhere or words the section or the title otherwise offers no cloud until the reader is changed.

## The contract

| Item | Relied on by | How |
| --- | --- | --- |
| `autopilot-kit.json` | `setup/install/manifest/installer.mjs`, `setup/kit-tag.mjs` | The pinned `runKit install` and `readTag` read the manifest (`root`, `files`, `exclude`, `seeds`; regular files only; nothing both a kit file and a seed) |
| `scripts/autopilot/skill.mjs` | `templates/claude.md`, `templates/workflow/autopilot.md`, `templates/workflow/autopilot/run-journal.md`, `templates/agents/tester.md`, `templates/workflow/autopilot/testers.md` | The team runs `node scripts/autopilot/skill.mjs <step>` |
| `scripts/autopilot/skill.mjs: step begin` | `templates/claude.md` | A chat working alone opens its task with it |
| `scripts/autopilot/skill.mjs: step done-here` | `templates/claude.md` | A chat working alone closes its task with it |
| `scripts/autopilot/skill.mjs: step start` | `templates/workflow/autopilot/run-journal.md` | Opens a run and its journal |
| `scripts/autopilot/skill.mjs: step round` | `templates/workflow/autopilot/run-journal.md` | Records a review or fix round |
| `scripts/autopilot/skill.mjs: step baseline` | `templates/workflow/autopilot/run-journal.md` | Runs the checks on main before the work |
| `scripts/autopilot/skill.mjs: step log` | `templates/workflow/autopilot/run-journal.md` | The Lead's events and the handoff |
| `scripts/autopilot/skill.mjs: step decide` | `templates/workflow/autopilot/run-journal.md` | Writes an owner's decision |
| `scripts/autopilot/skill.mjs: step ready` | `templates/workflow/autopilot.md`, `templates/agents/reviewer.md` | Hands a task to the owner once its test cases have tests |
| `scripts/autopilot/skill.mjs: step test-take` | `templates/agents/tester.md`, `templates/workflow/autopilot/testers.md` | A tester's first step |
| `scripts/autopilot/relay.mjs` | `templates/workflow/autopilot/relay.md` | Long runs go through the relay |
| `scripts/autopilot/config/load.mjs` | `setup/kit-tag.mjs` | `checkTag` loads the project's configuration with it |
| `scripts/autopilot/config/load.mjs: export validConfig` | `setup/kit-tag.mjs` | `checkTag` imports it |
| `scripts/autopilot/config/load.mjs: export ConfigError` | `setup/kit-tag.mjs` | `checkTag` tells a refused configuration by this name |
| `scripts/autopilot/kit/kit.mjs` | `setup/install/texts.mjs` | The pull request of the owner's kit tells the owner to run it |
| `scripts/autopilot/kit/kit.mjs: command update` | `setup/install/texts.mjs` | The pull request body of the owner's kit names `kit.mjs update --ref <tag>` |
| `scripts/check-repo-form.mjs` | `build/render/config.mjs` | `FORM_CHECK`, the form check of the built configuration, which the settings allow |
| `scripts/form/check-commit-messages.mjs` | `templates/agents/reviewer.md`, `build/render/settings.mjs` | The reviewer runs it, and the settings allow it |
| `.githooks/` | `build/render/config.mjs`, `build/spec/project/hooks-folder.mjs` | `hooksPath` of the configuration, and the role that writes the hooks |
| `.claude/skills/autopilot/SKILL.md` | `templates/workflow/autopilot.md`, `templates/workflow/team.md` | The `autopilot` skill the docs name |
| `.claude/skills/analyze-autopilot/SKILL.md` | `templates/workflow/autopilot/run-journal.md` | `/analyze-autopilot` after a run |
| `.github/pull_request_template.md` | `build/render/kit/seeds.mjs` | A seed the build writes (`KIT_SEEDS`) |
| `.github/ISSUE_TEMPLATE/task.md` | `build/render/kit/seeds.mjs` | A seed the build writes (`KIT_SEEDS`) |
| `.github/ISSUE_TEMPLATE/bug.md` | `build/render/kit/seeds.mjs` | A seed the build writes (`KIT_SEEDS`) |
| `.github/ISSUE_TEMPLATE/config.yml` | `build/render/kit/seeds.mjs` | A seed the build writes (`KIT_SEEDS`) |
| `docs/workflow/test-cases.md` | `build/render/kit/seeds.mjs` | The seed the build renders for the team |
| `docs/workflow/test-cases.md: the line of the seed` | `build/render/kit/seeds.mjs` | `SEED_OWNER`, the line the build replaces with the project's ownership |
| `docs/workflow/test-cases.md: the line of the device levels` | `build/render/kit/seeds.mjs` | `SEED_LEVELS`, the line the build replaces with the team's device levels |

The project's own `kit.mjs install` is not in the contract: the creator installs with its pinned `runKit`, and no file of the creator relies on the project's `install`.

## An older tag of the owner's kit

The creator writes the files of a team for the version of the kit it builds on, the tag `kit.ref` of the spec names and else the newest tag of the owner's kit, reads that version by [the description it carries](setup/kit-description.md), and records it; the setup installs the recorded version, or a tag the owner names with `--ref` when it holds everything the recorded one's description names. A kit of the owner older than v14.1 is not checked against the contract: the setup loads the project's `autopilot.config.json` with that tag's own loader, before any write, and goes by its answer.

- **The loader takes the configuration:** v6 loads the configuration the creator writes, so v6 is installed, with its lock naming that tag.
- **The loader refuses it:** v1 does not load the configuration, so the setup stops before any write with `the kit at v1 does not load this project's autopilot.config.json: roles.core.model is not a field`, and no branch is made. A setting only a newer kit knows stops an older one the same way, naming the field. The settings the creator asks the owner about are looked for in the kit before that, and the build stops on one it lacks ([setup/kit-settings.md](setup/kit-settings.md)).

A team is written for what its version holds: a version that carries no description is read as the shipped profile less what it lacks, so no text of the team names a step that version does not have.

## The installer of the owner's kit

The setup installs the owner's kit by the installer of the version it installs, never by the creator's pinned one: `checkTag` writes the kit files of that tag into its temp folder, at the commit the team's record names when the setup installs the recorded version, or at the commit the tag points at when the check reads it when `--ref` or the spec names another one, and the setup runs `node <folder>/scripts/autopilot/kit/kit.mjs install --from <source> --ref <tag>` in the project's root, on the first run and on a run again after an undo (`setup/install/manifest/own-installer.mjs`). The creator's own code and suite stay on the pinned kit, so a version that ships what the pinned installer refuses, such as an agent file of its own under `.claude/agents/`, needs no move of `scripts/kit/kit.json`. A kit of any other source keeps the pinned installer.

- **The agent files a version ships** by its manifest are the kit's, read from that version's files and never from a list of names. A role or a tester whose agent file is one of them stops the build and the edit before any write, with `team spec: roles.<name> has the agent file <path>, which the kit at <tag> of <source> ships as its own; give the role another name, and nothing was written.` (`testers.<name>` and `give the tester another name` for a tester). The setup stops before any write when the creator's record lists one, `the kit at <tag> of <source> ships <path>, which the team's record lists as the team's: an edit gives the role another name first, and nothing was written`, or when the project tracks one with other bytes, `... which the project tracks as its own with other bytes: the owner renames or removes it first, and nothing was written`. The read of a team (`edit/read.mjs`) leaves a file the kit's lock lists out of the team's files unless the record lists it, so an edit never writes, changes or removes the kit's agent file.
- **What that installer may write** among the team's files and the personal files of Claude Code: the agent files its version ships, created with the kit's bytes, and nothing else. Any other it creates, changes or removes stops the setup once the undo knows every path it wrote, with `the kit's installer of <tag> changed <paths>, files of the team, which change only through the creator's edit`, or for a personal file `the kit's installer of <tag> changed <paths>, personal files of Claude Code that no kit writes, which the setup does not take`, and the undo takes the install back, an ignored personal file put back byte for byte. An agent file the record lists is never let in. It needs no `--run-installer`, and it places the queue command of the machine as the pinned installer did.
- **It reads the kit from the source**, as the pinned installer did for the owner's kit, and not from a snapshot: the lock it writes must name the commit the setup read, the record's or the other tag's at its check, or the setup stops and undoes the install. A snapshot is sent to by a `url.<base>.insteadOf` in git's environment, which a rewrite of the whole source in the owner's own git configuration outranks.
- **What the setup reads of it** is its command and its lines, `installed <tag>: ...`, `replaced <path>`, `seeded <path>` and `machine command ...`, the same from v1 on; a failure in its own words (`kit: install refused ...`) is passed on as it is, any other as `the kit's installer of <tag> exited with <code>: <its last line>`.

Known limit: a version of a kit of another source installed by its manifest that ships a file under `.claude/agents/` is refused by the pinned installer after the board step, and the setup is undone.

Known limit: the installer of the version runs with no time limit, as the pinned one does in the creator's own process; a hang is stopped by hand, and the setup is run again.

Known limit: a version's installer that fails partway leaves the kit files, seeds and lock it wrote untracked on disk, so the next run stops at uncommitted changes until the owner removes them by hand.

Known limit: a file the version's installer writes beyond its manifest in a shared place (`.claude/rules/`, `.claude/CLAUDE.md`) or under `.git/` is neither committed, listed nor undone.

Known limit: the undo foretells the lock, `.mcp.json` and the line of the state folder by the pinned modules; a version that writes them otherwise has those files moved into the copy the stop names rather than removed when its install is undone.

## What an install writes beside the kit

- **The line of the state folder.** The installer adds `.autopilot/` to the project's `.gitignore`, or makes the file, when git does not ignore that folder yet (`setup/install/manifest/state-line.mjs`). The kit commit holds that file, a `.gitignore` the project itself ignores excepted, and the undo puts it back byte for byte after the switch back to `main`: once the kit commit holds the file, git refuses to switch over other bytes there.
- **The queue command of the machine.** The installer also places the command every session of the computer takes turns through in `~/.claude/resources`, or in `resources/` of the folder `AUTOPILOT_RESOURCES_DIR` names, where only the number of the tag decides which copy stays. The owner's kit does so in a setup too, and the setup prints the installer's line `machine command placed <tag>: <path>` as soon as the installer answers, so a setup that fails after it has said it: the undo leaves the command, which is no part of the project.
- **The setup of a kit from any other source** never writes there, since a fork with a high number would replace the command of every session: the setup points that variable at a temp folder for the length of the install and removes the folder after it (`setup/install/manifest/machine.mjs`). Before the install it prints the step for the owner, `node scripts/autopilot/resources/machine/place.mjs`, when the kit ships that file, and it leaves out the installer's line on the temp folder. This holds for the kit's own installer too (`install.way` `command`), which gets the variable in its environment.
- **After the merge of such a kit** its own commands write there: `kit.mjs update`, also at the tag the project is at, and `place.mjs` each place the queue command of that kit. So its pull request names no update as a check, and the printed step says how the owner keeps the command off: with `AUTOPILOT_RESOURCES_DIR` at another folder for that command.

Known limit: with core.autocrlf on and a .gitignore with LF line ends, the undo of a failed setup leaves git status showing .gitignore as changed though its content is not; git add .gitignore clears it.

Known limit: a kit's own installer that does not read `AUTOPILOT_RESOURCES_DIR` cannot be stopped by it and may write `~/.claude/resources`; what stands before it is the static check, which runs nothing, and the owner's go.

## Out of the contract

Only the creator's own tooling imports these, from its pinned `.kit/`, so a project's kit need not hold them:

- the installer `kit/kit.mjs` (`runKit`), `kit/source.mjs` (`readTag`), `kit/git.mjs` and `kit/manifest.mjs`;
- `kit/project.mjs` (`LOCK_FILE`, `sameContent`, `TEAM_RECORD`), `kit/seed/mcp.mjs` and `kit/seed/state-folder.mjs`;
- `config/load.mjs` and `config/active.mjs` running in the creator's own process;
- `checks/remote/section.mjs` (`remoteSection`) and `checks/remote/account/entry.mjs` (`wholeSection`);
- `parallel/agent.mjs`, `parallel/fields/*` and `parallel/project.mjs`;
- `service/api.mjs`, `shell.mjs` and `gh-burst/refusal.mjs`;
- `check-repo-form.mjs` run on the built branch;
- the kit's test helpers `temp.mjs` and `cli-shim.mjs`, and `strings.ru.json`.

## What a static check cannot see

- A profile's pin by commit is read by its hash, and a host may also serve a commit that was pushed only to a fork of the source: a hash proves what was read, not that the commit is the source's own.
- The words of a profile and the sentences of its `beyond`, which the documents of a team repeat, are not checked against the kit. Neither is a `run`: the check proves that its `held` is in the kit and, when `held` has a form, that `run` holds its name, never that the command is safe or does what the profile says; the same goes for `install.run`.
- The Status, Agent and `Test on` fields the pinned kit sets on the board must be the ones the project's kit reads.
- The `state` of a profile is not checked against the kit, since a run creates the folder: a kit that keeps its state elsewhere leaves it to git, and `.autopilot/` must be the one folder the `start` and `baseline` of the default kit need clean.
- The lock the pinned installer writes must be what the project's `kit.mjs update` reads.
- The configuration must load in the project's loader, which `checkTag` checks at setup, after the static check.
- The kit's skills should link only to docs the build renders.
- The scan reads its items only in these forms: an export declared, listed or re-exported by name in `load.mjs` itself; the steps as the first `const steps = { ... }` object literal; a command as a whole string literal. A pattern written right after a `)`, as in the head of an `if`, is read as division.
