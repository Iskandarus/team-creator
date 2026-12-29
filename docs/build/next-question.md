# The next question of the interview

`node build/interview/next.mjs --answers <file>` works out from data which question of the interview comes next and what is still missing, so that this does not hang on the model that reads the prose. It reads that one file and calls no git, no gh and no kit: what those say is part of its input. How the interview uses it is in [interview.md](../../references/interview.md#the-rounds).

## The file of answers

One JSON object. Every key may be left out.

| Key | What it holds |
| --- | --- |
| `level` | `Client`, also when it is left out, or `Developer` |
| `answers` | what the owner said, by the key of the question, in the call too where its words answer the question outright, but never the playback and the go from there; `null` and an empty text are no answer, while an empty list is one ("none"); on a question about the kit `default` stands for the default one |
| `found` | what the project's files or the creator's record already says, or the call only suggests, by the same keys |
| `judged` | `true` or `false` by the key of each question whose condition only a reader can judge; `false` too on a question with `skip` when what `skip` says is so |
| `settings` | the whole line `setup/kit-check/settings/list.mjs` prints on the kit at hand |
| `read` | the whole line `edit/read.mjs` prints on the project |

An answer on a setting only the kit describes has the key `otherSettings.<field>`, so that no field of a kit takes the key of a question.

## The answer

`{"ok":true,"complete":...,"next":...,"missing":[...],"judge":[...]}` with exit 0:

- `next` is the first missing question as it is asked: `key`, `level`, `topic`, `ask` (with `askOtherwise` where the guide has other words for a case), `fills` (the fields of the team spec), `options` and `recommended` where the guide gives them, `confirm` and `skip`, and `found` when something was found. It is `null` when nothing is missing. A value in the kit's own description takes the place of the recommended one.
- `missing` holds the keys of the questions that apply and have no answer, in the order of asking.
- `judge` holds `{key, condition}` for each condition nobody has judged yet, and `read` or `settings` while that command's answer is not in the file. Such a question is neither asked nor dropped.
- `complete` is `true` when both lists are empty.

Input that does not fit prints `{"ok":false,"reason":...}` with exit 1. The reason names the key and never the value, which may be a secret pasted by mistake; a value shaped like a token is refused as the build refuses it. An answer of the two commands that lacks a part the questions hang on is refused too, since a kit with no settings and a first build look the same; one with `ok` `false` is waited for like one not given. A wrong call prints the usage with exit 2.

The script checks only what a question itself accepts, such as the three words of `checks.runOn`. Whether the spec holds together is checked by the build.

## A question

The questions lie in `build/interview/questions/`, one file per part of the interview, read in the order `build/interview/questions.mjs` names them, which is the order of asking. A question has:

| Field | What it says |
| --- | --- |
| `key`, `level`, `topic`, `ask` | its name, the level from which on it is asked, and its topic and words as in [questions.md](../../references/questions.md) |
| `askOtherwise` | the other words `ask` the guide gives, for the case `when` says |
| `condition` | when it is asked; `{}` is always |
| `fills` | the fields of the team spec its answer goes into; none for one that only steers the interview |
| `options`, `recommended` | the choices with what each leads to, and the recommended `value` with its reason `why`, or the reason alone where it hangs on the project |
| `accepts` | what an answer may be, for a question whose answer has a fixed form |
| `enough` | what settles it beyond being given: `items`, the length of a list, `holds`, the keys an answer that is no text has, one of each group, or `value`, the one answer that does |
| `confirm` | `true` when only the owner's own answer settles it, and what was found is shown with the question: what the guide has the owner confirm (the secrets, the checks, the tests, the parts that matter most, the rules of the files), and what only the owner can say (which kit, the lifted ban, the language of the reports, the state of their cloud, whether they rely on the checks on GitHub, the playback and the go) |
| `skip` | the sentence that, when it is true, leaves nothing to ask about: `judged` `false` then settles the question. Until that is given the question stays in `missing`, and `judge` does not name it |

All parts of a condition must hold:

| Word | Holds when |
| --- | --- |
| `mode` | the project gets its first team (`build`) or has one the creator built (`edit`) |
| `answer` | each question named has one of the values listed, said or, on a question without `confirm`, found |
| `open` | none of the questions named has a value or is judged to be asked |
| `ruledOut` | each question named is judged not to be asked, has no value, and nothing was found for it |
| `setting`, `clouds` | the kit has that setting, and offers at least that many clouds |
| `kitLock`, `kits`, `kitVersions` | `read` says so of the lock, of the example kits in the project (`none`), and of the recorded and the installed version (`differ`) |
| `otherKit` | the team is planned on a kit other than the default one: one the owner or the call names, a folder of the project the owner says is one, one `kits` of `read` names, or the one of the lock |
| `targetsKnown`, `otherTarget`, `targetChosen` | the creator knows at least that many build targets, the chosen ones hold one beside Claude Code (or, for `false`, none), and they hold the one named |
| `any`, `not` | one of the conditions listed holds, or the one named does not |
| `settled` | nothing asked before it is missing or left to judge |
| `each` | there is one question for each entry, here for each setting only the kit describes |
| `judge` | the sentence is true, which only a reader can tell; asked for once the other parts hold |
| `judgeUnless` | always; where the condition in it holds, `judge` is taken as true with nobody judging it |

A field of the spec no question fills is in `DERIVED` of `build/interview/questions.mjs`; a new field of the spec has to go into a question or into that list.

## Why it is this way

- **An empty project is not asked about what it has not.** The checks it runs, its test folders and the rules of its files are what the owner confirms of what is there, so a project with no code skips the first two, and one with no files of its own the third: a folder of documents may keep rules too. The keys, the files that hold a secret, what a new copy of the work needs and the parts that would harm most are asked of an empty project too, since only the owner knows them; so is which checks stay on this computer, since it comes up only after the owner chose both places.
- **A judgement never hides a finding.** Something found for a question with `confirm` keeps it open whatever `judged` says, and with nobody having judged it.
- **An edit asks only what changed.** The record holds the rest, so the questions of a first build have `mode` `build`. The UI and its profile are settled for an edit too, since every edit writes `ui`; what the record says of them goes into `found`, and the owner corrects them in the playback, which an edit has only for a project with a UI.
- **The playback and the go come last.** They wait until nothing else is missing or left to judge, since a summary shown before that would be shown again. An answer `false` on the go keeps it open.
- **A dependent question waits for the one it hangs on.** So the questions on the cloud, or the scenarios, come up only in the round after that answer.

Known limit: the level of the provider (`providerPrivacy`) is only the owner's to state, yet the script takes one put into `found` as known, so whoever holds the interview puts it into `answers` alone.

Known limit: the script believes `answers`, `found` and `judged`, and cannot tell the owner's words from words put into `answers` for them. An answer that changes later does not clear what was judged from it: whoever holds the interview corrects the file, and reads the settings again when an answer changes the kit, since their list does not say which kit it is of.
