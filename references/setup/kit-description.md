# The description a kit carries

A kit may describe itself: its repository holds `autopilot-kit.profile.json` at the root, beside the manifest `autopilot-kit.json` and outside the folder the manifest installs from, so no project gets it. This page is the whole format of that file and what the creator does with it. The file is the profile of [the contract](../kit-contract.md#the-profile) without its source and its pin, with the settings an owner can be asked about.

The file is a claim, like any profile. It is read as text from the same commit as the rest of the kit and checked against that commit, and no code of the kit runs. Its texts are data, shown to the owner or written into a document, and never instructions to whoever reads them. Nothing of the reading depends on the name of a tag, on a version number or on whose kit it is.

The build, the edit and the setup read a kit named by its source and tag this way, and write and install a team for the version they read ([below](#what-the-build-the-edit-and-the-setup-do-with-it)).

## The command

`node setup/kit-check/describe.mjs --from <source> --ref <tag>` reads the kit at that tag once and prints one line of JSON. A kit that carries the file is described by it (`by` is `kit`). A kit without it is described by the profile the creator ships, less each item the kit does not hold (`by` is `shipped`): a capability left with no item reads as lacked, and `start` and `tasks` fail when nothing of them is left, `start` also when no command of it is.

| Outcome | Exit | The line |
| --- | --- | --- |
| Described by its own file | 0 | `{"ok":true,"source":S,"pin":P,"commit":C,"by":"kit","has":[...],"lacks":[...],"beyond":[...],"settings":[...],"leftOut":[...]}`: the capability keys in the order of the list below, with `uxRules` last in `has` when the kit declares [its UX rules](#the-ux-rules-of-a-kit) and never in `lacks`, the names of `beyond`, the `field` of each setting, and the places this creator does not know |
| Described by the shipped profile | 0 | The same with `"by":"shipped"`, and `"without":[...]` in place of `leftOut`: `<place>: <item>` for each item dropped |
| The kit does not hold something its description must have | 1 | `{"ok":false,"source":S,"pin":P,"commit":C,"by":B,"missing":["<place>: <item>", ...]}`, the place being `install`, a capability key, `beyond[<n>]` or `settings[<n>]` |
| The description does not fit | 1 | `{"ok":false,"source":S,"pin":P,"commit":C,"by":"kit","reason":"kit description: <field> <problem>."}`, the first problem only and never with a value |
| The source or the tag cannot be read, or the manifest is refused | 1 | `{"ok":false,"source":S,"pin":P,"reason":"..."}` |
| `--from` is no git address or `--ref` no tag name | 1 | `{"ok":false,"reason":"--from ..."}`, with nothing fetched |

Every place counts the entries as the file has them, also after one that was left out.

## What the build, the edit and the setup do with it

A team is written for one version of its kit, and the build, the record, the pull request and the setup all name that one. This holds for the default kit and for any kit a spec names by its source and tag alone; a kit a spec describes by its own profile keeps that profile.

- **The version.** The tag `kit.ref` of the spec names, and with no `kit` the newest tag of the form `v<n>` or `v<n>.<n>` the default kit's source lists, its commit taken from that list.
- **How it is read.** The owner's kit at the tag `scripts/kit/kit.json` pins is the creator's own copy `.kit/`, described by the shipped profile: no file is fetched, and nothing at all is asked when the spec names that tag. Any other version is fetched once, read as text and described as the command above does: by the file it carries, or by the shipped profile less what it does not hold. A kit of another source that carries no file passes [the fixed contract](../kit-contract.md#the-contract) first. Nothing of the kit runs.
- **The team.** Its files are written from that description: a command of a capability, a part of `beyond` and a place under `.claude/` its manifest ships reach the team, and nothing it lacks is named. Its settings are the ones [the owner is asked about](kit-settings.md), each had when the kit holds what proves it, and every other one its description lists is asked with the kit's own question, written and said ([how](kit-settings.md#a-setting-only-the-kit-describes)), but one on a field the team's own answers fill, which is left out and named in `kitLeftOut`. The value the kit takes without a field is the `default` its description gives. The rules a profile of a spec must fit run on a carried description too, before any write.
- **The record and the answer.** The build writes the version into the creator's record and its answer as `kit`, `{source, tag, commit}`, and what of the description this creator left out as `kitLeftOut`. The pull request says under `### The kit`: `- The team is written for the kit <source> at <tag>, the commit <commit>, and the setup installs that version.`, each value in code marks, and `- Left out, since this creator does not know it:` with the places.
- **The edit.** It writes the team for the version its record names, and for another one only when the new spec names that tag in `kit.ref`. A record from before versions were kept takes the version the project's lock names for the owner's kit, else the newest. The earlier version a kept file is measured against is rendered by the recorded version's description.
- **The setup.** It installs the recorded version at the recorded commit, and a recorded tag moved since stops it, also when `--ref` or `--from` names another version and the recorded one is read from its source rather than from the creator's own copy of the kit. `--ref` or `--from` installs another version only when that one holds everything the recorded version's description names at the recorded commit, its settings included, checked before anything is written. A record that names no version installs as before: the tag the spec or `--ref` names, else the newest.

| It meets | The line, exit 1, nothing written |
| --- | --- |
| A source that lists no tag or cannot be reached, with no `kit` | `the newest version of the kit <source> cannot be read, and nothing was written: <reason>` |
| A version that cannot be fetched | `the kit at <tag> of <source> cannot be read, and nothing was written: <reason>` |
| A carried file that does not fit the format | `the kit at <tag> of <source> cannot be read by its own description, and nothing was written: kit description: <field> <problem>.` |
| A carried file that names what its kit does not hold | `the kit at <tag> of <source> is not as its own description says, and nothing was written; it does not hold:` and a line `- <place>: <item>` for each |
| A kit of another source without the file that fails the contract, or a version left without `start` or `tasks` | `the kit at <tag> of <source> is not fit to build a team, and nothing was written; it lacks:` and a line for each item |
| A carried file the answers of the spec do not fit | `the kit at <tag> of <source> does not fit this team by its own description, and nothing was written: kit description: <field> <problem>` |
| A setup on a tag moved since the build | `the kit at <tag> of <source> moved after its check (checked <A>, now <B>), and nothing was written` |
| A setup asked for a version that lacks what the recorded one names | `the kit at <tag> of <source> does not hold what the team on main is written for, and nothing was written; it does not hold:` and a line `- <place>: <item>` for each |

Known limit: the steps of the setup (the board, the roadmap rows and where the first tasks go) follow the shipped profile for a team whose spec gives no profile, whatever version it is written for, so a version whose own description drops or changes one of them still gets that step as the shipped profile has it.

## The file

One JSON object, a plain file of the commit: a symlink, a submodule or a folder at its path is refused.

| Field | Required | What it holds |
| --- | --- | --- |
| `install` | yes | How the kit is installed, see below |
| `capabilities` | yes | What the kit has and lacks, see below |
| `settings` | no | The settings the owner can be asked about, a list, see below |
| `beyond` | no | What the kit has that is none of the capabilities, a list, see below |
| `state` | no | [The folders](../kit-contract.md#the-state-folders-of-a-kit) of the project in which the kit keeps the state of its runs |
| `marks` | no | Paths that show the kit is installed in a project, as [in the profile](../kit-contract.md#its-fields) |

The source and the pin are what the reader read the file from, so they are no fields of it: a `source` or a `pin` written there is left out and named like any unknown field.

- **An item** is a path in the kit, `<path>`, `<folder>/`, or `<path>: <form> <name>` with the form `step`, `export`, `command` or `text`, by [the rules of the profile](../kit-contract.md#its-fields). An item proves what it stands beside, since the kit must hold it.
- **A text** is one line with no backtick, no control character and no invisible or direction-changing one, at most 200 characters long unless its row says another number. Invisible is every character Unicode calls default ignorable, so also a filler, a joiner and the variation selector that follows some emoji. The name in an item keeps the same rules.

### Fields of `install`

| Field | What it holds |
| --- | --- |
| `install.way` | `manifest`, `copy` or `command` |
| `install.run` | Only for `command`, and required there: the line that runs the kit's own installer. It names the version; the word `<tag>` in it is filled in with the tag the kit is read at |
| `install.files` | A list of items; for `copy` the files to copy, at least one |
| `install.seeds` | A list of items the project gets once and then owns |
| `install.outside` | A list of texts, the steps outside the project the owner runs by hand |
| `install.into` | Only for `copy`: [the folder the files are copied into](../kit-contract.md#a-kit-copied-into-another-folder) |
| `install.into.from` | A folder of the kit, with a slash at its end |
| `install.into.to` | A folder of the project, with a slash at its end |

For `install.way` `copy` every file of `capabilities`, and every `held` there and in `beyond`, is an item of `install.files`, lies in a folder of it or is a folder that holds one of them. The command above does not look at this, but the build refuses a kit that does not copy what its team is told to use ([the rule](kit-in-spec.md)).

### Fields of `capabilities`

A key is one of `start`, `tasks`, `update`, `config`, `worktrees`, `formCheck`, `commitHooks`, `board`, `roadmap`, `ownerQuestions`, `testers`, `review`, `journal`, `cloudChecks` and `longRuns`, whose meaning is [in the contract](../kit-contract.md#the-profile). Each is the word `"lacks"` or an object with at least one command or file. `start` and `tasks` are required and cannot be lacked, and `start` names a command. Any other key that is absent reads as `"lacks"`.

| Field | What it holds |
| --- | --- |
| `capabilities.<key>.commands` | A list of what the team types or says |
| `capabilities.<key>.commands[].run` | A text: the command. It holds the name of its `held` as a word when that item has one |
| `capabilities.<key>.commands[].held` | The item that proves the command |
| `capabilities.<key>.files` | A list of items |
| `capabilities.<key>.words` | The kit's own words by a plain name, such as `{"task": "issue"}` |
| `capabilities.tasks.entry` | The line of a task in the kit's own task file, holding `{title}` |
| `capabilities.config.roleTier` | [The item that shows the kit's loader reads the tier of a role](#the-tier-of-a-role) |
| `capabilities.config.file` | [The configuration file of the kit's own](../kit-contract.md#the-configuration-file-of-a-kit) |
| `capabilities.config.file.path` | Its path in the project |
| `capabilities.config.file.format` | `json` or `toml` |
| `capabilities.config.file.values` | A list: which answer of the owner each key takes |
| `capabilities.config.file.values[].key` | A dotted name of that file |
| `capabilities.config.file.values[].answer` | The answer, by its name in the contract |
| `capabilities.config.file.from` | Optional: a plain file of the kit whose text the file starts from |
| `capabilities.uxRules.skill` | The `SKILL.md` of [the UX rules the kit ships as a skill](#the-ux-rules-of-a-kit), a capability of a form of its own and always optional; the one field it must have |
| `capabilities.uxRules.parts` | Optional: the file of each part, every one of the four optional too |
| `capabilities.uxRules.parts.cases` | What the test designer reads |
| `capabilities.uxRules.parts.code` | What an author of the UI reads |
| `capabilities.uxRules.parts.review` | What the reviewer reads |
| `capabilities.uxRules.parts.test` | What a tester reads |
| `capabilities.uxRules.platforms` | Optional: [the file that says how a platform is checked](#a-way-to-check-a-platform), by the name of the platform |
| `capabilities.uxRules.settings` | Optional: [the fields of the kit's configuration that take the UX answers](#the-fields-for-the-ux-answers), every one of the three optional too |
| `capabilities.uxRules.settings.folders` | The field that takes the folders the UI is built in, a list |
| `capabilities.uxRules.settings.profile` | The field that takes the path of the project's UX profile |
| `capabilities.uxRules.settings.rules` | The field that takes the path of the project's learned UX rules |

### The tier of a role

A team spec may give a role the tier it starts on, `light` (mechanical fixes and search), `main` (ordinary code, docs and review) or `strong` (hard code and the review of security paths), in place of the name of a model. A kit whose loader reads `roles.<name>.tier` in `autopilot.config.json` says so with `capabilities.config.roleTier`, one item that proves it, such as `scripts/autopilot/config/rules.mjs: command tier`.

- **Checked.** It counts as an item of the place `config`: a kit that does not hold it is refused with `config: <item>` among what is missing. It is named neither in `has` nor in `lacks`, and no document of a team names it.
- **Written.** The configuration has `tier` in place of `model` for each role whose spec names one, only when the version the team is written for declares the field and the kit installed in the project, when `HEAD` holds a lock, holds the item too. Otherwise it has the model the target of the team gives that tier, and nothing stops. A kit that carries no description gets the model, whatever its files hold. A role whose spec names no tier has a model on every kit.
- **Kept from the creator's pinned loader**, which refuses a field it does not know: the build checks the configuration with the model, the form check of the proposal reads a stand-in of the file without the field on a kit that reads it, and the board step of the setup reads the file without every tier that is `light`, `main` or `strong`, on any kit and with no look at what the kit reads.
- **Any other word stops the setup.** A tier written by hand that is none of the three stays in what the board step reads, also on a kit that reads tiers, and the setup stops with `roles.<name>.tier is not a field`, unless the kit's own loader refused it before.
- **Checked by the kit's own loader.** The run of the setup that first installs a kit by its manifest checks the whole file with the loader of the version it installs, before anything is written. No loader of the kit reads the file in the setup of a kit installed by `copy` or `command`, nor in a run that finds the kit in the project or its pull request open, or installs again the default kit an earlier run recorded.

Known limit: a right word added by hand on a kit that reads no tiers passes a later run of the setup, and the kit's own loader refuses it at its first use.

Known limit: the check proves that a kit has the field, not that it takes the same three words. A kit with other words is stopped by its own loader, before any write, only in the run of the setup that first installs it by its manifest; otherwise its loader refuses the tier at its first use.

### The UX rules of a kit

A kit that ships rules for a good interface as a skill names the file of the skill and the part of it each agent reads. The paths and the name of this example are made up; every kit gives its own:

```json
{
  "skill": "rules/clear-screens/SKILL.md",
  "parts": {
    "cases": "rules/clear-screens/for-cases.md",
    "code": "rules/clear-screens/for-code.md",
    "review": "rules/clear-screens/for-review.md",
    "test": "rules/clear-screens/for-testing.md"
  }
}
```

- **What a team does with it.** In a team with a UI the test designer, each author of the UI, the reviewer and every tester are told to read their own part before a UI task, and the UX report goes by these rules beside the main scenarios of the project's UX profile ([how](team-on-kit.md#the-ux-rules-of-a-kit)). An agent whose part is absent is pointed at `skill`. In a team with no UI nothing of it is written.
- **The skill** is the `SKILL.md` of a folder, and the name of that folder is the name of the skill: lowercase letters, digits and single dashes, a letter first, at most 64 characters, and no word YAML reads as another value, such as `true` or `no`. Its last folder counts, so `rules/clear-screens/SKILL.md` is the skill `clear-screens`, and it must land at `.claude/skills/clear-screens/SKILL.md` of the project for Claude Code to load it. One that lands elsewhere is named in the agents' text only.
- **A path** of the skill or of a part is a plain file of the kit of at most 200 letters, digits, dots, dashes, underscores and slashes, since it is written into the agents as it is. Anything else is refused: `kit description: capabilities.uxRules.skill must be the SKILL.md of a folder with a lowercase name.`, or for a part `kit description: capabilities.uxRules.parts.code must be a plain file of the kit, its path of letters, digits, dots, dashes and underscores.`
- **Checked.** The skill, the parts and the files of `platforms` are items of the place `uxRules`: a kit that does not hold one is refused with `uxRules: <path>` among what is missing. A kit without rules leaves the field out; the word `"lacks"` reads the same.
- **A kit installed by `command`** counts as one without them, since nobody can tell where its installer puts the files.

Known limit: the check does not open the skill. Claude Code skips a skill it cannot load, such as one whose front matter says `disable-model-invocation: true` or gives another `name`, with no word in the chat; the agent then still has the line that names its part.

Known limit: the agents name the rules of the version the team is written for. A project that keeps an older version of the kit, one without them, gets the files with the update of its kit.

### A way to check a platform

A kit that knows how a UX rule is checked on a platform, and where the project puts what it learns, says both beside the skill and its parts. This example is made up too:

```json
{
  "skill": "rules/clear-screens/SKILL.md",
  "platforms": { "web": "rules/clear-screens/on-the-web.md" },
  "settings": { "folders": "screens.folders", "profile": "screens.about", "rules": "screens.learned" }
}
```

- **A key** of `platforms` is the name of the platform as a team spec has it in `ux.platforms`: lowercase letters, digits and dashes, a letter first. Another one is refused with `kit description: capabilities.uxRules.platforms holds a platform that is not a lowercase name.`
- **A value** is a plain file of the kit, its path limited like that of a part: `kit description: capabilities.uxRules.platforms.web must be a plain file of the kit.` for a folder, a text inside a file or a path outside the kit.
- **What a team does with it.** For a platform with such a file the team is sent to it. For any other the kit declares no way, which says nothing of whether it has one, and the project gets a page of its own to write the way it finds in ([how](team-on-kit.md#the-learned-rules-and-the-ways-to-check-a-platform)). A kit whose rules do not reach the project, since its own command installs it, declares none.

Known limit: a platform the kit calls by another name than the project counts as not declared.

### The fields for the UX answers

`capabilities.uxRules.settings` names where the kit reads the UX answers of a project with a UI: `folders` gets `ux.folders` of the spec as a list, `profile` gets `docs/ux/profile.md` and `rules` gets `docs/ux/rules.md`. The owner is asked nothing for them, so they are no entry of [`settings`](#fields-of-settings).

- **Where they go.** Into `autopilot.config.json` for a kit whose `config` names the default loader, `scripts/autopilot/config/load.mjs`, else into the file of `capabilities.config.file`, also when the kit's own command installs it. Without `ux.folders` in the spec that field is not written, and without a UI none is.
- **Each is a dotted name** of 1 to 5 parts, no part of it a name every object of JavaScript has, such as `constructor`. The same holds for `settings[].field` and for the keys of `capabilities.config.file`.
- **A configuration the project keeps** stays as it is, and the pull request lists the fields it needs under `### Settings the kit needs`; an edit lists them with the other fields it would set.
- **The creator's pinned loader never sees them**, as with [a setting only the kit describes](kit-settings.md#a-setting-only-the-kit-describes): the build checks the configuration without them, and so do the form check of the proposal and the board step of the setup.
- **A kit in the project that does not know the field** is not given it: when `HEAD` holds a lock and the default loader there does not hold the first part of the field as a word of its own, the field is left out, since that loader would refuse the whole file. An edit after the update of the kit writes it.

| It meets | The line after `kit description: capabilities.uxRules.` |
| --- | --- |
| A kit with neither the default loader nor a `config.file` | `settings has no configuration to go into.` |
| A field of another form | `settings.rules is not a dotted name.` |
| A field that is, holds or lies under the one of another answer, a field of `settings[]` or a key of `config.file.values` | `settings.rules repeats or lies under another field of the configuration.` |
| On the default loader, a field the team's own answers fill, such as `roles.rules`, or a setting the creator asks about, or one over or under it | `settings.rules is a field the team's own answers fill.`, from the build or the edit, before anything is written |

Known limit: the check does not prove that the kit reads these fields; its own loader refuses one it does not know when the setup first installs the kit by its manifest.

Known limit: neither the answer of the build or the edit nor the pull request names a field left out because the kit in the project does not know it; an edit after the update of the kit writes it.

### Fields of `beyond`

Everything the creator has no capability for goes here, so a new part of a kit reaches a team with no change of the creator.

| Field | What it holds |
| --- | --- |
| `beyond[].name` | A text: what it is called |
| `beyond[].sentence` | A text: what it is for and when to use it |
| `beyond[].run` | A text: the command, with the rule of a capability's command |
| `beyond[].held` | The item that proves it |

### Fields of `settings`

| Field | Required | What it holds |
| --- | --- | --- |
| `settings[].field` | yes | The field of `autopilot.config.json`, a dotted name of 1 to 5 parts. No two settings give the same field or one under the other |
| `settings[].kind` | yes | `number`, `yesNo` or `oneOf` |
| `settings[].default` | yes | The value the kit takes when its configuration names none, and the recommended choice: it equals the `value` of one choice |
| `settings[].held` | yes | A list of at least one item that proves the kit has the setting |
| `settings[].question` | yes | A text of at most 600 characters, in plain English for a person who is no developer |
| `settings[].choices` | yes | A list of the answers offered, no two with the same value |
| `settings[].choices[].value` | yes | Any JSON value, at most 200 characters long as JSON, its texts and names with no backtick, control or invisible character, and no number that is not finite: `1e999` is refused |
| `settings[].choices[].leads` | yes | A text: what the choice brings |
| `settings[].whole` | no | Only for `number`: `true` when the value is a whole number |
| `settings[].above` | no | Only for `number`: the number the value must be above |
| `settings[].clouds` | no | Only for the field `checks.runOn`: a list of the clouds the kit can run checks in |
| `settings[].clouds[].name` | yes | A text: the cloud |
| `settings[].clouds[].file` | yes | A plain file of the kit |
| `settings[].clouds[].section` | yes | A text: the heading `## <section>` of that file, under which stands what the owner sets up. The check looks for that line |

| Kind | The value |
| --- | --- |
| `number` | A number, bounded by `whole` and `above` |
| `yesNo` | `true` or `false`; its choices are these two and no other |
| `oneOf` | The value of one of the choices |

A value fits a setting when it fits the kind or equals the `value` of a choice. So a `number` may offer `false` for "no limit", and a `oneOf` may offer lists.

Known limit: a static check proves that the setting exists, not that `default` is the value the kit takes. A test of the kit proves that.

## What is done with what does not fit

A newer description must not break an older creator, and a wrong one must not pass. So what the creator has no name for is left out and named in `leftOut`, and what it knows is read as strictly as a profile of a team spec.

| It meets | It does |
| --- | --- |
| An unknown field, in any object | Leaves out the field and names it: `settings[0].icon`. One whose name is not a plain word (a letter, then at most 29 letters, digits, dashes or underscores) is named `?` in its place, and the name is never repeated |
| An unknown capability | Leaves it out and names it: `capabilities.dreams` |
| An unknown `kind` of a setting | Leaves out the whole setting and names it: `settings[1]` |
| An unknown item form, such as `<path>: table x` | Leaves out the entry and names it: the item of a list of files or seeds, `capabilities.config.roleTier`, a part or a platform of `capabilities.uxRules`, the command or the part of `beyond` it proves, and the whole setting when it stands in `held`. A capability left with nothing reads as lacked, `capabilities.uxRules` with such a `skill` is left out whole, and `start` or `tasks` left with nothing is refused |
| A known field that does not fit, broken JSON or an unknown `install.way` | Refuses the description with its first problem |
| An item the kit does not hold | Refuses the description and names every such item by its place: `settings[0]: <item>`, for a cloud `settings[0]: <file>: text <section>`. Of an item whose whole file is missing only the file is named: `settings[0]: <file>` |

Two things follow for a kit:

- A field without which a setting would be asked wrongly comes with a new kind, since an older creator then leaves the whole setting out, where a new field alone would be dropped and the setting still asked.
- A cloud that needs more than an account entry and an image is not listed until the format has a field for it.

A profile that a team spec or `--profile` gives keeps its strict reading: an unknown field there is refused.

## An example

The kit of this example and its cloud are made up.

```json
{
  "install": { "way": "manifest", "seeds": ["docs/cases.md", "docs/cases.md: text Test cases"] },
  "capabilities": {
    "start": {
      "files": ["tools/loop.mjs"],
      "commands": [{ "run": "node tools/loop.mjs begin <task>", "held": "tools/loop.mjs: step begin" }]
    },
    "tasks": {
      "commands": [{ "run": "node tools/loop.mjs next", "held": "tools/loop.mjs: step next" }],
      "words": { "task": "issue" }
    },
    "formCheck": { "commands": [{ "run": "node tools/form.mjs", "held": "tools/form.mjs" }] },
    "cloudChecks": { "files": ["tools/cloud.mjs: export sendRun"] },
    "longRuns": "lacks"
  },
  "beyond": [
    {
      "name": "Notes",
      "sentence": "Keeps an idea that is no task yet, so that nobody has to remember it.",
      "run": "node tools/loop.mjs note <text>",
      "held": "tools/loop.mjs: step note"
    }
  ],
  "state": [".loop/"],
  "settings": [
    {
      "field": "pace.tasks",
      "kind": "number",
      "whole": true,
      "above": 0,
      "default": 2,
      "held": ["tools/settings.mjs: command pace"],
      "question": "How many tasks may the team work on at the same time?",
      "choices": [
        { "value": 2, "leads": "A good pace for one computer." },
        { "value": 5, "leads": "The work is done sooner, and it loads the computer more." },
        { "value": false, "leads": "No limit: the team starts whatever is ready." }
      ]
    },
    {
      "field": "pace.night",
      "kind": "yesNo",
      "default": false,
      "held": ["tools/settings.mjs: command night"],
      "question": "May the team work at night, when nobody watches?",
      "choices": [
        { "value": false, "leads": "The team stops in the evening and goes on in the morning." },
        { "value": true, "leads": "More is done by the morning, and a wrong turn is seen later." }
      ]
    },
    {
      "field": "checks.runOn",
      "kind": "oneOf",
      "default": "local",
      "held": ["tools/settings.mjs: command runOn"],
      "question": "Where should the long test runs go?",
      "choices": [
        { "value": "local", "leads": "This computer: free, but busy while they run." },
        { "value": "cloud", "leads": "A rented computer: this one stays free, and each run costs money." }
      ],
      "clouds": [{ "name": "Example Cloud", "file": "docs/clouds/example.md", "section": "What the owner sets up" }]
    }
  ]
}
```
