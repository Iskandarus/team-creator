// A setup stopped on its branch and undone in the process of the test, with a file system or a git that refuses a call.

import { git } from '../../../../support.mjs';
import childProcess from 'node:child_process';
import fs, { writeFileSync } from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
import { join, resolve } from 'node:path';
import { holdFlagged, heldSince } from '../../../../../setup/install/command/tracked/flagged.mjs';
import { clearedFlagsOn } from '../../../../../setup/install/command/tracked/flags.mjs';
import { flaggedAmong } from '../../../../../setup/install/flagged-paths.mjs';
import { pathsOnDisk } from '../../../../../setup/install/manifest/paths.mjs';
import { SETUP_BRANCH } from '../../../../../setup/kit-branch.mjs';
import { undone } from '../../../../../setup/undo/branch.mjs';
import { copiesOf } from '../../../../../setup/undo/copies.mjs';

const AUTHOR = ['-c', 'user.name=t', '-c', 'user.email=t@t'];

export const STOPPED = 'The setup stopped: a later step failed; the branch creator/setup-kit was removed, and a second run installs the kit again';

/** Commits everything in `repo`. */
export function commitAll(repo, message = 'Install the kit') {
  git(['add', '-A'], repo);
  git([...AUTHOR, 'commit', '-q', '-m', message], repo);
}

/** Undoes the setup of `repo` that writes `written` itself and stops after `work`, given its `undo`; answers the stop, `message` its last line and `listed` the lines above it. */
export async function stoppedAfter(repo, work, written = []) {
  const before = pathsOnDisk(repo);
  const undo = {
    fresh: [],
    doubtful: [],
    copies: copiesOf(repo),
    wrote: new Map(),
    flagged: holdFlagged(repo),
    hold: (index, ...rest) => {
      undo.flagged = heldSince(repo, undo.flagged, undo.wrote, index, ...rest);
    },
    flagsOn: (gitOk, listed) => clearedFlagsOn(repo, undo.flagged, gitOk, listed),
    atRisk: () => flaggedAmong(repo, [...undo.flagged.bytes.keys()], written),
  };
  git(['switch', '-q', '-c', SETUP_BRANCH], repo);
  let stop = new Error('a later step failed');
  try {
    await work(undo);
  } catch (error) {
    stop = error;
  }
  return undone(repo, 'main', undo, before, stop);
}

/** Runs `work` with a call that locks files of `repo` from then on: every `name` of node:fs on one of them fails as on a file another program holds, or with `code`. */
export async function locking(name, repo, work, code = 'EPERM') {
  const original = fs[name];
  const locked = new Set();
  fs[name] = function held(target, ...rest) {
    if (locked.has(resolve(String(target)))) throw Object.assign(new Error(`${code}: operation not permitted, '${target}'`), { code });
    return original.call(this, target, ...rest);
  };
  syncBuiltinESMExports();
  try {
    return await work((...paths) => paths.forEach((path) => locked.add(resolve(repo, path))));
  } finally {
    fs[name] = original;
    syncBuiltinESMExports();
  }
}

/** Gives the tracked `path` of `repo` the text `text` on disk and marks it assume-unchanged. */
export function saveMarked(repo, path, text) {
  writeFileSync(join(repo, path), text);
  git(['update-index', '--assume-unchanged', '--', path], repo);
}

/** The options of a kit whose own installer, the script `text` beside `repo`, runs in it. */
export function scripted(repo, text) {
  const script = join(repo, '..', 'install.mjs');
  writeFileSync(script, text);
  return { run: `node ${script.replaceAll('\\', '/')}`, source: 'kit', tag: 'v1', commit: 'a'.repeat(40) };
}

/** Runs `work` with every git call of this process whose arguments hold `refused` failing, as git refuses it. */
export async function refusing(refused, work) {
  const original = childProcess.spawnSync;
  childProcess.spawnSync = function spawnSync(command, args, ...rest) {
    if (command === 'git' && args?.includes(refused)) return { status: 128, stdout: '', stderr: `fatal: refused ${refused}`, output: [], pid: 0, signal: null };
    return original.call(this, command, args, ...rest);
  };
  syncBuiltinESMExports();
  try {
    return await work();
  } finally {
    childProcess.spawnSync = original;
    syncBuiltinESMExports();
  }
}
