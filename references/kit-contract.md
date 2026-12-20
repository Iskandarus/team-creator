# The kit contract

A team the creator builds runs on the autopilot kit its project installs, and the setup installs that kit. This file lists what any kit must hold for that to work, whatever its source: the owner's kit at Iskandarus/autopilot-kit passes it, and a kit from any other source is checked against it before the creator reads or installs anything from it.

`node setup/kit-check/check.mjs --from <source> --ref <tag>` checks a kit at a tag against this list and prints one line of JSON: `{"ok":true,"source":S,"ref":R,"commit":C}` with exit 0, `{"ok":false,"source":S,"ref":R,"missing":[...]}` with exit 1 when items are missing, or `{"ok":false,"source":S,"ref":R,"reason":...}` with exit 1 when the source or the tag cannot be read, a fetch that fails after the source listed the tag included; the two are told apart by the code of the pinned reader's refusal, never by its words. Without both options it prints its usage on stderr and exits 2. The list it checks is `CONTRACT` in `setup/kit-check/contract.mjs`, kept in the order of the table below; the unit suite holds the two together.

## How the check reads a kit

- **Statically.** It reads the tag's tree with the pinned `readTag` (a bare fetch of the tag, `ls-tree` and `cat-file`) into a temp folder that it removes in the same run, pass or fail. It never imports, spawns or otherwise runs a file of the kit: an export, a step or a command is found by reading the module's text with its comments dropped. A kit's code runs only after the check passed, when the setup loads the project's configuration with it.
- **A ref is a tag.** The pinned `readTag` and installer take only `refs/tags/<tag>`, so a branch name or a commit is refused as a tag the source does not have.
- **Only what the manifest installs counts.** A file counts when the pinned installer's own rules (`readManifest`, `classify`) would install it: matched by `files` and not by `exclude` for a kit file, matched by `seeds` for a seed. A file in the tree that would not be installed counts as missing.
- **In the build and the edit.** A `kit` with a profile is checked against that profile ([its page](setup/kit-in-spec.md)). A team spec's `kit` without one that names a source other than the default kit's three spellings is checked the same way (`setup/kit-check/named.mjs`) before the build or an edit reads anything from it; on a pass the seeds come from the bytes the check read, so the team gets the commit that was checked, and a failure stops it before any write with the missing items, one per line.
- **In the setup.** A kit that the team spec or `--from` names by a source other than the default kit's three spellings is checked the same way before `checkTag` and before any write, and a failure stops the setup with the missing items, one per line. `checkTag` refuses a fetched commit other than the checked one before the kit's loader runs, and keeps what it fetched as a local snapshot of that commit at the tag; the pinned installer reads the kit from that snapshot, pointed at it through git's environment alone while the lock names the source as given, so a tag moved after `checkTag` installs the checked commit and none of the new commit's code runs; a second run that installs a recorded kit again, its branch gone with no pull request, calls `checkTag` afresh with the recorded commit and installs from that new snapshot. Once the installer has written the kit, the setup still compares the commit in the installed lock with the checked one before anything is staged or committed. `git ls-remote --get-url` confirms the redirect in the project, while the installer fetches in a temporary repository of its own, so an `includeIf "gitdir:..."` section of the owner's own git configuration whose `insteadOf` matches only that temporary folder could still send the installer's fetch elsewhere; that comparison of the lock stops another commit fetched that way before anything of it is staged or committed. An install that fails is undone with hooks off: only what the pinned installer wrote is removed, never a file that was on disk before it ran (a path whose name is not plain ASCII or that Windows takes for another name, one git listed before in another case, or one under a folder or a submodule it listed whole, is kept when in doubt and named in the stop), and the setup removes its own branch, naming any path it could not remove and saying after every undo whether the branch was removed. A tracked file this clone marks for git to take as unchanged, `skip-worktree` or `assume-unchanged`, is the owner's in every undo, whatever way the kit is installed: its bytes and permission bits are read before the setup makes its branch, what the setup, the kit or git itself wrote there is put back from those bytes, and its flag is set again when a step dropped it; every other tracked file is put back from the index, one the kit's installer flagged included, and a clone that flags every file has none to put back, which is no failed step. The undo switches back with `core.fileMode=false`, since a file the kit commit holds as running reads as changed on Windows when `core.fileMode` is true. Git refuses to switch over a flagged file the kit commit changed whose bytes, size or time of change are not those of its index entry, so just before the switch such a file is freed of `assume-unchanged` and written from the index, and after the switch, whatever it answered, the undo puts every flagged file back from the bytes read, its absence and its permission bits included. A setup that went through switches back the same way and puts back only the files it freed, and one that cannot stops with `The kit is committed on creator/setup-kit, and nothing was pushed; the branch creator/setup-kit is kept, and a second run stops at it until the owner deletes it; the setup could not <step>`.
- **The answer.** `missing` follows the order of the rows. A missing file is named alone, without its steps, exports, commands or lines. With no manifest, or one the installer refuses, only the manifest is listed, in the installer's words (a symlink, a path both a kit file and a seed, an unsafe path).

