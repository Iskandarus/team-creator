# Lessons: design and the look

The source of the look, themes, text size and checks of the app against its boards. They hold for any project with screens. Scope words and source kinds are in [the README](../README.md).

## The source of the look

| ID | Scope | Lesson | Why | Source |
| --- | --- | --- | --- | --- |
| DES-01 | ui | The mockups are the source of the look: a UI change is drawn first as a mockup in the repository in the same piece of work, and the app is built from it; the design docs describe screens, flows and the design system and stay in step with both. | Without one source, the app, the docs and the owner's idea of a screen drift apart. | CLAUDE.md rule |
| DES-02 | ui | Mockups are plain HTML and CSS files in the repository (no scripts), one screen per file with its states side by side, light and dark next to each other; the form check exempts that folder from the docs' file types by name. | The first design tool was a hosted editor; its free plan ran out mid-project, and files in git can be read, diffed and rendered by any agent. | owner's decision |
| DES-03 | ui | The design tokens (colours, type, spacing, durations) live in one file the mockups and the app both follow, edited by hand there; a new value is a change of the system, not a literal in one board or one widget. | Review rounds found dozens of literal paddings and sizes added in one change. | Lead review |
| DES-04 | ui | Every screen has its states drawn, not only the happy path: empty, loading, error, offline, and the product's own (a file over a size limit, a long transfer in progress). | The states nobody drew are the ones the app gets wrong. | workflow doc |
| DES-05 | ui | Every screen has a light and a dark version, unless the owner decides the product has one look. | The owner uses both; a dark theme added later touches every screen. | CLAUDE.md rule |
| DES-06 | ui | A second product of the same owner keeps its own look from its own design source, never the first product's styles. | A first draft of the second app came out in the first app's style and was redone. | owner's decision |
| DES-07 | ui | When a design lives in two places (the mockups and a published page for the owner), both change in the same piece of work, and the designer lists every difference it could not carry. | Two copies drift the first time only one is edited. | owner's decision |
| DES-08 | ui | No real user data in a board: no phone numbers, tokens or names of private channels; believable made-up examples. | Boards are committed and shown around. | workflow doc |
| DES-09 | ui | A design tool that edits through an editor may not write to disk until the document is saved; check `git status` for the file before committing. | A branch was nearly pushed without an hour of board edits that never reached the disk. | Lead's memory |

## Text, contrast and motion

| ID | Scope | Lesson | Why | Source |
| --- | --- | --- | --- | --- |
| DES-10 | ui | Text holds at twice the size and reads at 4.5:1; no text sits in a fixed height, and a button beside text moves under it when it no longer fits. | Large text is how many people use a phone, and a fixed height cuts it. | CLAUDE.md rule |
| DES-11 | ui | A new screen or sheet arrives with a large-text widget test, and a new text colour on a new ground with a contrast test. | A rule with a test is kept; one without is forgotten by the next screen. | CLAUDE.md rule |
| DES-12 | ui | A mockup is opened in a browser before hand-back, light and dark and with text at twice the size: nothing cut off, nothing overlapping. | A mockup that breaks at 2x hands the bug to the app. | workflow doc |
| DES-13 | ui | Nothing appears at once: content fades or slides in, a change of state goes through an animated switch, durations and curves come from one motion definition; no animation repeats. | Sudden changes read as glitches; a repeating animation keeps widget tests from ever settling. | CLAUDE.md rule |
| DES-14 | ui | No interface string in code: every text is a localization key in every language of the app, plurals and number formats as ICU messages in the localization files. | Strings in code cannot be translated or checked, and a language added later touches every screen. | CLAUDE.md rule |

## Checking the app against the boards

| ID | Scope | Lesson | Why | Source |
| --- | --- | --- | --- | --- |
| DES-15 | ui | The board check is strict: the app is overlaid on an export of the rendered mockup at the board size, light and dark, element by element; more than 2 dp of difference is a mismatch, and "the structure matches" is not a pass. | Parts passed by eye showed noticeable differences when the owner compared screenshots with the boards. | owner's correction |
| DES-16 | ui | A tolerance is never widened to make a board test pass; a difference that cannot be closed is reported with its measured numbers. | A round widened the tolerance past the board limit with no reason. | Lead review |
| DES-17 | ui | A board check that fails on the mockup's own geometry, not on the task's change, does not hold the task: it merges, and the mockup's redraw is filed. | Holding a task for a drawing error blocks work that is right. | owner's decision |
| DES-18 | ui | The check runs at the density and window size the board was drawn for; read the device's density first and set it back after. | At the emulator's default density the board text looked 14% larger and wrapped differently. | Lead's memory |
| DES-19 | ui | For states a device cannot reach, render the screen in a temporary widget test with the board's texts at the board size and overlay that. | Some error and empty states cannot be produced on demand on a device. | Lead's memory |
| DES-20 | ui | An agreed test case wins over a board where they differ; the board is corrected. | The case is the owner's contract; the board is a drawing of it. | Lead's memory |
