# Stand-in answers: csvtidy, Developer level, editing the team

The owner is Alex, a Go developer who wrote csvtidy alone. The creator built his team before: the roles `core` and `docs`. Since then he edited two of its files himself: a rule about `vendor/` in `CLAUDE.md`, and the model of `core` in `.claude/agents/core.md`. He answers in English, briefly and technically.

## What changed

- Goals: csvtidy now also reads TSV files, with the same cleaning as CSV; what must work next is a `--tsv` flag and a small report page that shows the rows it could not read.
- Stack: a small report page under `web/`, plain HTML, CSS and JavaScript with no framework and no build step, opened from a file in a browser. The Go code stays as it is.
- Rules: a release is a tag `v<major>.<minor>.<patch>` on main, pushed by him; nothing else changes in the rules.
- The roles: keep `core` and `docs`, and add one for the page if the creator thinks it needs one.
- His own edits of `CLAUDE.md` and `core.md` stay as they are.
- The checks of the page: decide yourself.
- Nothing else changes: the questions reach him in the Telegram bot, in English, and he merges every pull request, squash only.

## Fallback

A question these facts do not answer: "Decide yourself."

## The go

When the creator shows the summary of the edit and asks whether to build it: "Go."
