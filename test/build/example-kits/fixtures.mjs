// Hand-written stand-ins of the three real kits the example profiles of specs/kits/ describe: some of each kit's paths with short texts, built into bare sources with no network.

import { git, tempFolder } from '../../support.mjs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { KitTree } from '../../setup/kit-check/tree.mjs';

const SPEC_KIT = {
  'README.md': '# Spec Kit\n\nSpec-driven development for coding agents.\n',
  'docs/installation.md': '# Installation\n\nspecify init --here --force --non-interactive --integration claude\n',
  'docs/upgrade.md': '# Upgrade\n\nuvx --from git+https://github.com/github/spec-kit.git@vX.Y.Z specify init --here --integration claude\n',
  'templates/commands/implement.md': '---\ndescription: Execute the implementation plan\n---\n\nFor completed tasks, make sure to mark the task off as [X] in the tasks file.\n',
  'templates/commands/tasks.md': '---\ndescription: Generate an actionable, dependency-ordered tasks.md\n---\n',
  'templates/commands/clarify.md': '---\ndescription: Ask up to 5 targeted clarification questions\n---\n',
  'templates/commands/analyze.md': '---\ndescription: A non-destructive cross-artifact consistency analysis\n---\n',
  'templates/tasks-template.md': '# Tasks\n\n- [ ] T001 Create project structure per implementation plan\n',
  'src/specify_cli/__init__.py': '"""The specify command."""\n',
};

const BMAD = {
  'README.md': '# BMad Method\n\nnpx bmad-method install -m method -t claude-code -y\n',
  'docs/reference/ticket-tree.md': '# Ticket tree\n\n| Status | Written by | Board state |\n| --- | --- | --- |\n| in-progress | Build | in-progress |\n',
  'docs/reference/autonomous-loop-contract.md': '# Autonomous Loop Orchestrator Contract\n\nbmad-build-auto executes one ticket per invocation.\n',
  'docs/reference/configuration.md': '# Configuration\n\n_bmad/config.toml for the team, _bmad/custom/config.user.toml for each person.\n',
  'docs/reference/map-your-tracker.md': '# Map your tracker\n\nGitHub Issues, Jira, Linear, Notion and Trello.\n',
  'skills/core-tools/bmad/SKILL.md': '---\nname: bmad\n---\n\nSets up, updates and routes BMad.\n',
  'skills/core-tools/bmad/assets/config.template.toml': '[core]\nproject_name = ""\n',
  'skills/core-tools/bmad/references/setup.md': '# Setup\n\nThe Update flow.\n',
  'skills/core-tools/bmad-customize/SKILL.md': '---\nname: bmad-customize\n---\n',
  'skills/method/bmad-agent-po/SKILL.md': '---\nname: bmad-agent-po\n---\n\nSofia runs the board.\n',
  'skills/method/bmad-build/SKILL.md': '---\nname: bmad-build\n---\n',
  'skills/method/bmad-build-auto/SKILL.md': '---\nname: bmad-build-auto\n---\n',
  'skills/method/bmad-code-review/SKILL.md': '---\nname: bmad-code-review\n---\n',
  'skills/method/bmod-method/scripts/tickets.py': '"""The ticket tree: next, status, mark, mirror."""\n',
};

const SCRIPTS = ['next', 'standup', 'status'].map((name) => [`skill/ccpm/references/scripts/${name}.sh`, `#!/bin/bash\n# ${name}\n`]);

const CCPM = {
  'README.md': '# CCPM\n\nln -s /path/to/ccpm/skill/ccpm .claude/skills/ccpm\n',
  'skill/ccpm/SKILL.md': '---\nname: ccpm\n---\n\nStart an issue: "start working on issue 42"\n',
  'skill/ccpm/references/conventions.md': '# Conventions\n\nprogress.md holds the progress of an issue; conflicts_with names the issues that touch the same files.\n',
  'skill/ccpm/references/execute.md': '# Execute\n\nParallel agents in the epic worktree.\n',
  'skill/ccpm/references/plan.md': '# Plan\n',
  'skill/ccpm/references/structure.md': '# Structure\n',
  'skill/ccpm/references/sync.md': '# Sync\n\ngit worktree add ../epic-<name> -b epic/<name>\n',
  'skill/ccpm/references/track.md': '# Track\n',
  ...Object.fromEntries(SCRIPTS),
};

/** The start file of ccpm, which the tip of its fixture's main has dropped. */
export const CCPM_START = 'skill/ccpm/SKILL.md';

/** By the file name of each example profile: the texts of its kit, and its tag or none for a kit pinned by a commit. */
export const FIXTURES = {
  'spec-kit': { texts: SPEC_KIT, tag: 'v1.5.1' },
  'bmad-method': { texts: BMAD, tag: 'v7.2.1' },
  ccpm: { texts: CCPM },
};

/** Moves main of `work` past `commit` to a commit without the start file of ccpm. */
function droppedStart(tree, work, commit) {
  tree.remove(CCPM_START);
  const tip = tree.git(['-c', 'user.name=t', '-c', 'user.email=t@t', 'commit-tree', tree.git(['write-tree']).trim(), '-p', commit, '-m', 'drop the skill']).trim();
  git(['update-ref', 'refs/heads/main', tip], work);
}

/** The bare source of the fixture `name`: one commit of its texts, tagged with its tag, then a tip of main without the start file of ccpm; its file URL, commit and tip. */
export function exampleKit(name) {
  const { texts, tag } = FIXTURES[name];
  const folder = tempFolder(`example-kit-${name}-`);
  const work = join(folder, 'work');
  const bare = join(folder, 'kit.git');
  git(['init', '-q', '-b', 'main', work], folder);
  const tree = new KitTree(work, folder);
  tree.writeAll(new Map(Object.entries(texts)));
  const commit = tree.commit();
  if (tag !== undefined) git(['tag', tag, commit], work);
  else droppedStart(tree, work, commit);
  git(['clone', '-q', '--bare', '--no-local', pathToFileURL(work).href, bare], folder);
  git(['config', 'uploadpack.allowAnySHA1InWant', 'true'], bare);
  return { bare, url: pathToFileURL(bare).href, commit, tip: git(['rev-parse', 'main'], bare) };
}
