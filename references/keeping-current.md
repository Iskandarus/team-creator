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

Each folder of `creator/runs/` is one recorded run. Every run holds `answers.md`, the facts the stand-in owner answers from; a run that is scored also holds `spec.json` (the spec the build kept), `reference.json` (the team it is compared with, line by line), `checklist.json` and `checklist.md` (the lines with their verdicts, the score and the owner's acceptances) and `transcript.md` (every question and answer). A run with `answers.md` alone is a live run only.

- **The offline gate** (`creator/test/compare/gate.test.mjs`, in the unit suite, and `node creator/compare/gate.mjs`) builds every scored run's `spec.json` again with the current build and scores it with `creator/compare/score.mjs`: the score may not fall below the recorded one, and no line may go down (same to close, close to missing or wrong). It also says when `SKILL.md`, `guide.md` or `references/` changed since the run was recorded.
- **The live runs** are run again after any change to `SKILL.md`, `guide.md` or `references/`, since the build alone does not show how the creator asks: `CREATOR_LIVE=1 node --test creator/live/dry-run.test.mjs` and the rebuild run of `creator/live/rebuild/rebuild.test.mjs` with the variables its header names. A rebuild run writes its record to `.scratch/creator-live/`; the author reads it and copies it into its run folder, keeping the acceptances of the recorded `checklist.json`.
- **A missing or wrong line** is fixed in the creator and the run repeated, or the owner accepts it in `checklist.json` under `accepted` with the line, a reason and the date of the acceptance; `score.mjs` exits 1 while a missing or wrong line has no acceptance, and refuses an acceptance with no reason or date, or one for a line that is now same.

## What does not come back

- A product's own traps (a library's quirks, a provider's limits, a screen's layout), which belong in that project's `CLAUDE.md` and agents.
- Secrets, ids, folder paths, account names and anything the owner would not show to another project.
- A one-off: a lesson is kept when it would have changed the team or its briefs, not because it happened once.
