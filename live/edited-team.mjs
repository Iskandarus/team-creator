// The repository of the edit dry run: the csvtidy Go CLI with the team the creator built from the go-cli spec merged into main, and the two edits the project made to it since.

import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { CLONE, git } from './session.mjs';

export const CSVTIDY = {
  'go.mod': 'module example.com/csvtidy\n\ngo 1.22\n',
  'main.go': 'package main\n\nimport (\n\t"encoding/csv"\n\t"os"\n)\n\nfunc main() {\n\tr := csv.NewReader(os.Stdin)\n\tw := csv.NewWriter(os.Stdout)\n\trows, err := r.ReadAll()\n\tif err != nil {\n\t\tos.Exit(1)\n\t}\n\t_ = w.WriteAll(rows)\n}\n',
  'README.md': '# csvtidy\n\nCleans CSV files: trims cells, fixes quoting and line ends.\n',
};

export const EDITED = ['CLAUDE.md', '.claude/agents/core.md'];
const VENDOR_RULE = '- **Never edit vendor/.** It is synced from upstream.';

function step(script, args, repo) {
  return spawnSync(process.execPath, [join(CLONE, 'creator', 'build', script), ...args, '--target', repo], { cwd: repo, encoding: 'utf8', windowsHide: true });
}

/** Builds the go-cli team in `repo`, merges it into main as the owner would, and commits the project's two edits of it. */
export function mergeEditedTeam(repo, folder) {
  const spec = join(folder, 'go-cli.json');
  writeFileSync(spec, readFileSync(join(CLONE, 'creator', 'specs', 'go-cli.json')));
  const built = step('build.mjs', ['--spec', spec], repo);
  if (built.status !== 0) throw new Error(`the build failed: ${built.stderr}`);
  step('propose.mjs', [], repo);
  git(['merge', '-q', '--ff-only', 'creator/build-team'], repo);
  git(['branch', '-q', '-D', 'creator/build-team'], repo);
  writeFileSync(join(repo, 'CLAUDE.md'), `${readFileSync(join(repo, 'CLAUDE.md'), 'utf8')}${VENDOR_RULE}\n`);
  const agent = join(repo, '.claude', 'agents', 'core.md');
  writeFileSync(agent, readFileSync(agent, 'utf8').replace('model: sonnet', 'model: opus'));
  git(['commit', '-q', '-am', 'Keep vendor/ as upstream has it and run core on opus'], repo);
}

/** The bytes of `path` at `ref`. */
export const shownAt = (repo, ref, path) => spawnSync('git', ['show', `${ref}:${path}`], { cwd: repo }).stdout;