## The profile

A kit profile describes one kit as data: where it comes from, how it is installed, and what it has and lacks. A profile is a claim, and the check verifies it against the kit. `node setup/kit-check/describe.mjs [--profile <file>]` reads a profile (the shipped `setup/kit-check/profile/autopilot-kit.json` of the default kit when none is given), reads the kit at the profile's source and pin without running it, and prints one line of JSON. `node setup/kit-check/browse.mjs --from <source> (--ref <tag> | --commit <40 hex>) [--file <path>]` lists the regular files of a kit at a tag, or at a commit a branch or a tag of its source holds, and prints one file's text, as one line of JSON, so the creator can read a kit it has no profile for and write one; it skips symlinks and runs nothing of the kit. The files of a team are rendered from a profile ([its documents](#the-documents-of-a-team) and [the rest](#the-files-outside-the-templates)), and so are the texts of [its proposal](#the-proposal-of-a-team). A team spec gives the profile of its kit [inline](setup/kit-in-spec.md); a kit it names without one is checked against [the contract](#the-contract) with `check.mjs`, and the setup installs a described kit by its way ([its own page](setup/described-kit.md)).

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
| `capabilities.<key>.words` | The kit's own words by a plain name, for example `{"done": "Done"}`; not checked against the kit. The documents of a team read `task` and `done` of `tasks` and every word of `board` ([below](#the-words-of-a-kit)) |
| `capabilities.tasks.entry` | Optional: the line of a task in the kit's own task list, holding `{title}`, which the setup appends once per first task to the first plain file of `tasks.files` ([how](setup/described-kit.md#the-first-tasks-in-the-kits-own-file)); a text by the rules below, and refused without `{title}`, with no plain file in `tasks.files`, with `words.task` `issue`, and under any other capability |
| `capabilities.config.file` | Optional: [the configuration file of the kit's own](#the-configuration-file-of-a-kit) the team gets, filled from the owner's answers |
| `beyond` | Optional: what the kit has beyond the capabilities, a list of `name`, `sentence`, `run` and `held` |
| `state` | Optional: [the folders](#the-state-folders-of-a-kit) of the project in which the kit keeps the state of its runs; none when it is absent |
| `marks` | Optional: paths of the project that show the kit is installed there, at least one, each a plain file or a folder with a slash at its end inside the project; not looked for in the kit, and never beside a configuration file that maps `board.number` or the board of the default kit ([a kit the project holds already](setup/installed-kit.md)) |

- **An item** is `<path>`, `<folder>/`, or `<path>: <form> <name>`. The form is `step` (a key of `const steps`), `export`, `command` (a whole string literal) or `text` (words found in the file, comments included); the first three are found with comments dropped. Only a regular file counts as held, so a symlink or a submodule does not.
- **Paths** are the project's for the way `manifest` and the source's own for the other two. With `manifest`, an item of `install.seeds` must be one of the manifest's seeds, and any other item may be a kit file or a seed. A path has printable ASCII only, with no backslash, colon, backtick or `*`, and no part of it starts with `-` or starts or ends with a space; it is not absolute, has no empty, `.` or `..` part, and lies in no `.git` folder. With `command`, the items keep the paths of the kit's tree, since the installer puts its files where it chooses and the check cannot see where; the documents name them as files of the kit's repository ([below](#the-documents-of-a-team)), and no field maps a tree folder to an installed one.
- **A copy keeps off the team's places.** Each item of `install.files` of `install.way` `copy`, at its path in the project, lies in none of the places of [the one list](#a-kit-copied-into-another-folder), under no shared file as if that file were a folder, and not at or under the kit's own configuration file `capabilities.config.file.path`; a folder item lies at, in or over none of those places. The shared files themselves, `.claude/CLAUDE.md`, `.mcp.json` and what lies under `.claude/rules/`, are taken. The first item that breaks it is refused before anything is fetched with `kit profile: install.files[<n>] lies where the team keeps its own files.` An item whose path in the project has a part that is not plain, a part ending in a dot or a space, holding `~<digit>` (a short name), a `:` or a backslash, a device name of Windows, or a character outside printable ASCII, is refused there too with `kit profile: install.files[<n>] is not a plain file of a project.`; the places are judged first, so `CLAUDE.md.` keeps the line above, and the setup stops at such a name under a copied folder by the same judgement ([how](setup/described-kit.md)). This is stricter than the stop at a kit's own installer, which may write the places the build writes: the profile is checked before the creator's record is read.
- **Texts** (`run`, `name`, `sentence`, the values of `words`, the name in an item) are one line of at most 200 characters with no control character, no invisible or direction-changing character (Unicode's format characters), no lone surrogate and no backtick.
- **A command proves itself.** When `held` has a form, `run` holds its name as a word of its own, between spaces, quotes, equals signs or the ends of the line.
- **What was not confirmed is written as `lacks`**, and a field the format does not know is refused.

### The state folders of a kit

Git must not hold the state of a kit's runs, so the build adds each folder of `state` the project does not ignore yet to its `.gitignore`, as the line it is in the profile. A line of `.gitignore` can do more than ignore one folder, so only these are taken (`setup/kit-check/profile/state.mjs`):

- **One or two folder names, each with a slash after it** (`.loop/`, `var/kit/`). A name has letters of A to Z, digits, dots, dashes and underscores, starts with none of the marks git reads as something else, such as `!`, `#` or `*`, and is not git's own folder.
- **No folder the team keeps its files in**, nor one inside it, in any case of letters: `.claude/agents/`, `.github/`, `docs/workflow/`, `docs/ops/`, `docs/cases/` and what holds them. Git matches a line of one name at any depth, so `workflow/` hides `docs/workflow/` and is refused too; a line of two names counts from the root alone.
- **No folder that holds a file the profile names** under `tasks.files` or `roadmap.files`, at its path in the project, since git must hold the task list and the roadmap.

The folder is not looked for in the kit: a run creates it.

### A kit copied into another folder

A kit whose files sit in one folder of its repository but work from another folder of the project, such as a skill kept under `skill/<name>/` that Claude Code loads from `.claude/skills/<name>/`, names `install.into`, `{"from": "<kit folder>/", "to": "<project folder>/"}`, a field of `install.way` `copy` alone (`setup/kit-check/profile/project/`):

- **Every item of `install.files` lies in `from`**, and each copied file lands at `to` followed by its path after `from`: `skill/loop/SKILL.md` lands at `.claude/skills/loop/SKILL.md`. `install.seeds` and `capabilities.config.file` keep their own paths.
- **Items keep the kit's paths**: those of `install.files`, `capabilities` and `beyond` are checked in the kit's tree, as any other. A `run` names the path in the project, `bash .claude/skills/loop/check.sh`, and the build reads every item at its path in the project: the lines the settings allow, the files the team's documents name, the state folders and the task file the setup appends the first tasks to. A `run` that names the kit's path is not allowed by the settings.
- **`from` and `to` are plain folders**, with a slash at the end: parts of letters, digits, dots, dashes and underscores, none `.` or `..`, none ending in a dot, none git's own folder or a device name of Windows. `to` lies inside the project and never at, in or over a place the team keeps its files in, by the one list of places of `setup/kit-check/profile/project/places.mjs`, which the stop at a kit's own installer reads too, compared the way Windows folds names (case, the long s U+017F folding to `s` among the Unicode folds, and a trailing dot or space of each part): the team's own, `.claude/agents/`, `CLAUDE.md` and `autopilot.config.json`; the personal files of Claude Code, `.claude/settings.local.json` and `CLAUDE.local.md`; the places the build writes, `.github/`, `docs/workflow/`, `docs/ops/`, `docs/cases/`, `.claude/settings.json`, the creator's record, the kit's lock and `.gitignore`; nor at or under a shared file, `.claude/CLAUDE.md` or `.mcp.json`. `.claude/skills/<name>/`, `.claude/rules/<name>/` and `tools/<name>/` are taken; `.claude/` and `docs/` are not, since they hold places of the team.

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
- **`format`** is `json` or `toml`, the two the kits of [kits.md](kits.md) use; YAML and the rest have no reader here, so such a profile leaves `file` out.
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

The core is what no kit can lack: a pinned source, `start` and `tasks`. The shipped profile names every row of the contract below, `autopilot-kit.json` as its `install.way`, and its pin is the tag of `scripts/kit/kit.json`; the unit suite holds the page, the profile and the pin together. What other kits have and lack is in [kits.md](kits.md).

### The documents of a team

`teamFiles` of `build/render/files.mjs` takes a profile `validProfile` read, and the shipped one when none is given. The build and the edit give the profile of the spec, and an edit renders the earlier version with the profile of the recorded spec. `build/render/kit/value.mjs` turns the profile into the `kit` value of the templates, with `named.mjs` beside it for what a kit has under names of its own. The value tells the states of a capability apart:

- **Lacked** (`kit.lacks.<key>`): the documents name nothing of it, the document of its own is not written, and the table below says what stands instead.
- **Held by the default kit's own item** (`kit.own.<name>`): a sentence that names a command or a file of the default kit stays literal in the template, under the condition that the profile names exactly that item under the capability the sentence is about. `OWN` of `value.mjs` lists the items by capability; an item another capability names does not count, so an item two capabilities share gets an entry in each.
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
- **What a kit has `beyond`** goes into `docs/workflow/team.md` alone, as the profile has it. It is the text of another kit, so it is put in as a value, never read as a template, and never into `.claude/agents/`.
- **The long runs, the journal and the cloud checks of another kit** stand together in the section "What the kit does in a run" of `docs/workflow/autopilot.md`, since such a kit gets no `relay.md` and no `run-journal.md`.
- **The agents' files name no command and no file of another kit.** Their text is what every agent is told to do, so they point to `CLAUDE.md`, which names the kit's form check, and to `docs/workflow/autopilot/testers.md`, which names its step for a tester. The one thing they take from such a profile is its word for a task.
- **The default team is recorded by its bytes** in `test/build/kit-profile/default-team.json`, the sha256 of every file of the model specs and the recorded runs. A change made to the default team on purpose records it again with `node test/build/kit-profile/default-team.mjs`, and the diff of the record shows which files of which team moved.
- **The names of a capability** that may not stand in the documents of a team without it are in `test/build/kit-profile/names.mjs`, and a new sentence about a capability adds its names there.

### The words of a kit

| Word | What the documents do with it |
| --- | --- |
| `task` of `tasks` | The documents call a task by it. `issue` says that the tasks are GitHub issues: the agents read them with `gh issue view`, and the test cases stand in the issue. A profile of a kit whose tasks are elsewhere gives another word, or none for "task" |
| `done` of `tasks` | How a finished task is marked in the task list, in code marks; "done" without it |
| The words of `board` | The states of the work, in the order of the profile. The sentences on the default board are said only when the words are those of the shipped profile, so a kit with the default `status` step and other columns gets its own columns |

- **The word for a task is used only when it is a word or two of Latin letters** (A to Z), at most 30 characters, so no letter of another script and none that nobody sees stands in an English file. It is the only text of another kit that reaches `.claude/agents/`, and a whole sentence there would be an instruction to an agent; any other value is read as no word.
- **The other texts stand in code marks**, which a profile's text cannot close, since it holds no backtick.
- **The test cases of a task that is not an issue** live in `docs/cases/<slug>.md` on the task's branch, written by the Lead before the work: a line of a task list has no room for a table, and the description of a pull request comes after the work. The owner's decision on an agreed case is written by the Lead into the same file, beside the case: there the reviewer looks for it, since it takes a case changed, loosened or removed without one as tampering. An added case is no tampering, since the Lead adds one for a bug found in the work. The folder gains a file with every task, so `CLAUDE.md` takes it out of the limit of files per folder, and the configuration of the default kit's loader exempts it from `folder-size`.
- **The mark of a finished task** in a task list that is a file of the project is the Lead's last commit on the task's own branch, after the review and before the owner is asked to merge, and the row of a roadmap that is a file leaves in the same commit, unless that file belongs to the task list too, where the mark stands in the row. Nobody writes to `main`, so the merge is what puts the mark there: `main` shows a task as done exactly when it is merged, the last task is marked too, and two branches never carry one mark. It is not the first commit of the branch, since a loop that reads the list in the checkout would take an unfinished task for a done one. A list or a roadmap counts as a file when the profile names a file under the capability, whatever commands stand beside it: a command that marks a task writes into that file, and after the merge nobody commits such a change to `main`. Only a list with commands and no file is marked after the merge.

### The files outside the templates

"Own" means here that the profile names the default kit's item under that capability (`kit.own`).

| In the profile | What the team gets |
| --- | --- |
| `config` lacked or of another kit | No `autopilot.config.json`. The answers of the spec are still checked by the pinned loader, since the documents and the settings are made from them, and a refusal names the field of the spec and not the file. With `config.file`, [that file](#the-configuration-file-of-a-kit) |
| `commitHooks` without `.githooks/`, read at its path in the project | No `hooksPath` in the configuration, and `withHooksFolder` gives `.githooks/` to no role |
| `formCheck` lacked or of another kit, with the default loader | The loader takes no configuration without a form check: the kit's own first line the settings may allow, else the default one |
| `testers` lacked | No `testers`, no tester among `agents`, no `qa` and no `testCases.desktopPaths` |
| `roadmap` or `ownerQuestions` not own | No `.mcp.json`: its one server is the autopilot service's |
| `roadmap` lacked | The task template is "A piece of work" |
| Tasks that are not GitHub issues | No `.github/ISSUE_TEMPLATE/`, `docs/workflow/test-cases.md` with the cases in `docs/cases/<slug>.md`, and the exemption of that folder in the configuration |
| `tasks` without the default `ready` | The Lead ticks the list of the pull request and checks the tests of the cases itself |
| `worktrees`, `board`, `review`, `journal`, `longRuns`, `update` | Nothing: only the documents speak of them |

A profile with the default loader and no board is refused by the spec reader ([kit-in-spec.md](setup/kit-in-spec.md)), so the build no longer reaches a team of that shape; the cases that render one through `teamFiles` directly, the board example of TC-kit-fallbacks-01 and TC-kit-own-files-02, stay as they are.

`service`, `worktrees`, `deviceCheck` and `project` stay in the configuration of a kit that lacks what they are for, since the default loader requires them; a kit without that loader has no such file, and its spec may leave the first two out.

**Whose seeds.** A seed is the kit's own, from the checked commit, when `install.seeds` names it, the kit is not installed by its own installer, and it has the default `ready` and keeps its tasks in GitHub issues. Otherwise the creator writes its own version (`build/render/kit/seeds.mjs`), because the documents of a team rely on the Done list of the pull request and on the table of the cases. Its version of `docs/workflow/test-cases.md` is the template `templates/workflow/test-cases.md`; for the default kit it gives the same bytes as the pinned seed, which the unit suite holds, so a seed that changes with a new pin shows there. A kit's own `test-cases.md` without the two lines the build fills in stops the build in one line before any write.

### The proposal of a team

The descriptions (`build/render/body.mjs`, `edit/body.mjs`), the commit messages (`build/render/kit/commits.mjs`), the form check (`build/form/check.mjs`) and the lines of `.gitignore` (`build/gitignore.mjs`) take a profile, and the shipped one when none is given; `build/propose.mjs` and `edit/propose.mjs` give the one of the spec the build kept. The sentences on the kit are in `build/render/kit/proposal.mjs`. A kit is the default one here only when its whole profile is the shipped one.

| Place | For a kit that is not the default one |
| --- | --- |
| What changed | The files that are written, and no other |
| The kit, a section of its own | The source and the pin, with the commit the check read for a tag; each form check command the settings do not allow, also one that starts the default check by another line than `node scripts/check-repo-form.mjs` and plain words after it, so one that starts a second command is named; the testers of the spec a kit without testers leaves out; the configuration files of the kit, which nobody writes, or with `config.file` that file, written from the answers or the project's and kept |
| The roles | No tester the kit cannot serve |
| Registering in the service, the Telegram bot | Only with the default `ask` |
| The form line | With the default form check, as in a fork, `The creator's own copy of the form check on this branch: ...`, since nothing of that kit was run. With no form check, or one of the kit's own, that no tool checked the form rules on the branch |
| Next | The kit is installed, and the team takes its first task from its task list |
| Commit messages | Nothing of the default kit; the message of `.gitignore` names the state folders, and the kit's own configuration has a commit of its own |
| Settings the kit needs | With `config.file` and a file the project already has there, each mapped key whose value in it is not the team's |

- **The checks of the project the settings leave out stand in a section of their own for every kit**, `The checks the settings do not allow`, right after `The kit` or after `The roles`: `build/render/permissions/left-out.mjs` names each check `entryOf` gives no entry, once, with the advice to put it into a script file. It is no row of this table, since the default kit has it too.
- **A form check that is not the default kit's is never run by the creator**, even when the project has the file: the proposal runs on the owner's machine before anyone there has read that code.
- **An edit keeps its commit for the configuration files** on a kit that has none, since it may remove those a corrected profile no longer names. The heading follows what went, and what else changed in the commit: `Remove the autopilot kit configuration`, or `Remove the autopilot kit configuration and update the roadmap server`.
- **An edit names every file it removes.** The agent of a dropped role or tester stands beside that role, and any other file, such as the run journal's guide on a kit that now lacks the journal, under "Files of the team the new spec no longer has".
- **An edit that removes the issue templates**, since the tasks are no longer GitHub issues, says so in the heading of its commit: `Update the pull request template and remove the issue templates`.
- **What a profile brings into a description stands in code marks**, which it cannot close. A commit message takes only the state folders.
- **The texts of the default kit are recorded by their hashes** in `test/build/kit-profile/proposal/record.json`; a change made to them on purpose records them again with `node test/build/kit-profile/proposal/record.mjs`.

### What the settings may allow

`.claude/settings.json` of a team decides what its agents run without asking the owner, and a profile is a claim by whoever wrote it. So a profile gives the settings as little as it can (`build/render/settings.mjs`, `build/render/kit/form-check.mjs`).

- **The two checks of the default kit**, `scripts/form/check-commit-messages.mjs` and `scripts/check-repo-form.mjs`, are allowed with any argument when the profile names them under `commitHooks` and `formCheck` and the kit is not installed by its own installer. This goes by the item, whatever the source of the kit: in a kit from another source the file is that kit's code, which can do without an argument all it can do with one, so a fixed line would hold nothing back.
- **Of another kit only a command under `formCheck`**, because the agents run no other command of a kit themselves. Nothing of any other capability, of `install` or of `beyond` reaches the settings.
- **The entry is the exact line**, with no `*`, so another argument is asked about.
- **The words are plain**: split at single spaces, each has only letters, digits and `_ . / = @ , + -`. That leaves out wildcards, quotes, variables, substitutions, pipes, redirections, a second command and a placeholder.
- **The program is the kit's own proven file**: `./` and the path of `held`, or `node`, `python`, `python3`, `bash` or `sh` with exactly that path as the next word, so no option such as `-e` or `--import` stands before it. The path without `./` counts only when it holds a `/` and no `=`: a shell looks a bare name up among the installed programs, so a kit with a file named `gh` would get the real one, and it reads `A=b/c` as a variable before another command. After `bash` or `sh` the path must hold a `/` too: a shell given a bare name that is not in the current folder looks it up in `PATH`, so `bash npx -y <package>` in a kit that names a file `npx` would start the installed one. `node` and `python` look nothing up in `PATH`. `node inspect` and `node debug` start a debugger on the next word, whatever file has that name.
- **No word is `merge`, `push` or `force`**, in any case, also after dashes, a dot or a slash, and also as the start of a longer word at a sign, such as `--force-with-lease` or `--push=all`.
- **The kit is installed by `manifest` or `copy`**, where the path of `held` is the project's, under `into.to` for a kit [copied into another folder](#a-kit-copied-into-another-folder). Its own installer may put the file anywhere.
- **A command that does not pass is left out**, which is no refusal of the kit: Claude Code asks the owner when an agent runs it, and the team's pull request names it.
- **The deny list is the same for every kit**, and no field of a profile adds to it or removes from it.

**What this cannot stop.** An allowed script of the kit can do anything its author wrote, a merge included: the deny list reads the command line, not what a script does. With `copy`, the spec's reader refuses an item of any capability or of `beyond` that `install.files` does not copy, whether a command or `files` names it, so every script the settings allow is one of the kit's own files and not a path the project may fill with something else. A folder, such as `.githooks/`, passes with one file inside it copied, since no line of the settings runs a folder. The owner sees the entry in the team's pull request, which names the kit, and merges it or not.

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
| `scripts/autopilot/kit/kit.mjs` | `setup/install/texts.mjs` | The pull request of the kit tells the owner to run it |
| `scripts/autopilot/kit/kit.mjs: command update` | `setup/install/texts.mjs` | The pull request body names `kit.mjs update --ref <tag>` |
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

The creator reads the kit at the tag `scripts/kit/kit.json` pins and writes the files of a team for it, while the setup installs the tag the owner names, in `kit.ref` of the spec or with `--ref`, and else the newest one. A kit of the owner older than v14.1 is not checked against the contract: the setup loads the project's `autopilot.config.json` with that tag's own loader, before any write, and goes by its answer.

- **The loader takes the configuration:** v6 loads the configuration the creator writes, so v6 is installed, with its lock naming that tag.
- **The loader refuses it:** v1 does not load the configuration, so the setup stops before any write with `the kit at v1 does not load this project's autopilot.config.json: roles.core.model is not a field`, and no branch is made. A setting only a newer kit knows stops an older one the same way, naming the field.

Known limit: a text of the team may name a step the older kit does not have, since the texts are written for the pinned kit; the owner updates the project's kit with `node scripts/autopilot/kit/kit.mjs update --ref <tag>`.

## What an install writes beside the kit

- **The line of the state folder.** The installer adds `.autopilot/` to the project's `.gitignore`, or makes the file, when git does not ignore that folder yet (`setup/install/manifest/state-line.mjs`). The kit commit holds that file, a `.gitignore` the project itself ignores excepted, and the undo puts it back byte for byte.
- **The queue command of the machine.** The installer also places the command every session of the computer takes turns through in `~/.claude/resources`, or in `resources/` of the folder `AUTOPILOT_RESOURCES_DIR` names, where only the number of the tag decides which copy stays. The owner's kit does so in a setup too, and the setup prints the installer's line `machine command placed <tag>: <path>`. A kit from any other source never writes there, since a fork with a high number would replace the command of every session: the setup points that variable at a temp folder for the length of the install and removes the folder after it (`setup/install/manifest/machine.mjs`), and before the install it prints the step for the owner, `node scripts/autopilot/resources/machine/place.mjs`, when the kit ships it.

## Out of the contract

Only the creator's own tooling imports these, from its pinned `.kit/`, so a project's kit need not hold them:

- the installer `kit/kit.mjs` (`runKit`), `kit/source.mjs` (`readTag`), `kit/git.mjs` and `kit/manifest.mjs`;
- `kit/project.mjs` (`LOCK_FILE`, `sameContent`, `TEAM_RECORD`), `kit/seed/mcp.mjs` and `kit/seed/state-folder.mjs`;
- `config/load.mjs` and `config/active.mjs` running in the creator's own process;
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
