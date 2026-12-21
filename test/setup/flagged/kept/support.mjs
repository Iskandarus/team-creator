// The folders in the git folder of a project where a setup keeps what it must not lose, the copy of the owner's files (`creator-ignored-*`) and the bytes an undo found (`creator-found-*`), and the projects and stand-ins of a setup that leaves them.

import { commonDir, filesUnder, git, tempFolder } from '../../../support.mjs';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { installing } from '../../command-kit/instructions/support.mjs';
import { ENV_LOCAL, INSTALLED, RUN, commandKit, commandSpec, mergedWithEnv } from '../../command-kit/support.mjs';
import { lines } from '../../support.mjs';
import { NOTES, REMOVED, branchesOf, flag, flaggedState, headOf, holding } from '../support.mjs';

export const MINE = '# Mine\n';
export const SAVED = '# Saved\n';
export const ENV_NEW = '.env.new';
export const ASSUME = '--assume-unchanged';
export const FAILING = { KIT_INSTALL_MODE: 'fail', KIT_INSTALL_CODE: '3', KIT_INSTALL_ERROR: 'kit-install: broke' };
export const BROKE = `the kit's installer ${RUN} exited with 3: kit-install: broke${REMOVED}`;

/** The stop at a flagged file `path` a kit's own installer changed. */
export const CHANGED = (path) => `the kit's installer ${RUN} changed ${path}, which this clone marks for git to take as unchanged (skip-worktree or assume-unchanged); the setup put back what the project had there and takes no such file; the branch creator/setup-kit was removed, and a second run stops the same way until the installer or the flag changes`;

/** The line of a setup that put `path` back and keeps the bytes it found there in `folder`. */
export const PUT_BACK = (path, folder) => `The setup put back ${path}, which changed while it ran, and keeps the bytes it found there in ${folder}: the owner takes out what they saved themselves and removes the folder, which stops no later run.`;

/** The line of a setup that took the new file `path` away into `folder`. */
export const TOOK_AWAY = (path, folder) => `The setup took away ${path}, which appeared while the kit's installer ran and is no file of the kit, and keeps it in ${folder}: the owner takes out what is theirs and removes the folder, which stops no later run.`;

/** Whether this account may make a link to a file. */
function makesLinks() {
  try {
    symlinkSync('a.md', join(tempFolder('links-'), 'link'));
    return true;
  } catch {
    return false;
  }
}

/** Why a test of links to files is skipped, or false. */
export const NO_LINKS = makesLinks() ? false : 'this account may make no link';

const inGit = (repo, prefix) => readdirSync(commonDir(repo)).filter((name) => name.startsWith(prefix)).map((name) => join(commonDir(repo), name));

/** The folders of `repo` that hold the copy of the owner's files. */
export const keptIn = (repo) => inGit(repo, 'creator-ignored-');

/** The one folder of `repo` that holds the bytes an undo found, its name checked. */
export function foundIn(repo) {
  const folders = inGit(repo, 'creator-found-');
  assert.equal(folders.length, 1, folders.join(', '));
  assert.match(folders[0], /[\\/]creator-found-[0-9a-f]{12}$/);
  return folders[0];
}

export const noFound = (repo) => assert.deepEqual(inGit(repo, 'creator-found-'), []);

/** Every file of `folder` by its path with its text. */
export const textsIn = (folder) => Object.fromEntries(filesUnder(folder).map((path) => [path, readFileSync(join(folder, path), 'utf8')]));

/** The kit whose source holds every file its own installer writes. */
export const wholeKit = () => commandKit({ files: new Map(Object.entries(INSTALLED)) });

/** The team on `kit`, its own installer's, with .env.local ignored and docs/notes.md of the owner marked assume-unchanged holding `# Mine`, its spec changed by `changes`. */
export function ownedProject(kit = wholeKit(), changes = {}) {
  const project = holding(mergedWithEnv(commandSpec(kit, changes)), { [NOTES]: '# Notes\n' });
  writeFileSync(join(project.repo, '.git', 'info', 'exclude'), `${ENV_NEW}\n`);
  flag(project.repo, NOTES, ASSUME, () => MINE);
  return project;
}

/** What a setup that stops leaves as it was: the branches, HEAD, the index with its flags, and the bytes and modes of docs/notes.md, .env.local and README.md. */
export const ownersState = (repo) => ({ branches: branchesOf(repo), head: headOf(repo), ...flaggedState(repo, [NOTES, ENV_LOCAL, 'README.md']), status: git(['status', '--porcelain', '--untracked-files=all'], repo) });

const HOOK = (name) => pathToFileURL(join(import.meta.dirname, 'hooks', name)).href;

const preloaded = (env, name) => ({ ...env, NODE_OPTIONS: `${env.NODE_OPTIONS ?? ''} --import=${HOOK(name)}`.trim() });

/** `fake` whose setup meets, at the git add of the first tasks in `tasks`, an owner who saves `marked`, marks it assume-unchanged, saves `plain`, and a git add that fails. */
export const savingAtTasks = (fake, tasks, marked, plain) => ({ ...fake, env: { ...preloaded(fake.env, 'save-at-tasks-hook.mjs'), SAVE_AT_TASKS: tasks, SAVE_MARKED: JSON.stringify(marked), SAVE_PLAIN: JSON.stringify(plain) } });

/** `fake` whose setup meets, at the git add of the kit commit, an owner who saves `files`, by path to text, and stages them, and a git add of the first tasks in `tasks` that fails. */
export const stagingAtKit = (fake, tasks, files) => ({ ...fake, env: { ...preloaded(fake.env, 'stage-at-kit-hook.mjs'), STAGE_AT_KIT: JSON.stringify(files), STAGE_FAIL_AT: tasks } });

/** `fake` whose setup meets, right after the install wrote the kit's lock, an owner who saves `marked`, its path and its text, and marks it assume-unchanged unless `unmarked`. */
export const savingAfterInstall = (fake, marked, unmarked = false) => ({ ...fake, env: { ...preloaded(fake.env, 'save-after-install-hook.mjs'), SAVE_INSTALLED: JSON.stringify(marked), ...(unmarked ? { SAVE_INSTALLED_BARE: '1' } : {}) } });

/** `fake` whose setup can write nothing under a folder of the git folder that starts with `prefix`, as on a full disk. */
export const withoutRoom = (fake, prefix) => ({ ...fake, env: { ...preloaded(fake.env, 'no-room-hook.mjs'), NO_ROOM_IN: prefix } });

/** `fake` whose setup cannot list the folder `folder` of the project from its listing number `from` on: the first is before the kit's own installer runs, the second right after it and the next are the undo's. */
export const withoutListing = (fake, folder, from) => ({ ...fake, env: { ...preloaded(fake.env, 'no-list-hook.mjs'), NO_LIST_FOLDER: folder, NO_LIST_FROM: String(from) } });

/** The stand-in whose installer writes `files` and then fails. */
export const failingWith = (files, extra = {}) => installing({ ...FAILING, KIT_INSTALL_EXTRA: files, ...extra });

/** Asserts that `run` stopped with the last line `line` and, just above it, `above`. */
export function assertStopped(run, line, ...above) {
  assert.equal(run.status, 1, run.stdout);
  const said = lines(run.stderr);
  assert.equal(said.at(-1), line);
  assert.deepEqual(said.slice(0, -1).filter((one) => one.startsWith('The setup ')), above);
}
