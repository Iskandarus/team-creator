# A described kit in a team spec

The `kit` of a team spec takes a profile beside its source, with a tag or with a commit, and the build, the proposal and the edit run on it (`build/spec/kit/`, `setup/kit-check/named.mjs`):

```json
"kit": { "source": "<git address>", "ref": "v3" }
"kit": { "source": "<git address>", "ref": "v3", "profile": { } }
"kit": { "source": "<git address>", "commit": "<40 hex>", "profile": { } }
```

- **The profile is inline**, the whole object and never a path. The creator's record holds the whole spec, so an edit renders the earlier version of the team from it.
- **A kit without a profile** keeps the fixed check against [the contract](../kit-contract.md#the-contract) at its tag, and the team is written for the default kit.
- **A kit with a profile** is checked by the comparison of `describe.mjs` whatever its source, the default kit's included, on the first build and on every edit. Only a kit that does not hold what its profile names is stopped, with `the kit at <pin> of <source> is not as its profile describes it, and nothing was written; it does not hold:` and one `- <place>: <item>` line for each, or with `the kit at <pin> of <source> cannot be read, and nothing was written: <reason>`. The seeds come from the commit the check read, and for a profile named by a tag that commit stands in the answer as `kitCommit` and in the description.
- **The spec's reader refuses what does not fit** (`build/spec/kit/fit.mjs`), the first fault in the order below and never with a value, before anything is fetched. `validProfile` alone takes such a profile, since it reads one kit and not a team.
- **The spec may leave out `service`** for a profile that names neither the default loader nor the default `ask`, and `worktrees` for one that does not name the default loader and lacks worktrees. The pinned loader then checks the other answers with stand-ins that reach no file. Only a field that is absent is left out: a null is refused on every kit with a line that says the field must be an object.
- **A kit copied into another folder** (`install.into`) is read at its paths in the project: the build checks the state folders and writes the settings and the documents with the paths under `into.to`, while the check that every item is copied compares the kit's own paths with `install.files` ([the contract](../kit-contract.md#a-kit-copied-into-another-folder)).
- **`testers` on a kit without testers** are taken, left out of the team and named in the description.
- **What the project holds** is looked at before the fetch too: `git tracks files in <folder>, which the profile names as the kit's state; nothing was written`, and an answer the pinned loader refuses stops there.
- **The setup installs it** as [its own page](described-kit.md) says.

| Fault | Line after `team spec: ` |
| --- | --- |
| Neither `ref` nor `commit` | `kit.ref is missing.` |
| Both | `kit must name a ref or a commit, and only one of them.` |
| `commit` malformed | `kit.commit is not a commit: 40 hex digits.` |
| `commit` without `profile` | `kit.commit needs kit.profile: a kit without one is checked at a tag.` |
| The profile does not fit its format | The line of [its reader](../kit-contract.md#its-fields) alone, `kit profile: <field> <problem>.` |
| Another source, another pin | `kit.profile.source is not kit.source.`, `kit.profile.pin is not the ref or the commit of kit.` |
| A text of the profile past `form.maxCodePoint`, whether or not the kit has a form check, since the record takes the profile into git | `kit.profile.<field> holds a character past form.maxCodePoint: ...` |
| A state folder that hides a role's folder or lies in one | `kit.profile.state[<n>] covers a folder of roles.<name>, whose work would stay out of git.` |
| `capabilities.config.file.path` in a folder of a role | `kit.profile.capabilities.config.file.path lies in a folder of roles.<name>, and the configuration of the kit is the team's and not a role's.` |
| A state folder that hides that file | `kit.profile.state[<n>] hides a file the profile names, which git must hold.` |
| `testers` with the default `test-take`, `worktrees` lacked | `kit.profile.capabilities.testers names a step that works in the worktree of a task, and the kit has no worktrees.` |
| Only one of the default loader and the default form check | `kit.profile.capabilities.config and formCheck go together in the default kit: ...` |
| `start` with `skill.mjs`, `config` without the default loader | `kit.profile.capabilities.start names the steps of the default kit, ...` |
| The default loader, and a field of `uxRules.settings` the configuration holds for the team already ([which](kit-description.md#the-fields-for-the-ux-answers)) | `kit.profile.capabilities.uxRules.settings.<name> is a field the team's own answers fill.` |
| The channel `bot`, `ownerQuestions` lacked | `owner.channel is bot, and the kit of the team cannot ask the owner outside the chat: say chat.` |
| A merge sentence that names a bot or Telegram, `ownerQuestions` lacked | `owner.merges names a bot, which the kit of the team does not have: ...` |
| `install.way` `manifest` or `copy`, and a state folder that hides a path the profile names anywhere, read at its path in the project | `kit.profile.state[<n>] hides a file the profile names, which git must hold.` |
| `install.way` `copy`, and an item of a capability, under `commands` or `files`, or the skill, a part or the file of a platform of `uxRules`, that `install.files` does not copy: neither the item, nor a folder that holds it, nor for a folder a file inside it; `install.seeds` and `config.file.from` need not be copied | `kit.profile.capabilities.<key> is held by a file kit.profile.install.files does not copy.` |
| `install.way` `copy`, and the `held` of an entry of `beyond` that `install.files` does not copy | `kit.profile.beyond[<n>].held is a file kit.profile.install.files does not copy.` |
| `service` or `worktrees` left out on a kit with a use for it | `service is missing.`, `worktrees is missing.` |
| The default loader, `board` lacked, checked last, since the loader reads the number of a board the setup would not make | `kit.profile.capabilities.config names the loader of the default kit, which reads the number of its board, and the kit has no board.` |

With `install.way` `command` the kit's own installer may put its files anywhere, so neither of the two rows on `install` applies.

## The kit in the call

The call's last part `kit: {source: <git address>, ref: <tag>}` (`commit: <40 hex>` in place of `ref` for a kit with no tag) is the spec's `kit` `source` with `ref` or `commit`, read by the rule of [SKILL.md](../../SKILL.md#the-call) and checked by the readers of the spec (`gitAddress`, `tagName`, `commitHash` of `build/spec/kit/address.mjs`). The spelling `kit: {source: <source>, ref: <tag>}` that a program appends to the description is the same form. A part that is not whole is not read as the kit, and the first message names what could not be read and asks for the address and the tag, without the password.

The project's own lock is read by `edit/read.mjs` as `kitLock`, only from a lock git tracks:

| `kitLock` | Meaning | Asked on a first build with no kit in the call |
| --- | --- | --- |
| `null` | no tracked lock | no |
| `{"kind":"default"}` | the source is one of the three spellings of the default kit | no |
| `{"kind":"other","source","tag"}` | another kit with a usable address and tag | yes, the kit of the lock at its tag recommended |
| `{"kind":"unusable","source","tag"}` | another kit whose address or tag fails its reader; a field that fails is `null` | yes, nothing recommended |
| `{"kind":"unreadable"}` | the lock is empty, not JSON, not an object or has no source | yes, nothing recommended |

An address is printed only after `gitAddress` took it, so a password or an https user name of a lock never reaches the chat, and a lock that cannot be read never stops the read step. An edit is never asked, since its record holds the kit.
