# Keeping the references current

These references are only as good as the projects behind them. Every project the creator builds runs into things the first project never met, so its lessons come back here as pull requests to this repository, written by the Lead of that project and merged by the owner.

## Where a lesson shows up

In a project run by the autopilot, a candidate lesson is anything below that would have changed how the team was built or briefed:

| Source | Where the Lead sees it | Source kind |
| --- | --- | --- |
| The owner sends a pull request back | A send-back event, posted on the issue as the owner's send-back | owner's send-back |
| The owner writes a note in the bot | A note event returned by the next step | owner's correction |
| The owner answers a question in a way that holds beyond the task | The answer, as it is written into a decisions file | owner's decision |
| The owner corrects the work in the chat | The chat, and the Lead's memory | owner's correction |
| A review round finds a kind of mistake, not just a mistake | The Lead's triage comment on the pull request | Lead review |
| A tester meets a trap of the machine, a device or a service | The tester's report and its triage | QA round |
| A step fails or behaves unexpectedly | Open items of the run journal | run journal |
| The run report shows a share, a count of rounds or wake-ups, or a general-purpose agent | The analyzer's report of each session | measured |

## Who writes it, and when

| When | Who | What |
| --- | --- | --- |
| As it happens, during a run | the project's Lead | Adds one line under Open items of the run journal: `Lesson for the creator:` with what happened, the lesson in one sentence, and its source kind. It is chained onto the next command, so it costs no request (COST-04). |
| At the closing phase of each session | the project's Lead | Reads those lines with the session's report and keeps a line only if it would hold for another project: nothing about this product's code, its libraries or its data. A line about a stack ("a project in X needs Y") is kept for the decision table. The rest is ticked and leaves with the handoff. |
| When five lines are kept, when the run finishes, or when the owner asks | the project's Lead, through the role that works in this repository (`ops` in the first project), or itself on the light path | Opens one task branch in a clone of this repository and one pull request that adds the lines; one pull request per batch, never one per lesson. |
| On the pull request | the owner | Reads it and merges it, sends it back, or answers the questions in its description. |
| After the merge | the creator | Reads the new lines from the next run on; nothing else needs updating. |

When the creator itself is run on a project in its edit mode and the owner corrects the team it proposed, the creator writes the lesson the same way, into the pull request it opens here.

## How a line is written

- **One lesson, one row**, in the table of its area in [lessons/](lessons/), with the next free ID of that file. An ID is never reused.
- **The Why cell** says what happened, with the figure when it was measured; **the Source cell** names its kind from the list in [the README](README.md), never an issue or pull request number, a project's name or a person.
- **The Scope cell** names the narrowest scope it is known to hold for; a lesson seen only on Windows is `windows` until another machine shows it too.
- **The form rules hold**: English, keyboard characters only, one row on one line, no secrets, chat ids, project refs or machine paths.
- **A lesson that sharpens an existing one** edits that row in place and says so in the pull request.
- **A lesson that stops holding** is struck through in its row, `~~the old lesson~~`, with the reason added to its Why cell, so every reference to its ID still resolves.
- **A lesson that contradicts another**, or an owner's decision recorded in another project, is not replaced silently: the pull request description asks the owner, with both lines and a recommendation.

## The other references

