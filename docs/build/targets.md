# The targets of a team

What a team is and how it is written for one client are two parts of the render, so a second client is a second target beside `claude-code`, not a change of the first.

**The model** is what a team is. `modelOf` of `build/render/targets/model.mjs` works it out once from the spec and the kit: the project, the roles, the testers, the rules and the checks as `contextOf` of `build/render/context.mjs` gives them to the templates, the kit's configuration as read (`config`) and as written (`rawConfig`), and whether the project keeps its own rules (`aside`). Every target is handed the same object, so a target only reads it. The tools and the models of a member still have the names Claude Code gives them.

**A target** is one object, `build/render/targets/claude-code.mjs` the first:

| Field | What it is |
| --- | --- |
| `name` | The name of the target |
| `files(model)` | Its files as two maps from a path to a text: `agents`, the members of the team and their settings, and `rules`, the rules of the work |
| `owns(path)` | Whether a team built for it keeps a file there, whatever the spec; an edit reads the team on `main` by it |
| `newCommits`, `editCommits` | Its commits in the proposal of a build and of an edit, each `{ paths, message }`, where a path that ends with `/` stands for the folder |
| `phrases` | How the first paragraph of the pull request names its files |
| `sections({ spec, build, kit })` | Its own sections of that description, each `{ title, lines }`, none for most teams |

`files` gives two maps because the roadmap server of `.mcp.json`, a shared file, stands between them: the answer of a build and the files the pull request lists as kept follow that order.

**Shared files** belong to no target: `docs/`, `.github/`, `README.md`, `.mcp.json` and the kit's configuration. `build/render/files.mjs` writes them after those of the targets, `build/render/kit/commits.mjs` holds their commits. The commits stand in the order `.gitignore`, the targets', the shared ones.

`teamFiles`, `isTeamPath`, `teamCommits`, `editCommits`, `proposalBody`, `propose` and `proposeEdit` take the list as `targets`; `build/render/targets/default.mjs` holds the one used when none is named. No command and no field of the spec names a target yet.

**A file of no commit stops the proposal.** `proposeOnBranch` of `build/branch.mjs`, which a build and an edit share, refuses before it makes the branch when a file of the team is in none of the commits, and names it; without that the file would be left out of the pull request without a word. A file an edit removed is never such a file: `editCommits` puts one no other commit holds under the commit that removes the kit's configuration.

Known limit: the lines of `.gitignore`, the places a kit may not take, the paths of `edit/build.mjs` and `compare/` and the place of the creator's record name the paths of Claude Code themselves.
