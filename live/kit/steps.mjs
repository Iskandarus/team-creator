// The pieces of a live run on a real kit: a project with no remote, a logging stand-in for a program the kit's installer runs through, the commit a tag of a source names, and the facts written for the issue.

import { execFileSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { CLONE, git, tempFolder } from '../../test/support.mjs';

/** The files of the project before the team, by path. */
export const PROJECT_FILES = { 'README.md': '# csvtidy\n\nCleans CSV files.\n', 'cmd/csvtidy/main.go': 'package main\n', 'internal/clean/clean.go': 'package clean\n' };

/** A project on main with a README and a Go file in cmd/ and one in internal/, and no remote. */
export function projectWithoutRemote() {
  const repo = join(tempFolder('kit-live-'), 'project');
  execFileSync('git', ['init', '-q', '-b', 'main', repo]);
  for (const [key, value] of [['user.name', 'Test Owner'], ['user.email', 'owner@example.com'], ['core.autocrlf', 'false']]) git(['config', key, value], repo);
  for (const [path, text] of Object.entries(PROJECT_FILES)) {
    mkdirSync(dirname(join(repo, path)), { recursive: true });
    writeFileSync(join(repo, path), text);
  }
  git(['add', '-A'], repo);
  git(['commit', '-q', '-m', 'Start the tool'], repo);
  return repo;
}

/** A folder holding the program `name`, which appends each call to `log` and does nothing else. */
export function loggingStandIn(name, log) {
  const folder = tempFolder(`${name}-stand-in-`);
  writeFileSync(join(folder, `${name}.mjs`), `import { appendFileSync } from 'node:fs';\nappendFileSync(${JSON.stringify(log)}, JSON.stringify({ argv: process.argv.slice(2), cwd: process.cwd() }) + '\\n');\n`);
  if (process.platform === 'win32') writeFileSync(join(folder, `${name}.cmd`), `@"${process.execPath}" "%~dp0${name}.mjs" %*\r\n`);
  else {
    writeFileSync(join(folder, name), `#!/bin/sh\nexec "${process.execPath}" "$(dirname "$0")/${name}.mjs" "$@"\n`);
    chmodSync(join(folder, name), 0o755);
  }
  return folder;
}

export const loggedCalls = (log) => (existsSync(log) ? readFileSync(log, 'utf8').split('\n').filter(Boolean) : []);

/** The commit the tag `tag` of `source` names, peeled for an annotated tag. */
export function taggedCommit(source, tag) {
  const listed = git(['ls-remote', source, `refs/tags/${tag}`, `refs/tags/${tag}^{}`], CLONE).split('\n').map((line) => line.split('\t'));
  return (listed.find(([, ref]) => ref.endsWith('^{}')) ?? listed[0])[0];
}

/** Writes `facts` to .scratch/kit-live/<name>.json of the clone and answers its path. */
export function writeFacts(name, facts) {
  const file = join(CLONE, '.scratch', 'kit-live', `${name}.json`);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, `${JSON.stringify(facts, null, 2)}\n`);
  return file;
}