- **[decision-table.md](decision-table.md).** A row marked as an assumption becomes proven once a project of that kind has taken a task through every stage (author, review, the testers it needs, the owner's merge); its Status line then names the kind of project and what it proved, never the project's name. A correction of a row names the lesson IDs that justify it.
- **[questions.md](questions.md).** A question the creator should have asked, shown by an owner's send-back of a created team or by a later decision that changed the team, is added to its topic with what its answer decides.
- **[worked-example.md](worked-example.md).** It stays the first project's team. A second project that becomes a better model for its kind gets a worked example of its own, in a file named for its kind, linked from the README; the folder stays within its file limit by moving the examples into a subfolder when needed.
- **The creator's recorded runs.** A run that showed a miss of the creator joins its set of recorded runs in the same pull request or one linked from it, so the next change of the creator is checked against it. See The recorded runs and the gate below.

## The recorded runs and the gate

Each folder of `runs/` is one recorded run. Every run holds `answers.md`, the facts the stand-in owner answers from; a run that is scored also holds `spec.json` (the spec the build kept), `reference.json` (the team it is compared with, line by line), `checklist.json` and `checklist.md` (the lines with their verdicts, the score and the owner's acceptances) and `transcript.md` (every question and answer). A run with `answers.md` alone is a live run only. A run whose project keeps files of its own also holds `base/`, those files as the project has them, and may hold `causes.json`, the cause of a line below same that is not the creator's (`{ "L13": { "cause": "facts", "why": "..." } }`, the cause `facts` or `scorer`).

Beside its categories and line texts, a reference may hold `stack.forbidden` (words of a stack the project does not use, added to the run's words in `live/runs/table.mjs`), `notes` that are not scored (`rules`, `firstTasks` and `kept`, the project's files the team leaves as they are) and `language.strings` (the project's own Russian strings files, as words or paths such as `ARB`, `locales/ru.ts` or `i18n.rs`; `[]` for a project with no strings rule, the ARB file when it is absent). The language lines read their rules from the `CLAUDE.md` the creator wrote (or a `.claude/CLAUDE.md` it wrote) and from the kept files, never from another file it wrote, such as an agent file or the README, or from a project file it only kept; the strings line is `same` only when every strings file is named and the no-interface-string rule is said.

- **The offline gate** (`test/compare/gate.test.mjs`, in the unit suite, and `node compare/gate.mjs`) builds every scored run's `spec.json` again with the current build, on its `base/` files when it has them, and scores it with `compare/score.mjs`: the score may not fall below the recorded one, no line may go down (same to close, close to missing or wrong), no file the team adds, and no line it adds to a file it changes, may hold a stack word of the run, and the branch may only add files, `.gitignore` gaining at most `!.claude/agents/`, `!.claude/settings.json`, `!.claude/autopilot-team.lock.json`, `!.claude/CLAUDE.md`, the lines of the pinned kit's own places under `.claude/` and `.autopilot/`, with every kept and base file byte for byte as it was. It also says when `SKILL.md`, `guide.md` or `references/` changed since the run was recorded.
- **The live runs** are made only when a task names them, never as a regression after a change to `SKILL.md`, `guide.md` or `references/` (the regression is the offline suite on every pull request; there is no release regression and no catalogue of regression checks; the offline suite does not show how the creator asks its questions, which is why the live runs exist). To make one: `CREATOR_LIVE=1 node --test live/dry-run.test.mjs`, and the attempts of the named runs: `node live/attempt.mjs --run <name> --root <live root> [--source <clone>]` (or `live/rebuild/rebuild.test.mjs` with the variables its header names). An attempt makes a fresh copy of the run's source in its starting state in `<live root>/<run>/copy/`, runs the creator with the stand-in answering from the run's facts, moves the files the team's branch adds, the spec, the transcript, the turns and the CLI's own transcripts into `<live root>/<run>/attempt-<n>/`, scores it there (`checklist.md` gives every line below same with its cause, and the bar of 95), writes `checklist-error.txt` instead when there is no team to score, lists the attempt in `<live root>/<run>/attempts.json` and puts the copy back to its start. The author reads an attempt and copies it into its run folder, keeping the acceptances of the recorded `checklist.json`.
- **A missing or wrong line** is fixed in the creator and the run repeated, or the owner accepts it in `checklist.json` under `accepted` with the line, a reason and the date of the acceptance; `score.mjs` exits 1 while a missing or wrong line has no acceptance, and refuses an acceptance with no reason or date, or one for a line that is now same.

## What does not come back

- A product's own traps (a library's quirks, a provider's limits, a screen's layout), which belong in that project's `CLAUDE.md` and agents.
- Secrets, ids, folder paths, account names and anything the owner would not show to another project.
- A one-off: a lesson is kept when it would have changed the team or its briefs, not because it happened once.
