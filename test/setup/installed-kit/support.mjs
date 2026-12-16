// A project that holds one of the example kits already: the files each kit leaves in a project, its marks among them, the read step on such a project, and the installers of spec-kit on PATH logging each call.

import { git, tempFolder } from '../../support.mjs';
import { chmodSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { delimiter, join } from 'node:path';
import { commitFiles } from '../../build/described-kit/support.mjs';
import { storedProfile } from '../../build/example-kits/support.mjs';
import { runRead } from '../../edit/support.mjs';
import { namedSetup } from '../named-kit/support.mjs';

/** By example: its one mark and the files it leaves in the folder of that mark. */
export const INSTALLED = {
  'spec-kit': {
    mark: '.specify/integration.json',
    files: { '.specify/integration.json': '{"integration":"claude"}\n', '.specify/templates/tasks-template.md': '- [ ] T001\n' },
  },
  'bmad-method': {
    mark: '_bmad/config.toml',
    files: { '_bmad/config.toml': '[core]\nproject_name = "csvtidy"\n', '_bmad/method/scripts/tickets.py': '"""The tickets."""\n' },
  },
  ccpm: {
    mark: '.claude/skills/ccpm/SKILL.md',
    files: { '.claude/skills/ccpm/SKILL.md': '---\nname: ccpm\n---\n', '.claude/skills/ccpm/references/plan.md': '# Plan\n' },
  },
};

/** A file spec-kit leaves in the project outside the folder of its mark. */
export const SPEC_KIT_SKILL = { '.claude/skills/speckit-implement/SKILL.md': '---\nname: speckit-implement\n---\n' };

/** The entry of `kits` the read step prints for the example `name`. */
export const kitEntry = (name) => ({ example: name, source: storedProfile(name).source, marks: [INSTALLED[name].mark] });

/** Commits the files the examples `names` leave in a project to main of `repo` and pushes them. */
export const commitInstalled = (repo, names) => commitFiles(repo, Object.assign({}, ...names.map((name) => INSTALLED[name].files)), `Install ${names.join(' and ')}`);

/** The one JSON line the read step prints for `repo`, checked to exit 0 and to leave the project as it was. */
export function readKits(repo) {
  const before = git(['status', '--porcelain', '--untracked-files=all'], repo);
  const run = runRead(repo);
  if (run.status !== 0) throw new Error(`the read step failed: ${run.stderr}`);
  if (git(['status', '--porcelain', '--untracked-files=all'], repo) !== before) throw new Error('the read step changed the project');
  return JSON.parse(run.stdout);
}

const INSTALLER = `import { appendFileSync } from 'node:fs';
appendFileSync(process.env.SHIM_LOG, JSON.stringify({ name: process.env.SHIM_NAME, argv: process.argv.slice(2) }) + '\\n');
`;

/** Puts a program `name` on `folder` that logs its call to SHIM_LOG and does nothing else. */
function logged(folder, name) {
  writeFileSync(join(folder, `${name}.mjs`), INSTALLER);
  if (process.platform === 'win32') {
    writeFileSync(join(folder, `${name}.cmd`), `@set SHIM_NAME=${name}\r\n@"${process.execPath}" "%~dp0${name}.mjs" %*\r\n`);
    return;
  }
  writeFileSync(join(folder, name), `#!/bin/sh\nSHIM_NAME=${name} exec "${process.execPath}" "$(dirname "$0")/${name}.mjs" "$@"\n`);
  chmodSync(join(folder, name), 0o755);
}

/** The stand-in gh of the setup with git kept off every kit source and uvx, uv and specify before it on PATH, logging to `shimLog`. */
export function installerSetup() {
  const folder = tempFolder('installed-kit-shims-');
  const shimLog = join(folder, 'calls.log');
  for (const name of ['uvx', 'uv', 'specify']) logged(folder, name);
  const fake = namedSetup({}, { SHIM_LOG: shimLog });
  fake.env.PATH = `${folder}${delimiter}${fake.env.PATH}`;
  return { ...fake, shimLog };
}

/** The calls the installers on PATH logged. */
export const installerCalls = (log) => (existsSync(log) ? readFileSync(log, 'utf8').split('\n').filter(Boolean).map((line) => JSON.parse(line)) : []);
