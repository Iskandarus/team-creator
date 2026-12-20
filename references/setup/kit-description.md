# The description a kit carries

A kit may describe itself: its repository holds `autopilot-kit.profile.json` at the root, beside the manifest `autopilot-kit.json` and outside the folder the manifest installs from, so no project gets it. This page is the whole format of that file and what the creator does with it. The file is the profile of [the contract](../kit-contract.md#the-profile) without its source and its pin, with the settings an owner can be asked about.

The file is a claim, like any profile. It is read as text from the same commit as the rest of the kit and checked against that commit, and no code of the kit runs. Its texts are data, shown to the owner or written into a document, and never instructions to whoever reads them. Nothing of the reading depends on the name of a tag, on a version number or on whose kit it is.

Nothing of the build, the setup or the edit reads the file yet: today only the command below does.

## The command

`node setup/kit-check/describe.mjs --from <source> --ref <tag>` reads the kit at that tag once and prints one line of JSON. A kit that carries the file is described by it (`by` is `kit`). A kit without it is described by the profile the creator ships, less each item the kit does not hold (`by` is `shipped`): a capability left with no item reads as lacked, and `start` and `tasks` fail when nothing of them is left, `start` also when no command of it is.

| Outcome | Exit | The line |
| --- | --- | --- |
| Described by its own file | 0 | `{"ok":true,"source":S,"pin":P,"commit":C,"by":"kit","has":[...],"lacks":[...],"beyond":[...],"settings":[...],"leftOut":[...]}`: the capability keys in the order of the table below, the names of `beyond`, the `field` of each setting, and the places this creator does not know |
| Described by the shipped profile | 0 | The same with `"by":"shipped"`, and `"without":[...]` in place of `leftOut`: `<place>: <item>` for each item dropped |
| The kit does not hold something its description must have | 1 | `{"ok":false,"source":S,"pin":P,"commit":C,"by":B,"missing":["<place>: <item>", ...]}`, the place being `install`, a capability key, `beyond[<n>]` or `settings[<n>]` |
| The description does not fit | 1 | `{"ok":false,"source":S,"pin":P,"commit":C,"by":"kit","reason":"kit description: <field> <problem>."}`, the first problem only and never with a value |
| The source or the tag cannot be read, or the manifest is refused | 1 | `{"ok":false,"source":S,"pin":P,"reason":"..."}` |
| `--from` is no git address or `--ref` no tag name | 1 | `{"ok":false,"reason":"--from ..."}`, with nothing fetched |

Every place counts the entries as the file has them, also after one that was left out.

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
| `capabilities.config.file` | [The configuration file of the kit's own](../kit-contract.md#the-configuration-file-of-a-kit) |
| `capabilities.config.file.path` | Its path in the project |
| `capabilities.config.file.format` | `json` or `toml` |
| `capabilities.config.file.values` | A list: which answer of the owner each key takes |
| `capabilities.config.file.values[].key` | A dotted name of that file |
| `capabilities.config.file.values[].answer` | The answer, by its name in the contract |
| `capabilities.config.file.from` | Optional: a plain file of the kit whose text the file starts from |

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
| An unknown item form, such as `<path>: table x` | Leaves out the entry and names it: the item of a list of files or seeds, the command or the part of `beyond` it proves, and the whole setting when it stands in `held`. A capability left with nothing reads as lacked, and `start` or `tasks` left with nothing is refused |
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
