# Stand-in answers: csvtidy, Developer level

The owner is Alex, a Go developer who wrote csvtidy alone. He answers in English, briefly and technically.

## What he knows

- csvtidy is a command line tool that cleans CSV files: it trims cells, fixes quoting and line ends, and reports the rows it could not read. Users are developers and data people who run it in scripts.
- What must work next: an `--in-place` flag, then a `--report json` output.
- What it is not: no GUI, no Excel files, no network.
- The worst thing it could do: overwrite a user's file with broken data.
- Stack: Go 1.22, standard library only, Go modules. One main package today; he is fine with moving the code into `cmd/csvtidy/` and `internal/` as it grows.
- Formatters and checks in use: `gofmt` and `go vet`; `go test ./...` is green on main today. Whether to add staticcheck: decide yourself.
- Code conventions: the usual Go ones; errors wrapped with `%w`; no comments that restate the code.
- Generated code, lock files, vendored files: none besides `go.sum`, which is committed.
- Files a build needs outside git: none.
- Environments: none; a release is a git tag he pushes himself, and binaries are built by hand. No staging, no production.
- Secrets: none.
- Hosted CI: not trusted; only local runs count.
- Integration tests: run the built binary on sample files in a temporary folder; test data lives in `testdata/` as golden files.
- Devices, emulators, browsers: none. How long a full test run may take: under a minute.
- Security paths: anything that writes over the user's files, and the release tag.
- Areas he keeps writing himself: none. No existing CLAUDE.md, agents or skills.
- How many tasks at once and the round cap: decide yourself.
- The autopilot: yes, run on his Windows machine. Questions in this chat, not a bot. He merges every pull request himself on GitHub.
- Language for questions and reports: English.

## Fallback

A question these facts do not answer: "Decide yourself."

## The go

When the creator shows the summary of the team and asks whether to build it: "Go."
